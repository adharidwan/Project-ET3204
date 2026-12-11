"""Pengaturan dari environment variable. Nilai bawaan cocok untuk lokal (Azurite)."""

from __future__ import annotations

import os

# Kunci bawaan Azurite. Ini kunci publik yang sama di semua instalasi Azurite, bukan rahasia.
AZURITE = (
    "DefaultEndpointsProtocol=http;AccountName=devstoreaccount1;"
    "AccountKey=Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==;"
    "BlobEndpoint=http://127.0.0.1:10000/devstoreaccount1;"
    "QueueEndpoint=http://127.0.0.1:10001/devstoreaccount1;"
    "TableEndpoint=http://127.0.0.1:10002/devstoreaccount1;"
)


def _bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    return default if raw is None else raw.strip().lower() in {"1", "true", "yes", "on"}


STORAGE_CONNECTION_STRING = os.getenv("STORAGE_CONNECTION_STRING", AZURITE)
# Alamat Blob yang dilihat browser. Di docker-compose api memakai http://azurite:10000/...,
# sedangkan browser harus memakai http://127.0.0.1:10000/..., jadi URL SAS ditulis ulang.
BLOB_PUBLIC_ENDPOINT = os.getenv("BLOB_PUBLIC_ENDPOINT", "").rstrip("/")

QUEUE_NAME = os.getenv("QUEUE_NAME", "transcribe-jobs")
TABLE_PREFIX = os.getenv("TABLE_PREFIX", "")

JWT_SECRET = os.getenv("JWT_SECRET", "ganti-di-produksi-ini-hanya-untuk-lokal")
SESSION_DAYS = int(os.getenv("SESSION_DAYS", "7"))
COOKIE_SECURE = _bool("COOKIE_SECURE", False)

MIDTRANS_SERVER_KEY = os.getenv("MIDTRANS_SERVER_KEY", "")
MIDTRANS_CLIENT_KEY = os.getenv("MIDTRANS_CLIENT_KEY", "")
MIDTRANS_PRODUCTION = _bool("MIDTRANS_PRODUCTION", False)

WEB_DIST = os.getenv("WEB_DIST", os.path.join(os.path.dirname(__file__), "..", "web", "dist"))

# worker
VISIBILITY_TIMEOUT = int(os.getenv("VISIBILITY_TIMEOUT", str(90 * 60)))
RETRY_DELAY = int(os.getenv("RETRY_DELAY", "30"))
MAX_ATTEMPTS = int(os.getenv("MAX_ATTEMPTS", "3"))
MODELS_DIR = os.getenv("MODELS_DIR", os.path.join(os.path.dirname(__file__), "..", "models"))
CPU_THREADS = int(os.getenv("CPU_THREADS", "0"))
