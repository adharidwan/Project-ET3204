"""Siapkan akun demo: saldo besar + contoh transkripsi yang sudah diproses worker.

    python scripts/seed_demo.py               # akun + 500 kredit
    python scripts/seed_demo.py --samples     # + unggah rekaman contoh ke antrean (worker harus jalan)

Login demo (ganti lewat env DEMO_EMAIL / DEMO_PASSWORD):
    email     demo@transcribeflow.id
    password  demo-tubes-2026

Untuk Azure: set STORAGE_CONNECTION_STRING ke storage account Azure sebelum menjalankan.
"""

from __future__ import annotations

import argparse
import os
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from api import auth  # noqa: E402
from shared import credits, jobs  # noqa: E402
from shared.storage import Storage, now_iso  # noqa: E402

EMAIL = os.getenv("DEMO_EMAIL", "demo@transcribeflow.id")
PASSWORD = os.getenv("DEMO_PASSWORD", "demo-tubes-2026")
NAME = os.getenv("DEMO_NAME", "Demo")
GRANT = int(os.getenv("DEMO_CREDITS", "500"))

SAMPLES_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "samples")
SAMPLES = [
    # (berkas, bahasa, model, pisah pembicara, jumlah pembicara)
    ("rapat-dua-orang.mp3", "en", "standar", True, 0),
    ("rapat-dua-orang.mp3", "en", "cepat", False, 0),
]


def queue_file(
    st: Storage,
    user_id: str,
    path: str,
    lang: str,
    model: str,
    diarize: bool = False,
    speakers: int = 0,
    data: bytes | None = None,
) -> str:
    """Buat job langsung di storage dan masukkan ke antrean, tanpa lewat api (tanpa login)."""
    if data is None:
        with open(path, "rb") as fh:
            data = fh.read()
    job_id = uuid.uuid4().hex
    st.jobs.create_entity(
        {
            "PartitionKey": user_id,
            "RowKey": job_id,
            "filename": os.path.basename(path),
            "size_bytes": len(data),
            "content_type": "audio/mpeg",
            "language": lang,
            "model": model,
            "diarize": diarize,
            "speakers": speakers,
            "status": jobs.QUEUED,
            "created_at": now_iso(),
            "queued_at": now_iso(),
        }
    )
    st.put_upload(job_id, data)
    st.enqueue(job_id, user_id)
    return job_id


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--samples", action="store_true", help="masukkan rekaman contoh ke antrean")
    args = p.parse_args()

    st = Storage()
    st.ensure()
    user = auth.find_user(st, EMAIL)
    if user is None:
        user = auth.create_user(st, NAME, EMAIL, PASSWORD)
        print(f"akun dibuat: {EMAIL}")
    else:
        print(f"akun sudah ada: {EMAIL}")
    applied, balance = credits.apply(st, user["user_id"], GRANT, "grant-demo", "grant", "Kredit demo")
    print(f"saldo {balance} kredit" + ("" if applied else " (kredit demo sudah pernah diberikan)"))

    if args.samples:
        for filename, lang, model, diarize, speakers in SAMPLES:
            queue_file(st, user["user_id"], os.path.join(SAMPLES_DIR, filename), lang, model, diarize, speakers)
            print(f"contoh masuk antrean: {filename} ({model}{', pisah pembicara' if diarize else ''})")


if __name__ == "__main__":
    main()
