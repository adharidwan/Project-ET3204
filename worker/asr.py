"""Transkripsi (faster-whisper) dan pemisahan pembicara (sherpa-onnx).

Pemisahan pembicara (*speaker diarization*) berjalan terpisah dari transkripsi:
1. whisper menghasilkan kata + waktunya,
2. model pembicara menghasilkan potongan waktu "siapa bicara kapan",
3. tiap kata diberi pembicara yang potongannya paling banyak tumpang tindih,
4. kata berurutan dari pembicara yang sama digabung lagi jadi kalimat.
Label pembicara berupa nomor (Pembicara 1, 2, ...) sesuai urutan muncul, bukan nama.
"""

from __future__ import annotations

import logging
import os
from dataclasses import dataclass
from functools import lru_cache

import numpy as np

from shared import config
from shared.pricing import MODELS

log = logging.getLogger("worker.asr")

SEG_MODEL = os.path.join(config.MODELS_DIR, "diarization", "segmentation.onnx")
EMB_MODEL = os.path.join(config.MODELS_DIR, "diarization", "embedding.onnx")
WHISPER_DIR = os.path.join(config.MODELS_DIR, "whisper")


@dataclass
class Word:
    start: float
    end: float
    text: str
    seg: int  # indeks segmen whisper asal
    speaker: int = 0


@lru_cache(maxsize=3)
def whisper(name: str):
    from faster_whisper import WhisperModel

    log.info("memuat model whisper %s", name)
    return WhisperModel(
        name,
        device="cpu",
        compute_type="int8",
        cpu_threads=config.CPU_THREADS,
        download_root=WHISPER_DIR,
    )


def transcribe(samples: np.ndarray, language: str, model_id: str, words: bool) -> list[dict]:
    """Segmen whisper: [{start, end, text, words?}]. `samples` = mono float32 16 kHz."""
    model = whisper(MODELS[model_id].whisper)
    segments, _info = model.transcribe(
        samples,
        language=language,
        beam_size=1 if model_id == "cepat" else 5,
        vad_filter=True,
        word_timestamps=words,
    )
    out = []
    for s in segments:
        text = s.text.strip()
        if not text:
            continue
        item = {"start": round(s.start, 2), "end": round(s.end, 2), "text": text}
        if words and s.words:
            item["words"] = [(w.start, w.end, w.word) for w in s.words]
        out.append(item)
    return out


@lru_cache(maxsize=4)
def _diarizer(num_speakers: int):
    import sherpa_onnx

    cfg = sherpa_onnx.OfflineSpeakerDiarizationConfig(
        segmentation=sherpa_onnx.OfflineSpeakerSegmentationModelConfig(
            pyannote=sherpa_onnx.OfflineSpeakerSegmentationPyannoteModelConfig(model=SEG_MODEL),
            num_threads=max(1, config.CPU_THREADS or os.cpu_count() or 1),
        ),
        embedding=sherpa_onnx.SpeakerEmbeddingExtractorConfig(
            model=EMB_MODEL, num_threads=max(1, config.CPU_THREADS or os.cpu_count() or 1)
        ),
        clustering=sherpa_onnx.FastClusteringConfig(
            num_clusters=num_speakers if num_speakers > 0 else -1,
            threshold=float(os.getenv("DIARIZE_THRESHOLD", "0.6")),
        ),
        min_duration_on=0.3,
        min_duration_off=0.5,
    )
    if not cfg.validate():
        raise RuntimeError("model pemisah pembicara tidak lengkap; jalankan worker/download_models.py")
    return sherpa_onnx.OfflineSpeakerDiarization(cfg)


def diarize(samples: np.ndarray, rate: int, num_speakers: int) -> list[tuple[float, float, int]]:
    """Potongan (mulai, selesai, pembicara) diurutkan menurut waktu."""
    sd = _diarizer(num_speakers)
    if rate != sd.sample_rate:
        raise RuntimeError(f"sample rate {rate}, model butuh {sd.sample_rate}")
    result = sd.process(samples).sort_by_start_time()
    return [(r.start, r.end, r.speaker) for r in result]


def _speaker_for(start: float, end: float, turns: list[tuple[float, float, int]]) -> int | None:
    best, best_overlap = None, 0.0
    for t0, t1, spk in turns:
        overlap = min(end, t1) - max(start, t0)
        if overlap > best_overlap:
            best, best_overlap = spk, overlap
    if best is not None:
        return best
    # kata jatuh di sela: pakai potongan terdekat
    mid = (start + end) / 2
    nearest = min(turns, key=lambda t: min(abs(mid - t[0]), abs(mid - t[1])), default=None)
    return nearest[2] if nearest else None


def assign_speakers(segments: list[dict], turns: list[tuple[float, float, int]]) -> tuple[list[dict], int]:
    """Beri label pembicara per kata, lalu pecah segmen whisper saat pembicara berganti."""
    if not turns:
        return [{k: s[k] for k in ("start", "end", "text")} for s in segments], 0

    words: list[Word] = []
    for k, s in enumerate(segments):
        for w0, w1, text in s.get("words") or [(s["start"], s["end"], s["text"])]:
            words.append(Word(w0, w1, text, k))
    for w in words:
        spk = _speaker_for(w.start, w.end, turns)
        w.speaker = -1 if spk is None else spk

    # kata yang tak terpetakan ikut pembicara sebelumnya
    last = next((w.speaker for w in words if w.speaker >= 0), 0)
    for w in words:
        if w.speaker < 0:
            w.speaker = last
        last = w.speaker

    # nomor pembicara diurutkan menurut kemunculan pertama: 1, 2, 3, ...
    order: dict[int, int] = {}
    for w in words:
        order.setdefault(w.speaker, len(order) + 1)

    out: list[dict] = []
    group: list[Word] = []

    def flush() -> None:
        if not group:
            return
        text = "".join(w.text for w in group).strip()
        if text:
            out.append(
                {
                    "start": round(group[0].start, 2),
                    "end": round(group[-1].end, 2),
                    "text": text,
                    "speaker": order[group[0].speaker],
                }
            )
        group.clear()

    for w in words:
        if group and (w.speaker != group[-1].speaker or w.seg != group[-1].seg):
            # segmen whisper baru dari pembicara yang sama tetap dipisah supaya subtitle tidak terlalu panjang
            flush()
        group.append(w)
    flush()
    return out, len(order)
