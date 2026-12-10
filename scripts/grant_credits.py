"""Tambah kredit ke akun tanpa Midtrans (untuk uji beban dan demo, ARCHITECTURE §12).

    python scripts/grant_credits.py nama@contoh.id 200
"""

from __future__ import annotations

import os
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from api import auth  # noqa: E402
from shared import credits  # noqa: E402
from shared.storage import Storage  # noqa: E402

if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    email, amount = sys.argv[1], int(sys.argv[2])
    st = Storage()
    user = auth.find_user(st, email)
    if user is None:
        sys.exit(f"akun {email} tidak ada")
    _, balance = credits.apply(st, user["user_id"], amount, f"grant-{uuid.uuid4().hex}", "grant", "Kredit dari admin")
    print(f"{email}: +{amount} kredit, saldo {balance}")
