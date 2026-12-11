"""Hitung WER (word error rate) tiap model pada rekaman uji (PRD §10, BACKLOG BL-31).

Rekaman uji ada di scripts/samples/uji/: setiap <nama>.mp3 punya naskah asli <nama>.txt.
Transkripsi memakai kode worker yang sama dengan produksi, dijalankan di mesin ini (model di ./models).

    python scripts/wer.py                     # semua rekaman, model cepat/standar/akurat
    python scripts/wer.py --models cepat standar

WER = (sisipan + hapusan + substitusi) ÷ jumlah kata naskah, setelah huruf kecil dan tanda baca dibuang.
Catatan: rekaman uji dibuat dengan TTS Windows (Andika id-ID, Mark en-US), jadi lebih jernih dari
suara manusia. Angka ini batas bawah; rekaman kuliah sungguhan akan lebih tinggi.
"""

from __future__ import annotations

import argparse
import glob
import os
import re
import sys
import tempfile
import time
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from shared.pricing import MODELS  # noqa: E402
from worker.asr import transcribe  # noqa: E402
from worker.media import probe, read_wav, to_wav  # noqa: E402

UJI = os.path.join(ROOT, "scripts", "samples", "uji")
LANG = {"id": "id", "en": "en"}


def words(text: str) -> list[str]:
    text = unicodedata.normalize("NFKC", text).lower()
    text = re.sub(r"[^\w\s'-]", " ", text)  # buang tanda baca, pertahankan kata ulang "berjam-jam"
    text = text.replace("-", " ")
    return text.split()


def wer(ref: list[str], hyp: list[str]) -> tuple[float, int, int, int]:
    """Jarak Levenshtein tingkat kata. Kembali: (wer, substitusi, hapusan, sisipan)."""
    n, m = len(ref), len(hyp)
    # d[i][j] = (biaya, sub, del, ins)
    prev = [(j, 0, 0, j) for j in range(m + 1)]
    for i in range(1, n + 1):
        cur = [(i, 0, i, 0)]
        for j in range(1, m + 1):
            if ref[i - 1] == hyp[j - 1]:
                cur.append(prev[j - 1])
                continue
            s, d, a = prev[j - 1], prev[j], cur[j - 1]
            best = min(
                (s[0] + 1, s[1] + 1, s[2], s[3]),
                (d[0] + 1, d[1], d[2] + 1, d[3]),
                (a[0] + 1, a[1], a[2], a[3] + 1),
            )
            cur.append(best)
        prev = cur
    cost, sub, dele, ins = prev[m]
    return cost / max(1, n), sub, dele, ins


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--models", nargs="+", default=list(MODELS), choices=list(MODELS))
    args = p.parse_args()

    files = sorted(glob.glob(os.path.join(UJI, "*.mp3")))
    rows = []
    with tempfile.TemporaryDirectory() as tmp:
        for path in files:
            name = os.path.splitext(os.path.basename(path))[0]
            ref = words(open(os.path.join(UJI, f"{name}.txt"), encoding="utf-8").read())
            lang = "en" if name.endswith("-en") else "id"
            wav = os.path.join(tmp, f"{name}.wav")
            to_wav(path, wav)
            samples, _ = read_wav(wav)
            dur = probe(path)
            for model in args.models:
                t = time.monotonic()
                segs = transcribe(samples, lang, model, words=False)
                took = time.monotonic() - t
                hyp = words(" ".join(s["text"] for s in segs))
                score, sub, dele, ins = wer(ref, hyp)
                rows.append((name, MODELS[model].name, len(ref), score, sub, dele, ins, took / dur))
                print(f"{name:<20}{MODELS[model].name:<9}WER {score:6.1%}  (S{sub} D{dele} I{ins} dari {len(ref)} kata)  "
                      f"RTF lokal {took / dur:.2f}", flush=True)

    print("\n| Rekaman | Model | Kata | WER | Substitusi | Hapusan | Sisipan |")
    print("|---|---|---|---|---|---|---|")
    for name, model, n, score, sub, dele, ins, _ in rows:
        print(f"| {name} | {model} | {n} | {score:.1%} | {sub} | {dele} | {ins} |")


if __name__ == "__main__":
    main()
