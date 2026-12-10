"""Buku kredit (ARCHITECTURE §5.4).

Satu partisi tabel `credits` per pengguna: baris `balance` + semua baris transaksi.
Setiap perubahan saldo = satu entity group transaction:
  1. ganti baris `balance` dengan syarat ETag sama (optimistic concurrency),
  2. sisipkan baris transaksi dengan RowKey pasti (charge-{job}, refund-{job}, topup-{order}, ...).
Jadi saldo tidak pernah minus, tidak ada potongan ganda, dan riwayat selalu cocok dengan saldo.
"""

from __future__ import annotations

from azure.core import MatchConditions
from azure.core.exceptions import ResourceNotFoundError
from azure.data.tables import TableTransactionError, UpdateMode

from .storage import Storage, now_iso

BALANCE = "balance"


class InsufficientCredit(Exception):
    def __init__(self, needed: int, balance: int):
        super().__init__(f"butuh {needed}, saldo {balance}")
        self.needed = needed
        self.balance = balance


def open_account(st: Storage, user_id: str, bonus: int) -> None:
    """Baris saldo + bonus daftar dalam satu transaksi. Tidak apa-apa bila sudah ada."""
    at = now_iso()
    try:
        st.credits.submit_transaction(
            [
                ("create", {"PartitionKey": user_id, "RowKey": BALANCE, "balance": bonus}),
                (
                    "create",
                    {
                        "PartitionKey": user_id,
                        "RowKey": "bonus-signup",
                        "type": "bonus",
                        "amount": bonus,
                        "balance_after": bonus,
                        "note": "Bonus pendaftaran",
                        "created_at": at,
                    },
                ),
            ]
        )
    except TableTransactionError:
        pass  # sudah dibuat sebelumnya


def balance_of(st: Storage, user_id: str) -> int:
    try:
        return int(st.credits.get_entity(user_id, BALANCE)["balance"])
    except ResourceNotFoundError:
        return 0


def _exists(st: Storage, user_id: str, row_key: str) -> bool:
    try:
        st.credits.get_entity(user_id, row_key)
        return True
    except ResourceNotFoundError:
        return False


def apply(
    st: Storage,
    user_id: str,
    amount: int,
    row_key: str,
    kind: str,
    note: str,
    **extra: object,
) -> tuple[bool, int]:
    """Tambah (amount > 0) atau potong (amount < 0) saldo sekali saja per `row_key`.

    Mengembalikan (diterapkan_sekarang, saldo). Bila `row_key` sudah ada, tidak ada yang
    berubah (idempoten). Potongan yang membuat saldo minus memunculkan InsufficientCredit.
    """
    for _ in range(20):
        try:
            row = st.credits.get_entity(user_id, BALANCE)
        except ResourceNotFoundError:
            open_account(st, user_id, 0)
            continue
        if _exists(st, user_id, row_key):
            return False, int(row["balance"])
        current = int(row["balance"])
        after = current + amount
        if after < 0:
            raise InsufficientCredit(-amount, current)
        tx = {
            "PartitionKey": user_id,
            "RowKey": row_key,
            "type": kind,
            "amount": amount,
            "balance_after": after,
            "note": note,
            "created_at": now_iso(),
            **{k: v for k, v in extra.items() if v is not None},
        }
        try:
            st.credits.submit_transaction(
                [
                    (
                        "update",
                        {"PartitionKey": user_id, "RowKey": BALANCE, "balance": after},
                        {
                            "mode": UpdateMode.REPLACE,
                            "etag": row.metadata["etag"],
                            "match_condition": MatchConditions.IfNotModified,
                        },
                    ),
                    ("create", tx),
                ]
            )
            return True, after
        except TableTransactionError:
            # ETag berubah (ada transaksi lain) atau row_key baru saja dibuat proses lain: ulangi
            continue
    raise RuntimeError("saldo terus berubah, coba lagi")


def ledger(st: Storage, user_id: str, limit: int = 100) -> list[dict]:
    rows = [
        r
        for r in st.credits.query_entities("PartitionKey eq @p", parameters={"p": user_id})
        if r["RowKey"] != BALANCE
    ]
    rows.sort(key=lambda r: r.get("created_at", ""), reverse=True)
    return [
        {
            "at": r.get("created_at", ""),
            "note": r.get("note", r.get("type", "")),
            "amount": int(r["amount"]),
            "balance": int(r.get("balance_after", 0)),
        }
        for r in rows[:limit]
    ]
