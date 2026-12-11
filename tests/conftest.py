"""Tes berjalan terhadap Azurite (docker compose up azurite). Tiap sesi tes memakai tabel & antrean sendiri."""

import os
import sys
import uuid

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

run = uuid.uuid4().hex[:8]
os.environ["TABLE_PREFIX"] = f"t{run}"
os.environ["QUEUE_NAME"] = f"test-{run}"
os.environ.pop("MIDTRANS_SERVER_KEY", None)
