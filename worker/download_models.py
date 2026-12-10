"""Unduh semua model yang dipakai worker ke MODELS_DIR (dipanggil saat build image).

    python -m worker.download_models                 # whisper base, small, medium + model pembicara
    WHISPER_MODELS="base small" python -m worker.download_models
"""

from __future__ import annotations

import os
import shutil
import tarfile
import tempfile
import urllib.request

from shared.pricing import MODELS

from .asr import EMB_MODEL, SEG_MODEL, WHISPER_DIR

RELEASES = "https://github.com/k2-fsa/sherpa-onnx/releases/download"
SEG_URL = f"{RELEASES}/speaker-segmentation-models/sherpa-onnx-pyannote-segmentation-3-0.tar.bz2"
EMB_URL = f"{RELEASES}/speaker-recongition-models/3dspeaker_speech_eres2net_base_sv_zh-cn_3dspeaker_16k.onnx"


def _fetch(url: str, dst: str) -> None:
    print(f"unduh {url}")
    with urllib.request.urlopen(url, timeout=300) as r, open(dst, "wb") as fh:
        shutil.copyfileobj(r, fh)


def diarization() -> None:
    os.makedirs(os.path.dirname(SEG_MODEL), exist_ok=True)
    if not os.path.exists(SEG_MODEL):
        with tempfile.TemporaryDirectory() as tmp:
            archive = os.path.join(tmp, "seg.tar.bz2")
            _fetch(SEG_URL, archive)
            with tarfile.open(archive) as tar:
                member = next(m for m in tar.getmembers() if m.name.endswith("/model.onnx"))
                with tar.extractfile(member) as src, open(SEG_MODEL, "wb") as dst:
                    shutil.copyfileobj(src, dst)
    if not os.path.exists(EMB_MODEL):
        _fetch(EMB_URL, EMB_MODEL)


def whisper(names: list[str]) -> None:
    from faster_whisper import WhisperModel

    for name in names:
        print(f"siapkan whisper {name}")
        WhisperModel(name, device="cpu", compute_type="int8", download_root=WHISPER_DIR)


if __name__ == "__main__":
    wanted = os.getenv("WHISPER_MODELS", " ".join(m.whisper for m in MODELS.values())).split()
    diarization()
    whisper(wanted)
    print("model siap")
