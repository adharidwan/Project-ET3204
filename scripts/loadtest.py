"""Uji beban lewat API publik (ARCHITECTURE §12): akun baru, kredit admin, N job sekaligus.

    python scripts/loadtest.py --base http://localhost:8000 --jobs 20
    python scripts/loadtest.py --base https://<app>.azurecontainerapps.io --jobs 20 --file scripts/samples/rapat-dua-orang.mp3

Kredit ditambahkan langsung ke storage, jadi STORAGE_CONNECTION_STRING harus menunjuk ke storage
yang sama dengan api yang diuji.
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
import time
import uuid

import httpx

HERE = os.path.dirname(os.path.abspath(__file__))


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--base", default="http://localhost:8000")
    p.add_argument("--jobs", type=int, default=20)
    p.add_argument("--file", default=os.path.join(HERE, "samples", "rapat-dua-orang.mp3"))
    p.add_argument("--model", default="cepat")
    p.add_argument("--diarize", action="store_true")
    args = p.parse_args()

    c = httpx.Client(base_url=args.base, timeout=60)
    email = f"loadtest-{uuid.uuid4().hex[:8]}@contoh.id"
    c.post("/api/auth/register", json={"name": "Uji Beban", "email": email, "password": "uji-beban-123"}).raise_for_status()
    subprocess.run([sys.executable, os.path.join(HERE, "grant_credits.py"), email, str(args.jobs * 5)], check=True)

    data = open(args.file, "rb").read()
    started = time.monotonic()
    ids = []
    for k in range(args.jobs):
        r = c.post(
            "/api/jobs",
            json={
                "filename": f"uji-{k:02d}{os.path.splitext(args.file)[1]}",
                "size_bytes": len(data),
                "language": "en",
                "model": args.model,
                "diarize": args.diarize,
            },
        )
        r.raise_for_status()
        body = r.json()
        httpx.put(body["upload_url"], content=data, headers={"x-ms-blob-type": "BlockBlob"}, timeout=120).raise_for_status()
        c.post(f"/api/jobs/{body['job']['id']}/submit").raise_for_status()
        ids.append(body["job"]["id"])
    print(f"{len(ids)} job masuk antrean dalam {time.monotonic() - started:.1f} s; akun {email}")

    while True:
        states = [j["status"] for j in c.get("/api/jobs").json()]
        counts = {s: states.count(s) for s in sorted(set(states))}
        print(f"{time.monotonic() - started:6.0f} s  {counts}", flush=True)
        if all(s in ("completed", "failed") for s in states):
            break
        time.sleep(10)
    print(f"selesai dalam {time.monotonic() - started:.0f} s; saldo akhir {c.get('/api/me').json()['balance']}")


if __name__ == "__main__":
    main()
