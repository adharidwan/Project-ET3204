"""Uji elastisitas langsung di storage (ARCHITECTURE §10 & §12, BACKLOG BL-28/29/32).

Memasukkan N job sekaligus ke antrean atas nama akun uji (tanpa login, tanpa lewat api), lalu tiap
beberapa detik mencatat: job menunggu, job diproses, job selesai, dan eksekusi worker yang berjalan
(dari Azure CLI). Hasilnya CSV + grafik PNG di docs/, plus ringkasan RTF dan waktu tunggu per model.

    STORAGE_CONNECTION_STRING="..." python scripts/elasticity.py --jobs 16 --file rekaman.mp3 --label beban
    STORAGE_CONNECTION_STRING="..." python scripts/elasticity.py --mix --file rekaman.mp3 --label rtf
    python scripts/elasticity.py --plot docs/data/elastisitas-beban-....csv   # gambar ulang saja

--mix menjalankan keenam kombinasi model × pisah pembicara (satu job tiap kombinasi) untuk mengukur RTF.
Tanpa Azure CLI (mis. di Azurite), kolom eksekusi worker dikosongkan.
"""

from __future__ import annotations

import argparse
import csv
import math
import os
import shutil
import statistics
import subprocess
import sys
import time
from collections import Counter, defaultdict
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "scripts"))

from seed_demo import queue_file  # noqa: E402
from shared import credits, jobs  # noqa: E402
from shared.pricing import MODELS, credits_for  # noqa: E402
from shared.storage import Storage  # noqa: E402

MIX = [(m, d) for d in (False, True) for m in ("cepat", "standar", "akurat")]
AZ = shutil.which("az") or shutil.which("az.cmd")


def running_executions(job_name: str, rg: str) -> int | None:
    if not AZ:
        return None
    # query dibuat sederhana: di Windows az adalah az.cmd, dan cmd salah mengurai tanda kurung/kutip
    out = subprocess.run(
        [AZ, "containerapp", "job", "execution", "list", "-n", job_name, "-g", rg,
         "--query", "[].properties.status", "-o", "tsv"],
        capture_output=True, text=True,
    )
    if out.returncode != 0:
        return None
    return sum(1 for line in out.stdout.splitlines() if line.strip() == "Running")


def parse(ts: str | None) -> datetime | None:
    return datetime.fromisoformat(ts.replace("Z", "+00:00")) if ts else None


def plot(rows: list[list], n_jobs: int, png: str) -> None:
    try:
        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        print("matplotlib tidak ada; grafik dilewati (pip install -r requirements-dev.txt)")
        return
    t = [r[0] for r in rows]
    has_workers = any(r[5] != "" for r in rows)
    fig, ax = plt.subplots(figsize=(8, 4.2), dpi=150)
    ax.step(t, [r[1] for r in rows], where="post", label="Job menunggu di antrean", color="#8a93a6", linewidth=2)
    if has_workers:
        ax.step(t, [r[5] if r[5] != "" else 0 for r in rows], where="post",
                label="Eksekusi worker berjalan", color="#2f5bff", linewidth=2.4)
    ax.plot(t, [r[3] for r in rows], label="Job selesai (kumulatif)", color="#1f9d6b", linewidth=2, linestyle="--")
    ax.set_xlabel("Detik sejak job masuk antrean")
    ax.set_ylabel("Jumlah")
    peak = max((r[5] for r in rows if r[5] != ""), default=None)
    title = f"{n_jobs} job sekaligus" + (f": KEDA menjalankan hingga {peak} worker paralel" if peak else "")
    ax.set_title(title, fontsize=10)
    ax.grid(alpha=0.25)
    ax.set_ylim(bottom=0)
    ax.legend(frameon=False, fontsize=9)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    fig.tight_layout()
    fig.savefig(png)
    print(f"grafik: {os.path.relpath(png, ROOT)}")


def replot(csv_path: str) -> None:
    with open(csv_path, encoding="utf-8") as fh:
        rows = [[int(r[0]), int(r[1]), int(r[2]), int(r[3]), int(r[4]), int(r[5]) if r[5] else ""]
                for r in list(csv.reader(fh))[1:]]
    n = rows[0][1] + rows[0][2] + rows[0][3] + rows[0][4]
    name = os.path.splitext(os.path.basename(csv_path))[0]
    plot(rows, n, os.path.join(ROOT, "docs", "img", f"{name}.png"))


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--file", help="rekaman yang dimasukkan ke antrean")
    p.add_argument("--plot", metavar="CSV", help="hanya gambar ulang grafik dari CSV hasil uji sebelumnya")
    p.add_argument("--jobs", type=int, default=16)
    p.add_argument("--model", default="standar", choices=list(MODELS))
    p.add_argument("--diarize", action="store_true")
    p.add_argument("--mix", action="store_true", help="satu job untuk tiap model × pisah pembicara")
    p.add_argument("--lang", default="en")
    p.add_argument("--label", default="beban")
    p.add_argument("--interval", type=float, default=10)
    p.add_argument("--timeout", type=float, default=3600)
    p.add_argument("--worker-job", default=os.getenv("WORKER_JOB", "tf-worker"))
    p.add_argument("--rg", default=os.getenv("RG", "rg-transcribeflow"))
    args = p.parse_args()
    if args.plot:
        return replot(args.plot)
    if not args.file:
        p.error("--file wajib, kecuali memakai --plot")

    plan = MIX if args.mix else [(args.model, args.diarize)] * args.jobs
    st = Storage()
    data = open(args.file, "rb").read()
    stamp = datetime.now().strftime("%Y%m%d-%H%M")
    user_id = f"uji-{args.label}-{stamp}"

    # akun uji: hanya baris saldo (tanpa email/kata sandi, tidak bisa dipakai login)
    credits.open_account(st, user_id, 0)
    budget = sum(credits_for(3600, m, d) for m, d in plan)  # cukup untuk rekaman sampai 60 menit
    credits.apply(st, user_id, budget, "grant-uji", "grant", f"Kredit uji {args.label}")

    t0 = time.monotonic()
    for model, diarize in plan:
        queue_file(st, user_id, args.file, args.lang, model, diarize, data=data)
    print(f"{len(plan)} job masuk antrean dalam {time.monotonic() - t0:.1f} detik (akun {user_id})")

    rows = []
    while True:
        elapsed = time.monotonic() - t0
        entities = list(st.jobs.query_entities(f"PartitionKey eq '{user_id}'"))
        count = Counter(e["status"] for e in entities)
        execs = running_executions(args.worker_job, args.rg)
        done = count[jobs.COMPLETED] + count[jobs.FAILED]
        rows.append([round(elapsed), count[jobs.QUEUED], count[jobs.PROCESSING], count[jobs.COMPLETED],
                     count[jobs.FAILED], "" if execs is None else execs])
        print(f"t={elapsed:5.0f}s  menunggu={count[jobs.QUEUED]:3d}  diproses={count[jobs.PROCESSING]:3d}  "
              f"selesai={count[jobs.COMPLETED]:3d}  gagal={count[jobs.FAILED]:2d}  worker={execs}")
        if done >= len(plan) or elapsed > args.timeout:
            break
        time.sleep(max(0, args.interval - (time.monotonic() - t0 - elapsed)))

    os.makedirs(os.path.join(ROOT, "docs", "data"), exist_ok=True)
    os.makedirs(os.path.join(ROOT, "docs", "img"), exist_ok=True)
    name = f"elastisitas-{args.label}-{stamp}"
    csv_path = os.path.join(ROOT, "docs", "data", f"{name}.csv")
    with open(csv_path, "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["detik", "menunggu", "diproses", "selesai", "gagal", "eksekusi_worker"])
        w.writerows(rows)

    # ringkasan per job
    per: dict[str, list[dict]] = defaultdict(list)
    for e in entities:
        q, s, c = parse(e.get("queued_at")), parse(e.get("started_at")), parse(e.get("completed_at"))
        key = f"{MODELS[e['model']].name}{' + pisah' if e.get('diarize') else ''}"
        per[key].append({
            "status": e["status"],
            "rtf": e.get("rtf"),
            "tunggu": (s - q).total_seconds() if q and s else None,
            "total": (c - q).total_seconds() if q and c else None,
            "durasi": e.get("duration_sec"),
            "kredit": e.get("credits_charged"),
            "pembicara": e.get("speakers"),
        })
    print(f"\n{'model':<18}{'job':>4}{'rtf med':>9}{'tunggu med':>12}{'total med':>11}{'kredit':>8}")
    for key, items in sorted(per.items()):
        ok = [i for i in items if i["status"] == jobs.COMPLETED]
        med = lambda k: statistics.median([i[k] for i in ok if i[k] is not None]) if ok else math.nan  # noqa: E731
        print(f"{key:<18}{len(items):>4}{med('rtf'):>9.2f}{med('tunggu'):>11.0f}s{med('total'):>10.0f}s"
              f"{ok[0]['kredit'] if ok else '-':>8}")
    ends = [i["total"] for items in per.values() for i in items if i["total"] is not None]
    peak = max((r[5] for r in rows if r[5] != ""), default=None)
    print(f"\nsemua selesai dalam {max(ends):.0f} detik; eksekusi worker maks. bersamaan: {peak}")
    print(f"data: {os.path.relpath(csv_path, ROOT)}")

    plot(rows, len(plan), os.path.join(ROOT, "docs", "img", f"{name}.png"))

if __name__ == "__main__":
    main()
