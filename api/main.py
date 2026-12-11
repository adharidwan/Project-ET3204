"""Service `api`: akun, kredit, job, unduhan, dan menyajikan web (ARCHITECTURE §9)."""

from __future__ import annotations

import logging
import os
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Literal

from azure.core.exceptions import ResourceNotFoundError
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse
from pydantic import BaseModel, Field

from api import auth, payments
from api.auth import Authed, Session
from shared import config, credits, jobs
from shared.formats import FORMATS
from shared.pricing import (
    EXTENSIONS,
    LANGUAGES,
    MAX_BYTES,
    MAX_SPEAKERS,
    MIN_SPEAKERS,
    MODELS,
    PACKAGES,
    credits_for,
    public_config,
)
from shared.storage import Storage, now_iso

log = logging.getLogger("api")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")

st = Storage()


@asynccontextmanager
async def lifespan(_: FastAPI):
    origins = [o.strip() for o in os.getenv("BLOB_CORS_ORIGINS", "*").split(",") if o.strip()]
    st.ensure(cors_origins=origins)
    log.info("storage siap; mode pembayaran: %s", payments.mode())
    if config.JWT_SECRET.startswith("ganti-di-produksi") and config.COOKIE_SECURE:
        log.warning("JWT_SECRET masih nilai bawaan; isi dengan string acak sebagai secret Container Apps")
    yield


app = FastAPI(title="TranscribeFlow API", docs_url="/api/docs", openapi_url="/api/openapi.json", lifespan=lifespan)


@app.exception_handler(HTTPException)
async def _http_error(_: Request, exc: HTTPException) -> JSONResponse:
    # web membaca `detail` dan menampilkannya apa adanya
    return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)


@app.get("/healthz")
def healthz() -> dict:
    return {"ok": True}


# ---------- konfigurasi publik ----------


@app.get("/api/config")
def get_config() -> dict:
    return {
        **public_config(),
        "payment": {
            "mode": payments.mode(),
            "clientKey": config.MIDTRANS_CLIENT_KEY,
            "snapJs": payments.snap_js_url(),
        },
    }


# ---------- akun ----------


class RegisterIn(BaseModel):
    name: str = Field(max_length=80)
    email: str = Field(max_length=200)
    password: str = Field(max_length=200)


class LoginIn(BaseModel):
    email: str = Field(max_length=200)
    password: str = Field(max_length=200)


def _me(s: Session) -> dict:
    return {"user": {"name": s.name, "email": s.email}, "balance": credits.balance_of(st, s.user_id)}


@app.post("/api/auth/register")
def register(body: RegisterIn, response: Response) -> dict:
    user = auth.create_user(st, body.name, body.email, body.password)
    auth.start_session(response, user)
    return _me(Session(user["user_id"], user["RowKey"], user["name"]))


@app.post("/api/auth/login")
def login(body: LoginIn, response: Response) -> dict:
    user = auth.find_user(st, body.email)
    if not user or not auth.check_password(body.password, user["password_hash"]):
        raise HTTPException(401, "Email atau kata sandi salah.")
    credits.open_account(st, user["user_id"], 0)  # jaga-jaga bila langkah saldo saat daftar gagal
    auth.start_session(response, user)
    return _me(Session(user["user_id"], user["RowKey"], user["name"]))


@app.post("/api/auth/logout")
def logout(response: Response) -> dict:
    auth.end_session(response)
    return {"ok": True}


@app.get("/api/me")
def me(s: Session = Authed) -> dict:
    return _me(s)


# ---------- kredit ----------


@app.get("/api/credits/packages")
def packages() -> list[dict]:
    return public_config()["packages"]


@app.get("/api/credits/transactions")
def transactions(s: Session = Authed) -> list[dict]:
    return credits.ledger(st, s.user_id)


class OrderIn(BaseModel):
    package: str
    method: Literal["qris", "gopay", "va"] = "qris"


@app.post("/api/credits/orders")
def create_order(body: OrderIn, s: Session = Authed) -> dict:
    pack = PACKAGES.get(body.package)
    if not pack:
        raise HTTPException(404, "Paket tidak ditemukan.")
    if body.method == "va" and not pack.va:
        raise HTTPException(422, "Virtual account hanya untuk paket Reguler dan Pro.")
    try:
        out = payments.create_order(st, s.user_id, s.email, s.name, pack, body.method)
    except Exception:
        log.exception("gagal membuat order Midtrans")
        raise HTTPException(502, "Midtrans sedang tidak bisa dihubungi. Coba lagi sebentar.") from None
    return {**out, "balance": credits.balance_of(st, s.user_id)}


@app.get("/api/credits/orders/{order_id}")
def order_status(order_id: str, s: Session = Authed) -> dict:
    try:
        row = st.orders.get_entity("order", order_id)
    except ResourceNotFoundError:
        raise HTTPException(404, "Order tidak ditemukan.") from None
    if row["user_id"] != s.user_id:
        raise HTTPException(404, "Order tidak ditemukan.")
    status = payments.check_status(st, order_id)
    return {"order_id": order_id, "status": status, "balance": credits.balance_of(st, s.user_id)}


@app.post("/api/payments/midtrans/notify")
async def midtrans_notify(request: Request) -> dict:
    n = await request.json()
    if not payments.verify_signature(n):
        raise HTTPException(403, "signature tidak valid")
    try:
        # notifikasi tidak dipercaya begitu saja: status dicek ulang ke Status API
        payments.check_status(st, str(n["order_id"]))
    except ResourceNotFoundError:
        raise HTTPException(404, "order tidak dikenal") from None
    return {"ok": True}


# ---------- job ----------


class JobIn(BaseModel):
    filename: str = Field(max_length=255)
    size_bytes: int = Field(ge=1)
    content_type: str = Field(default="", max_length=100)
    language: Literal["id", "en"] = "id"
    model: str = "standar"
    diarize: bool = False
    speakers: int | None = None  # None = dihitung otomatis
    estimated_duration_sec: float | None = Field(default=None, ge=0)


def _get_job(s: Session, job_id: str) -> dict:
    try:
        return st.jobs.get_entity(s.user_id, job_id)  # job orang lain tidak akan ketemu → 404
    except ResourceNotFoundError:
        raise HTTPException(404, "Transkripsi tidak ditemukan.") from None


def _expire_if_stale(row: dict) -> dict:
    """awaiting_upload lebih dari 1 jam → failed (ARCHITECTURE §7.2)."""
    if row["status"] != jobs.AWAITING_UPLOAD:
        return row
    created = datetime.fromisoformat(row["created_at"])
    if datetime.now(timezone.utc) - created > timedelta(hours=1):
        row.update(
            status=jobs.FAILED,
            error_code="UPLOAD_EXPIRED",
            error_message=jobs.message("UPLOAD_EXPIRED"),
            credits_charged=0,
        )
        st.jobs.update_entity(row)
    return row


@app.post("/api/jobs")
def create_job(body: JobIn, s: Session = Authed) -> dict:
    ext = body.filename.rsplit(".", 1)[-1].lower() if "." in body.filename else ""
    if ext not in EXTENSIONS:
        raise HTTPException(422, f"Format .{ext} tidak didukung. Gunakan {', '.join(EXTENSIONS)}.")
    if body.size_bytes > MAX_BYTES:
        raise HTTPException(422, f"Ukuran maksimal {MAX_BYTES // 1024 // 1024} MB.")
    if body.model not in MODELS:
        raise HTTPException(422, "Model tidak dikenal.")
    if body.speakers is not None and not (MIN_SPEAKERS <= body.speakers <= MAX_SPEAKERS):
        raise HTTPException(422, f"Jumlah pembicara {MIN_SPEAKERS}–{MAX_SPEAKERS}, atau biarkan otomatis.")

    balance = credits.balance_of(st, s.user_id)
    estimate = (
        credits_for(body.estimated_duration_sec, body.model, body.diarize)
        if body.estimated_duration_sec
        else None
    )
    if balance < (estimate or 1):
        need = estimate or 1
        raise HTTPException(402, f"Kredit tidak cukup: butuh {need}, saldo {balance}. Tambah {need - balance} kredit lagi.")

    job_id = uuid.uuid4().hex
    row = {
        "PartitionKey": s.user_id,
        "RowKey": job_id,
        "filename": body.filename,
        "size_bytes": body.size_bytes,
        "content_type": body.content_type,
        "language": body.language,
        "model": body.model,
        "diarize": body.diarize,
        "speakers": body.speakers or 0,
        "status": jobs.AWAITING_UPLOAD,
        "estimated_duration_sec": body.estimated_duration_sec,
        "estimated_credits": estimate,
        "created_at": now_iso(),
    }
    st.jobs.create_entity({k: v for k, v in row.items() if v is not None})
    log.info("job dibuat job_id=%s user=%s model=%s diarize=%s", job_id, s.user_id, body.model, body.diarize)
    return {"job": jobs.to_public(row), "upload_url": st.upload_sas_url(job_id)}


@app.post("/api/jobs/{job_id}/submit", status_code=202)
def submit_job(job_id: str, s: Session = Authed) -> dict:
    row = _expire_if_stale(_get_job(s, job_id))
    if row["status"] != jobs.AWAITING_UPLOAD:
        return jobs.to_public(row)  # sudah diajukan: idempoten
    size = st.upload_exists(job_id)
    if not size:
        raise HTTPException(409, "Berkas belum selesai diunggah.")
    row.update(status=jobs.QUEUED, queued_at=now_iso(), size_bytes=size)
    st.jobs.update_entity(row)
    st.enqueue(job_id, s.user_id)
    log.info("job masuk antrean job_id=%s", job_id)
    return jobs.to_public(row)


@app.get("/api/jobs")
def list_jobs(s: Session = Authed) -> list[dict]:
    rows = [
        _expire_if_stale(r) for r in st.jobs.query_entities("PartitionKey eq @p", parameters={"p": s.user_id})
    ]
    rows.sort(key=lambda r: r.get("created_at", ""), reverse=True)
    return [jobs.to_public(r) for r in rows]


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str, s: Session = Authed) -> dict:
    return jobs.to_public(_expire_if_stale(_get_job(s, job_id)))


def _result(s: Session, job_id: str) -> dict:
    row = _get_job(s, job_id)
    if row["status"] != jobs.COMPLETED:
        raise HTTPException(409, "Transkrip belum selesai.")
    data = st.read_result(job_id)
    if data is None:
        raise HTTPException(404, "Hasil transkrip tidak ditemukan.")
    return data


@app.get("/api/jobs/{job_id}/transcript")
def transcript(job_id: str, s: Session = Authed) -> dict:
    data = _result(s, job_id)
    return {
        "speakers": data.get("speakers", 0),
        "segments": [
            [x["start"], x["end"], x["text"], x["speaker"]] if x.get("speaker") else [x["start"], x["end"], x["text"]]
            for x in data["segments"]
        ],
    }


@app.get("/api/jobs/{job_id}/download")
def download(job_id: str, format: Literal["txt", "srt", "vtt"] = "txt", s: Session = Authed) -> Response:
    data = _result(s, job_id)
    row = _get_job(s, job_id)
    base = row["filename"].rsplit(".", 1)[0] or "transkrip"
    body = FORMATS[format](data["segments"])
    safe = "".join(c if c.isalnum() or c in "-_ " else "_" for c in base).strip() or "transkrip"
    return PlainTextResponse(
        body,
        media_type="text/vtt; charset=utf-8" if format == "vtt" else "text/plain; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{safe}.{format}"'},
    )


@app.delete("/api/jobs/{job_id}")
def delete_job(job_id: str, s: Session = Authed) -> dict:
    row = _get_job(s, job_id)
    if row["status"] in (jobs.QUEUED, jobs.PROCESSING):
        raise HTTPException(409, "Transkripsi sedang berjalan. Tunggu sampai selesai.")
    st.delete_files(job_id)
    st.jobs.delete_entity(s.user_id, job_id)
    return {"ok": True}


# ---------- web (hasil build Vite) ----------

DIST = Path(config.WEB_DIST).resolve()


@app.get("/{path:path}", include_in_schema=False)
def web(path: str) -> Response:
    if path.startswith("api/"):
        raise HTTPException(404, "Tidak ditemukan.")
    target = (DIST / path).resolve()
    if path and target.is_file() and DIST in target.parents:
        return FileResponse(target)
    index = DIST / "index.html"
    if index.is_file():
        return FileResponse(index)  # rute React (/dasbor, /job/...) ditangani di browser
    return PlainTextResponse("Web belum di-build. Jalankan: cd web; npm run build", status_code=404)
