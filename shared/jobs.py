"""Status job, kode kesalahan (ARCHITECTURE §7.2–7.3), dan bentuk job untuk web."""

from __future__ import annotations

from datetime import datetime

AWAITING_UPLOAD = "awaiting_upload"
QUEUED = "queued"
PROCESSING = "processing"
COMPLETED = "completed"
FAILED = "failed"
FINAL = {COMPLETED, FAILED}

MESSAGES = {
    "UPLOAD_EXPIRED": "Unggahan tidak selesai dalam 1 jam. Silakan unggah ulang. Kredit tidak dipotong.",
    "UNSUPPORTED_MEDIA": "Berkas tidak bisa dibaca. Pastikan berkas audio/video tidak rusak. Kredit tidak dipotong.",
    "NO_AUDIO": "Berkas ini tidak berisi audio. Kredit tidak dipotong.",
    "TOO_LONG": "Durasi maksimal 60 menit, rekaman ini {duration}. Kredit tidak dipotong.",
    "INSUFFICIENT_CREDIT": "Kredit tidak cukup: butuh {needed}, saldo {balance}. Beli kredit lalu unggah ulang.",
    "PROCESSING_FAILED": "Transkripsi gagal. Kredit sudah dikembalikan. Silakan coba lagi.",
}


def message(code: str, **kw: object) -> str:
    return MESSAGES[code].format(**kw)


def hms(sec: float) -> str:
    sec = int(sec)
    h, m, s = sec // 3600, sec % 3600 // 60, sec % 60
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


def _minutes_between(a: str | None, b: str | None) -> int | None:
    if not a or not b:
        return None
    took = (datetime.fromisoformat(b) - datetime.fromisoformat(a)).total_seconds() / 60
    return max(1, round(took))


def to_public(e: dict) -> dict:
    """Baris tabel `jobs` → bentuk `Job` di web/src/lib/types.ts."""
    status = e["status"]
    duration = e.get("duration_sec") or e.get("estimated_duration_sec")
    charged = e.get("credits_charged")
    return {
        "id": e["RowKey"],
        "file": e.get("filename", ""),
        "sizeMb": round(int(e.get("size_bytes", 0)) / 1024 / 1024, 1),
        "duration": round(float(duration)) if duration else None,
        "lang": e.get("language", "id"),
        "model": e.get("model", "standar"),
        "diarize": bool(e.get("diarize", False)),
        "speakers": e.get("speakers") or None,
        "credits": int(charged) if charged is not None else None,
        "estimate": e.get("estimated_credits"),
        "status": status,
        "created": e.get("created_at", ""),
        "took": _minutes_between(e.get("started_at"), e.get("completed_at")) if status == COMPLETED else None,
        "code": e.get("error_code") or None,
        "error": e.get("error_message") or None,
    }
