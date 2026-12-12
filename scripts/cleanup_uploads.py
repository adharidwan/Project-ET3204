"""Hapus berkas asli yang sudah lebih dari N hari sejak diunggah.

Di Azure ini dikerjakan lifecycle policy (infra/provision.sh). Di VM, Azurite tidak punya fitur itu.
    python -m scripts.cleanup_uploads --days 7                  # sekali jalan
    python -m scripts.cleanup_uploads --days 7 --every-hours 6  # berulang
"""

from __future__ import annotations

import argparse
import logging
import time
from datetime import datetime, timedelta, timezone

from azure.core.exceptions import AzureError

from shared.storage import UPLOADS, Storage

log = logging.getLogger("cleanup")


def cleanup(st: Storage, days: float) -> int:
    limit = datetime.now(timezone.utc) - timedelta(days=days)
    container = st.blobs.get_container_client(UPLOADS)
    old = [b.name for b in container.list_blobs() if b.last_modified < limit]
    for name in old:
        container.delete_blob(name)
    return len(old)


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--days", type=float, default=7)
    p.add_argument("--every-hours", type=float, default=0, help="0 = sekali jalan")
    a = p.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    st = Storage()
    if not a.every_hours:
        log.info("berkas dihapus: %d", cleanup(st, a.days))
        return
    while True:
        try:
            log.info("berkas dihapus: %d", cleanup(st, a.days))
            time.sleep(a.every_hours * 3600)
        except AzureError:
            log.exception("pembersihan gagal, dicoba lagi 5 menit lagi")
            time.sleep(300)


if __name__ == "__main__":
    main()
