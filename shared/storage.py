"""Akses Azure Storage (Table, Blob, Queue). Sama persis untuk Azurite dan Azure sungguhan."""

from __future__ import annotations

import json
import logging
import time
from datetime import datetime, timedelta, timezone
from functools import cached_property

from azure.core.exceptions import ResourceExistsError, ResourceNotFoundError, ServiceRequestError
from azure.data.tables import TableClient, TableServiceClient
from azure.storage.blob import (
    BlobSasPermissions,
    BlobServiceClient,
    CorsRule,
    generate_blob_sas,
)
from azure.storage.queue import QueueClient

from . import config

# log HTTP bawaan Azure SDK sangat ramai di level INFO
logging.getLogger("azure").setLevel(logging.WARNING)

UPLOADS = "uploads"
RESULTS = "results"
TABLES = ("users", "credits", "orders", "jobs")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def upload_path(job_id: str) -> str:
    return f"{job_id}/original"


def result_path(job_id: str) -> str:
    return f"{job_id}/segments.json"


class Storage:
    def __init__(self, conn: str | None = None):
        self.conn = conn or config.STORAGE_CONNECTION_STRING

    # ---------- klien ----------

    @cached_property
    def tables(self) -> TableServiceClient:
        return TableServiceClient.from_connection_string(self.conn)

    @cached_property
    def blobs(self) -> BlobServiceClient:
        return BlobServiceClient.from_connection_string(self.conn)

    @cached_property
    def queue(self) -> QueueClient:
        return QueueClient.from_connection_string(self.conn, config.QUEUE_NAME)

    def table(self, name: str) -> TableClient:
        return self.tables.get_table_client(config.TABLE_PREFIX + name)

    @property
    def users(self) -> TableClient:
        return self.table("users")

    @property
    def credits(self) -> TableClient:
        return self.table("credits")

    @property
    def orders(self) -> TableClient:
        return self.table("orders")

    @property
    def jobs(self) -> TableClient:
        return self.table("jobs")

    # ---------- persiapan ----------

    def ensure(self, cors_origins: list[str] | None = None, attempts: int = 15) -> None:
        """Buat tabel, container, dan antrean bila belum ada. Aman dipanggil berulang.
        Dicoba ulang beberapa kali karena storage (Azurite) bisa belum siap saat container baru nyala."""
        for k in range(attempts):
            try:
                return self._ensure(cors_origins)
            except ServiceRequestError:
                if k == attempts - 1:
                    raise
                time.sleep(2)

    def _ensure(self, cors_origins: list[str] | None) -> None:
        for name in TABLES:
            try:
                self.tables.create_table(config.TABLE_PREFIX + name)
            except ResourceExistsError:
                pass
        for name in (UPLOADS, RESULTS):
            try:
                self.blobs.create_container(name)
            except ResourceExistsError:
                pass
        try:
            self.queue.create_queue()
        except ResourceExistsError:
            pass
        if cors_origins:
            # browser mengunggah langsung ke Blob, jadi Blob harus mengizinkan origin situs
            rule = CorsRule(
                allowed_origins=cors_origins,
                allowed_methods=["PUT", "OPTIONS", "GET", "HEAD"],
                allowed_headers=["*"],
                exposed_headers=["*"],
                max_age_in_seconds=3600,
            )
            self.blobs.set_service_properties(cors=[rule])

    # ---------- blob ----------

    def upload_sas_url(self, job_id: str, hours: int = 1) -> str:
        """URL tulis-saja untuk satu berkas, berlaku `hours` jam (ARCHITECTURE §11)."""
        blob = self.blobs.get_blob_client(UPLOADS, upload_path(job_id))
        sas = generate_blob_sas(
            account_name=self.blobs.account_name,
            container_name=UPLOADS,
            blob_name=upload_path(job_id),
            account_key=self.blobs.credential.account_key,
            permission=BlobSasPermissions(create=True, write=True),
            expiry=datetime.now(timezone.utc) + timedelta(hours=hours),
            start=datetime.now(timezone.utc) - timedelta(minutes=5),
        )
        url = blob.url
        if config.BLOB_PUBLIC_ENDPOINT:
            url = config.BLOB_PUBLIC_ENDPOINT + url[len(self.blobs.url.rstrip("/")) :]
        return f"{url}?{sas}"

    def upload_exists(self, job_id: str) -> int | None:
        """Ukuran berkas yang sudah diunggah, atau None bila belum ada."""
        try:
            return self.blobs.get_blob_client(UPLOADS, upload_path(job_id)).get_blob_properties().size
        except ResourceNotFoundError:
            return None

    def put_upload(self, job_id: str, data: bytes) -> None:
        self.blobs.get_blob_client(UPLOADS, upload_path(job_id)).upload_blob(data, overwrite=True)

    def download_upload(self, job_id: str, path: str) -> None:
        with open(path, "wb") as fh:
            self.blobs.get_blob_client(UPLOADS, upload_path(job_id)).download_blob().readinto(fh)

    def write_result(self, job_id: str, payload: dict) -> None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.blobs.get_blob_client(RESULTS, result_path(job_id)).upload_blob(data, overwrite=True)

    def read_result(self, job_id: str) -> dict | None:
        try:
            raw = self.blobs.get_blob_client(RESULTS, result_path(job_id)).download_blob().readall()
        except ResourceNotFoundError:
            return None
        return json.loads(raw)

    def delete_files(self, job_id: str) -> None:
        for container, path in ((UPLOADS, upload_path(job_id)), (RESULTS, result_path(job_id))):
            try:
                self.blobs.get_blob_client(container, path).delete_blob()
            except ResourceNotFoundError:
                pass

    # ---------- antrean ----------

    def enqueue(self, job_id: str, user_id: str) -> None:
        self.queue.send_message(json.dumps({"job_id": job_id, "user_id": user_id}))
