"""Bentuk .txt / .srt / .vtt dari segments.json (ARCHITECTURE §7.6)."""

from __future__ import annotations


def speaker_label(n: int) -> str:
    return f"Pembicara {n}"


def _stamp(sec: float, sep: str) -> str:
    ms = int(round(sec * 1000))
    h, ms = divmod(ms, 3_600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d}{sep}{ms:03d}"


def _line(seg: dict) -> str:
    spk = seg.get("speaker")
    return f"{speaker_label(spk)}: {seg['text']}" if spk else seg["text"]


def to_txt(segments: list[dict]) -> str:
    """Teks biasa. Dengan pembicara: kalimat berurutan dari orang yang sama digabung jadi satu paragraf."""
    if not any(s.get("speaker") for s in segments):
        return "\n".join(s["text"] for s in segments) + "\n"
    blocks: list[str] = []
    current, parts = None, []
    for s in segments:
        if s.get("speaker") != current and parts:
            blocks.append(f"{speaker_label(current)}: {' '.join(parts)}")
            parts = []
        current = s.get("speaker")
        parts.append(s["text"])
    if parts:
        blocks.append(f"{speaker_label(current)}: {' '.join(parts)}")
    return "\n\n".join(blocks) + "\n"


def to_srt(segments: list[dict]) -> str:
    return "\n".join(
        f"{k}\n{_stamp(s['start'], ',')} --> {_stamp(s['end'], ',')}\n{_line(s)}\n"
        for k, s in enumerate(segments, 1)
    )


def to_vtt(segments: list[dict]) -> str:
    body = "\n".join(
        f"{_stamp(s['start'], '.')} --> {_stamp(s['end'], '.')}\n{_line(s)}\n" for s in segments
    )
    return f"WEBVTT\n\n{body}"


FORMATS = {"txt": to_txt, "srt": to_srt, "vtt": to_vtt}
