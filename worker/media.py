"""ffprobe / ffmpeg (ARCHITECTURE §4.10)."""

from __future__ import annotations

import json
import subprocess
import wave

import numpy as np


class MediaError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def probe(path: str) -> float:
    """Durasi aliran audio dalam detik. MediaError bila berkas rusak atau tanpa audio."""
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-print_format", "json", "-show_streams", "-show_format", path],
        capture_output=True,
        text=True,
        timeout=120,
    )
    if out.returncode != 0:
        raise MediaError("UNSUPPORTED_MEDIA")
    info = json.loads(out.stdout or "{}")
    audio = [s for s in info.get("streams", []) if s.get("codec_type") == "audio"]
    if not audio:
        raise MediaError("NO_AUDIO")
    for candidate in (audio[0].get("duration"), info.get("format", {}).get("duration")):
        try:
            value = float(candidate)
        except (TypeError, ValueError):
            continue
        if value > 0:
            return value
    raise MediaError("UNSUPPORTED_MEDIA")


def to_wav(src: str, dst: str) -> None:
    """Audio pertama → WAV mono 16 kHz, format yang diharapkan whisper dan model pembicara."""
    out = subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", src, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", dst],
        capture_output=True,
        text=True,
        timeout=60 * 30,
    )
    if out.returncode != 0:
        raise MediaError("UNSUPPORTED_MEDIA")


def read_wav(path: str) -> tuple[np.ndarray, int]:
    with wave.open(path, "rb") as w:
        rate = w.getframerate()
        frames = w.readframes(w.getnframes())
    return np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0, rate
