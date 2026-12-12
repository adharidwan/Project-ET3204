"""Uji cepat setelah deploy: unggah rekaman contoh lewat URL SAS publik, antrekan, tunggu transkripnya.

Dijalankan di dalam container api. Tidak membuat akun; job dan saldo ujinya dihapus lagi di akhir.
    python -m scripts.smoke_job --model akurat --jobs 2
"""

from __future__ import annotations

import argparse
import sys
import time
import uuid
from pathlib import Path

import httpx

from shared import credits, jobs
from shared.storage import Storage, now_iso

SAMPLE = Path(__file__).parent / "samples" / "rapat-dua-orang.mp3"


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--model", default="standar")
    p.add_argument("--jobs", type=int, default=1)
    p.add_argument("--diarize", action="store_true")
    p.add_argument("--timeout", type=int, default=600)
    a = p.parse_args()

    st, user = Storage(), f"uji-{uuid.uuid4().hex}"
    data = SAMPLE.read_bytes()
    ids = [uuid.uuid4().hex for _ in range(a.jobs)]
    ok = True
    credits.open_account(st, user, 100)
    try:
        for job_id in ids:
            put = httpx.put(
                st.upload_sas_url(job_id), content=data, headers={"x-ms-blob-type": "BlockBlob"}, timeout=60
            )
            put.raise_for_status()
            row = {
                "PartitionKey": user, "RowKey": job_id, "filename": SAMPLE.name, "size_bytes": len(data),
                "content_type": "audio/mpeg", "language": "id", "model": a.model, "diarize": a.diarize,
                "speakers": 0, "status": jobs.QUEUED, "created_at": now_iso(), "queued_at": now_iso(),
            }
            st.jobs.create_entity(row)
            st.enqueue(job_id, user)
        print(f"unggah lewat alamat publik: {len(ids)} berkas")
        end = time.monotonic() + a.timeout
        for job_id in ids:
            while True:
                row = st.jobs.get_entity(user, job_id)
                if row["status"] in jobs.FINAL or time.monotonic() > end:
                    break
                time.sleep(2)
            res = st.read_result(job_id) if row["status"] == jobs.COMPLETED else None
            ok = ok and bool(res and res["segments"])
            print(
                f"{row['status']} durasi={row.get('duration_sec')}s proses={row.get('process_sec')}s "
                f"rtf={row.get('rtf')} mulai={row.get('started_at')} pembicara={row.get('speakers')} "
                f"{row.get('error_message', '')}"
            )
            if res:
                print("   ", " ".join(s["text"].strip() for s in res["segments"])[:200])
    finally:
        for job_id in ids:
            st.delete_files(job_id)
            st.jobs.delete_entity(user, job_id)
        for r in list(st.credits.query_entities("PartitionKey eq @p", parameters={"p": user})):
            st.credits.delete_entity(user, r["RowKey"])
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
