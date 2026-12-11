"""Alur api terhadap Azurite: daftar, saldo, beli paket (simulasi), job, potong kredit idempoten."""

import threading
import uuid

import pytest
from fastapi.testclient import TestClient

from api.main import app, st
from shared import credits


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _register(client: TestClient) -> TestClient:
    email = f"u{uuid.uuid4().hex[:8]}@contoh.id"
    r = client.post("/api/auth/register", json={"name": "Uji", "email": email, "password": "rahasia123"})
    assert r.status_code == 200, r.text
    return client


def test_register_gives_bonus_and_session(client):
    _register(client)
    me = client.get("/api/me").json()
    assert me["balance"] == 15
    ledger = client.get("/api/credits/transactions").json()
    assert ledger[0]["note"] == "Bonus pendaftaran" and ledger[0]["amount"] == 15


def test_login_wrong_password(client):
    email = f"u{uuid.uuid4().hex[:8]}@contoh.id"
    client.post("/api/auth/register", json={"name": "A", "email": email, "password": "rahasia123"})
    r = client.post("/api/auth/login", json={"email": email, "password": "salah-sekali"})
    assert r.status_code == 401
    r = client.post("/api/auth/login", json={"email": email.upper(), "password": "rahasia123"})
    assert r.status_code == 200


def test_requires_login():
    with TestClient(app) as anon:
        assert anon.get("/api/me").status_code == 401
        assert anon.get("/api/jobs").status_code == 401


def test_buy_package_simulated(client):
    _register(client)
    r = client.post("/api/credits/orders", json={"package": "hemat", "method": "qris"})
    assert r.status_code == 200, r.text
    assert r.json()["mode"] == "simulasi" and r.json()["status"] == "paid"
    assert client.get("/api/me").json()["balance"] == 75
    # VA tidak boleh untuk paket Hemat
    assert client.post("/api/credits/orders", json={"package": "hemat", "method": "va"}).status_code == 422


def test_create_job_checks_balance_and_format(client):
    _register(client)
    bad = client.post("/api/jobs", json={"filename": "a.exe", "size_bytes": 10})
    assert bad.status_code == 422
    # 20 menit standar = 20 kredit, saldo 15
    poor = client.post("/api/jobs", json={"filename": "a.mp3", "size_bytes": 10, "estimated_duration_sec": 1200})
    assert poor.status_code == 402
    ok = client.post(
        "/api/jobs",
        json={"filename": "rapat.mp3", "size_bytes": 10, "estimated_duration_sec": 300, "model": "cepat", "diarize": True},
    )
    assert ok.status_code == 200, ok.text
    body = ok.json()
    assert body["job"]["status"] == "awaiting_upload" and body["job"]["estimate"] == 5
    assert "sig=" in body["upload_url"]

    job_id = body["job"]["id"]
    assert client.post(f"/api/jobs/{job_id}/submit").status_code == 409  # belum diunggah
    st.put_upload(job_id, b"bukan audio")
    r = client.post(f"/api/jobs/{job_id}/submit")
    assert r.status_code == 202 and r.json()["status"] == "queued"
    assert [j["id"] for j in client.get("/api/jobs").json()] == [job_id]


def test_other_users_job_is_404(client):
    _register(client)
    job_id = client.post("/api/jobs", json={"filename": "x.wav", "size_bytes": 5}).json()["job"]["id"]
    _register(client)  # sesi berganti ke pengguna lain
    assert client.get(f"/api/jobs/{job_id}").status_code == 404


def test_charge_is_idempotent_and_never_negative():
    user = uuid.uuid4().hex
    credits.open_account(st, user, 10)
    assert credits.apply(st, user, -4, "charge-a", "charge", "a") == (True, 6)
    assert credits.apply(st, user, -4, "charge-a", "charge", "a") == (False, 6)  # pesan ganda
    with pytest.raises(credits.InsufficientCredit):
        credits.apply(st, user, -7, "charge-b", "charge", "b")
    assert credits.balance_of(st, user) == 6


def test_concurrent_charges_keep_balance_consistent():
    user = uuid.uuid4().hex
    credits.open_account(st, user, 10)
    results = []

    def charge(k: int) -> None:
        try:
            results.append(credits.apply(st, user, -3, f"charge-{k}", "charge", str(k))[0])
        except credits.InsufficientCredit:
            results.append(False)

    threads = [threading.Thread(target=charge, args=(k,)) for k in range(6)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    # 10 kredit cukup untuk tepat 3 potongan @3
    assert results.count(True) == 3
    assert credits.balance_of(st, user) == 1
    assert len(credits.ledger(st, user)) == 4  # bonus + 3 potongan
