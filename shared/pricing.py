"""Aturan berkas, pilihan model, dan hitungan kredit.

Semua angka yang boleh disetel ada di sini. Tarif ditulis dalam **persepuluhan kredit per menit**
supaya hitungan bebas pembulatan float: 10 = 1 kredit/menit, 5 = 0,5 kredit/menit.

Tarif bisa ditimpa tanpa mengubah kode lewat env `TF_RATES`, contoh:
    TF_RATES="cepat=5,standar=10,akurat=20,pisah=5"
"""

from __future__ import annotations

import math
import os
from dataclasses import dataclass


@dataclass(frozen=True)
class AsrModel:
    id: str
    name: str
    whisper: str  # nama model faster-whisper
    tenths: int  # persepuluhan kredit per menit
    blurb: str


MODELS: dict[str, AsrModel] = {
    m.id: m
    for m in (
        AsrModel("cepat", "Cepat", "base", 5, "Hasil paling cepat. Cocok untuk catatan kasar."),
        AsrModel("standar", "Standar", "small", 10, "Seimbang antara akurasi dan waktu. Pilihan bawaan."),
        AsrModel("akurat", "Akurat", "medium", 20, "Paling teliti untuk istilah dan nama. Proses lebih lama."),
    )
}
DEFAULT_MODEL = "standar"

# biaya tambahan per menit bila pembicara dipisahkan
DIARIZE_TENTHS = 5
MIN_SPEAKERS, MAX_SPEAKERS = 2, 6


def _apply_env_rates() -> None:
    global DIARIZE_TENTHS
    raw = os.getenv("TF_RATES", "").strip()
    if not raw:
        return
    for pair in raw.split(","):
        key, _, value = pair.partition("=")
        key, value = key.strip(), value.strip()
        if not value.isdigit():
            continue
        if key == "pisah":
            DIARIZE_TENTHS = int(value)
        elif key in MODELS:
            m = MODELS[key]
            MODELS[key] = AsrModel(m.id, m.name, m.whisper, int(value), m.blurb)


_apply_env_rates()


def rate_tenths(model: str, diarize: bool) -> int:
    return MODELS[model].tenths + (DIARIZE_TENTHS if diarize else 0)


def credits_for(seconds: float, model: str = DEFAULT_MODEL, diarize: bool = False) -> int:
    """Kredit untuk satu rekaman: menit × tarif, dibulatkan ke atas, minimal 1.

    Standar tanpa pisah pembicara = 1 kredit/menit, jadi 12:30 → 13 kredit (PRD §7.2).
    """
    centiseconds = max(0, round(seconds * 100))
    # menit × tenths / 10  ==  centiseconds × tenths / 60000
    return max(1, math.ceil(centiseconds * rate_tenths(model, diarize) / 60_000))


# ---------- berkas ----------

EXTENSIONS = ("mp3", "wav", "m4a", "aac", "ogg", "flac", "mp4", "mov", "mkv", "webm")
MAX_BYTES = 500 * 1024 * 1024
MAX_SECONDS = 60 * 60
LANGUAGES = {"id": "Indonesia", "en": "Inggris"}


# ---------- kredit & paket ----------

SIGNUP_BONUS = 15


@dataclass(frozen=True)
class Package:
    id: str
    name: str
    credits: int
    price: int
    va: bool  # virtual account hanya untuk paket besar (biaya VA tetap Rp4.000)


PACKAGES: dict[str, Package] = {
    p.id: p
    for p in (
        Package("hemat", "Hemat", 60, 10_000, False),
        Package("reguler", "Reguler", 300, 40_000, True),
        Package("pro", "Pro", 1_000, 120_000, True),
    )
}


def public_config() -> dict:
    """Dipakai web untuk menampilkan pilihan dan menghitung perkiraan biaya."""
    return {
        "models": [
            {"id": m.id, "name": m.name, "tenths": m.tenths, "blurb": m.blurb} for m in MODELS.values()
        ],
        "defaultModel": DEFAULT_MODEL,
        "diarizeTenths": DIARIZE_TENTHS,
        "speakers": {"min": MIN_SPEAKERS, "max": MAX_SPEAKERS},
        "packages": [
            {"id": p.id, "name": p.name, "credits": p.credits, "price": p.price, "va": p.va}
            for p in PACKAGES.values()
        ],
        "signupBonus": SIGNUP_BONUS,
        "maxMb": MAX_BYTES // (1024 * 1024),
        "maxSeconds": MAX_SECONDS,
        "extensions": list(EXTENSIONS),
    }
