"""Rekap kecepatan proses per model dari tabel `jobs` (PRD §10, BACKLOG BL-28).

RTF (real-time factor) = lama proses ÷ durasi rekaman. RTF 0,5 = rekaman 10 menit selesai dalam 5 menit.
Worker menulis kolom `rtf` dan `process_sec` di setiap job yang selesai.

    python scripts/rtf_report.py
    STORAGE_CONNECTION_STRING="..." python scripts/rtf_report.py    # data di Azure
"""

from __future__ import annotations

import os
import statistics
import sys
from collections import defaultdict

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from shared.pricing import MODELS  # noqa: E402
from shared.storage import Storage  # noqa: E402


def main() -> None:
    st = Storage()
    groups: dict[tuple[str, bool], list[tuple[float, float]]] = defaultdict(list)
    for row in st.jobs.query_entities("status eq 'completed'"):
        if row.get("rtf") is None or not row.get("duration_sec"):
            continue
        groups[(row.get("model", "standar"), bool(row.get("diarize")))].append(
            (float(row["rtf"]), float(row["duration_sec"]))
        )
    if not groups:
        print("belum ada job selesai yang mencatat rtf")
        return
    print(f"{'model':<10}{'pisah':<7}{'job':>5}{'menit':>9}{'rtf median':>12}{'rtf maks':>10}")
    for (model, diarize), items in sorted(groups.items()):
        rtfs = [r for r, _ in items]
        minutes = sum(d for _, d in items) / 60
        name = MODELS[model].name if model in MODELS else model
        print(f"{name:<10}{'ya' if diarize else '-':<7}{len(items):>5}{minutes:>9.1f}{statistics.median(rtfs):>12.2f}{max(rtfs):>10.2f}")


if __name__ == "__main__":
    main()
