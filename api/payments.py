"""Pembelian paket kredit (ARCHITECTURE §4.13).

Dua mode:
- **midtrans**: bila MIDTRANS_SERVER_KEY diisi. Order dibuat di Snap (sandbox), browser membuka
  popup Snap, lalu saldo ditambah setelah Status API Midtrans menyatakan lunas.
- **simulasi**: bila kunci Midtrans kosong. Order langsung dianggap lunas. Ini cadangan yang
  disebut di PRD §11 ("Midtrans diganti tombol beli simulasi") dan memudahkan demo lokal.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import uuid

import httpx

from shared import config, credits
from shared.pricing import PACKAGES, Package
from shared.storage import Storage, now_iso

PAID = {"settlement", "capture"}
FAILED = {"deny", "cancel", "expire", "failure"}

METHODS = {
    "qris": ["other_qris"],
    "gopay": ["gopay"],
    "va": ["bca_va", "bni_va", "bri_va", "echannel"],
}


def mode() -> str:
    return "midtrans" if config.MIDTRANS_SERVER_KEY else "simulasi"


def _snap_base() -> str:
    return "https://app.midtrans.com" if config.MIDTRANS_PRODUCTION else "https://app.sandbox.midtrans.com"


def _api_base() -> str:
    return "https://api.midtrans.com" if config.MIDTRANS_PRODUCTION else "https://api.sandbox.midtrans.com"


def snap_js_url() -> str:
    return f"{_snap_base()}/snap/snap.js"


def _auth() -> dict:
    token = base64.b64encode(f"{config.MIDTRANS_SERVER_KEY}:".encode()).decode()
    return {"Authorization": f"Basic {token}", "Accept": "application/json"}


def create_order(st: Storage, user_id: str, email: str, name: str, pack: Package, method: str) -> dict:
    order_id = uuid.uuid4().hex
    row = {
        "PartitionKey": "order",
        "RowKey": order_id,
        "user_id": user_id,
        "package": pack.id,
        "credits": pack.credits,
        "amount": pack.price,
        "method": method,
        "status": "pending",
        "mode": mode(),
        "created_at": now_iso(),
    }
    st.orders.create_entity(row)

    if mode() == "simulasi":
        settle(st, order_id, "settlement", payment_type=method)
        return {"order_id": order_id, "mode": "simulasi", "status": "paid"}

    body = {
        "transaction_details": {"order_id": order_id, "gross_amount": pack.price},
        "item_details": [
            {"id": pack.id, "price": pack.price, "quantity": 1, "name": f"Paket {pack.name} ({pack.credits} kredit)"}
        ],
        "customer_details": {"first_name": name, "email": email},
        "enabled_payments": METHODS.get(method, METHODS["qris"]),
    }
    r = httpx.post(f"{_snap_base()}/snap/v1/transactions", json=body, headers=_auth(), timeout=20)
    r.raise_for_status()
    return {"order_id": order_id, "mode": "midtrans", "status": "pending", "snap_token": r.json()["token"]}


def settle(st: Storage, order_id: str, transaction_status: str, payment_type: str = "", gross: str | None = None) -> str:
    """Tandai order lunas/gagal. Top-up kredit memakai RowKey topup-{order}, jadi aman dipanggil berulang."""
    row = st.orders.get_entity("order", order_id)
    if gross is not None and int(float(gross)) != int(row["amount"]):
        return row["status"]  # jumlah bayar tidak cocok dengan harga paket: abaikan
    if transaction_status in PAID:
        pack = PACKAGES[row["package"]]
        credits.apply(
            st,
            row["user_id"],
            int(row["credits"]),
            f"topup-{order_id}",
            "topup",
            f"Beli paket {pack.name}",
            order_id=order_id,
            package=pack.id,
        )
        if row["status"] != "paid":
            row.update(status="paid", paid_at=now_iso())
    elif transaction_status in FAILED and row["status"] == "pending":
        row["status"] = "failed"
    row.update(midtrans_status=transaction_status, payment_type=payment_type or row.get("payment_type", ""))
    st.orders.update_entity(row)
    return row["status"]


def check_status(st: Storage, order_id: str) -> str:
    """Tanya Status API Midtrans, lalu selesaikan order."""
    row = st.orders.get_entity("order", order_id)
    if row["status"] != "pending" or row.get("mode") == "simulasi":
        return row["status"]
    r = httpx.get(f"{_api_base()}/v2/{order_id}/status", headers=_auth(), timeout=20)
    if r.status_code == 404:
        return row["status"]
    data = r.json()
    status = data.get("transaction_status", "")
    if status == "capture" and data.get("fraud_status") not in (None, "accept"):
        status = "pending"
    return settle(st, order_id, status, data.get("payment_type", ""), data.get("gross_amount"))


def verify_signature(n: dict) -> bool:
    raw = f"{n.get('order_id', '')}{n.get('status_code', '')}{n.get('gross_amount', '')}{config.MIDTRANS_SERVER_KEY}"
    expected = hashlib.sha512(raw.encode()).hexdigest()
    return hmac.compare_digest(expected, str(n.get("signature_key", "")))
