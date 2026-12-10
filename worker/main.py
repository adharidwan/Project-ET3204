"""Service `worker` (ARCHITECTURE §6 langkah 4, §8).

Di Azure tiap eksekusi Container Apps Job memproses satu pesan lalu selesai (WORKER_MODE=once),
dan KEDA yang menentukan berapa eksekusi berjalan bersamaan. Di lokal worker berjalan sebagai
loop biasa yang terus membaca antrean.

    python -m worker.main            # loop
    WORKER_MODE=once python -m worker.main
"""

from __future__ import annotations

import json
import logging
import os
import signal
import tempfile
import time

from azure.core.exceptions import ResourceNotFoundError

from shared import config, credits, jobs
from shared.pricing import MAX_SECONDS, MODELS, credits_for
from shared.storage import Storage, now_iso

from . import asr
from .media import MediaError, probe, read_wav, to_wav

log = logging.getLogger("worker")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")

st = Storage()
stopping = False


def _update(row: dict, **fields: object) -> None:
    row.update(fields)
    st.jobs.update_entity(row)


def _fail(row: dict, code: str, **kw: object) -> None:
    _update(
        row,
        status=jobs.FAILED,
        error_code=code,
        error_message=jobs.message(code, **kw),
        completed_at=now_iso(),
    )
    log.info("job gagal job_id=%s code=%s", row["RowKey"], code)


def _refund(row: dict) -> None:
    charged = int(row.get("credits_charged") or 0)
    if charged > 0:
        credits.apply(
            st,
            row["PartitionKey"],
            charged,
            f"refund-{row['RowKey']}",
            "refund",
            f"Pengembalian {row.get('filename', '')}",
            job_id=row["RowKey"],
        )


def process(row: dict) -> None:
    """Satu job dari awal sampai `completed`. MediaError/InsufficientCredit ditangani di sini;
    error lain dibiarkan naik supaya pesan dicoba ulang."""
    job_id, user_id = row["RowKey"], row["PartitionKey"]
    model = row.get("model", "standar") if row.get("model") in MODELS else "standar"
    diarize = bool(row.get("diarize"))
    _update(row, status=jobs.PROCESSING, started_at=row.get("started_at") or now_iso())

    with tempfile.TemporaryDirectory(prefix=f"tf-{job_id[:8]}-") as tmp:
        src = os.path.join(tmp, "original")
        wav = os.path.join(tmp, "audio.wav")
        st.download_upload(job_id, src)

        # 1. cek berkas sebelum memotong kredit
        try:
            duration = probe(src)
        except MediaError as e:
            return _fail_media(row, e.code)
        if duration > MAX_SECONDS + 1:
            _update(row, duration_sec=round(duration, 2))
            return _fail_media(row, "TOO_LONG", duration=jobs.hms(duration))

        # 2. potong kredit sesuai durasi asli; aman bila pesan diproses dua kali
        cost = credits_for(duration, model, diarize)
        try:
            credits.apply(
                st,
                user_id,
                -cost,
                f"charge-{job_id}",
                "charge",
                f"Transkripsi {row.get('filename', '')}",
                job_id=job_id,
            )
        except credits.InsufficientCredit as e:
            _update(row, duration_sec=round(duration, 2), credits_charged=0)
            return _fail(row, "INSUFFICIENT_CREDIT", needed=e.needed, balance=e.balance)
        _update(row, duration_sec=round(duration, 2), credits_charged=cost)

        # 3. transkripsi (+ pisah pembicara)
        t0 = time.monotonic()
        try:
            to_wav(src, wav)
        except MediaError as e:
            raise RuntimeError(f"ffmpeg gagal: {e.code}") from e
        samples, rate = read_wav(wav)
        segments = asr.transcribe(samples, row.get("language", "id"), model, words=diarize)
        speakers = 0
        if diarize:
            turns = asr.diarize(samples, rate, int(row.get("speakers") or 0))
            segments, speakers = asr.assign_speakers(segments, turns)
        else:
            segments = [{k: s[k] for k in ("start", "end", "text")} for s in segments]
        took = time.monotonic() - t0

        st.write_result(
            job_id,
            {
                "job_id": job_id,
                "language": row.get("language", "id"),
                "duration_sec": round(duration, 2),
                "model": f"faster-whisper-{MODELS[model].whisper}-int8",
                "diarize": diarize,
                "speakers": speakers,
                "segments": segments,
            },
        )
        _update(
            row,
            status=jobs.COMPLETED,
            completed_at=now_iso(),
            speakers=speakers,
            process_sec=round(took, 1),
            rtf=round(took / duration, 3) if duration else 0,
        )
        log.info(
            "job selesai job_id=%s durasi=%.0fs proses=%.1fs rtf=%.2f model=%s pembicara=%s kredit=%s",
            job_id, duration, took, took / duration if duration else 0, model, speakers, cost,
        )


def _fail_media(row: dict, code: str, **kw: object) -> None:
    row["credits_charged"] = 0
    _fail(row, code, **kw)


def handle(msg) -> None:
    try:
        body = json.loads(msg.content)
        job_id, user_id = body["job_id"], body["user_id"]
    except (ValueError, KeyError):
        log.warning("pesan rusak, dibuang: %r", msg.content)
        st.queue.delete_message(msg)
        return

    try:
        row = st.jobs.get_entity(user_id, job_id)
    except ResourceNotFoundError:
        log.info("job sudah dihapus job_id=%s", job_id)
        st.queue.delete_message(msg)
        return

    if row["status"] in jobs.FINAL:  # pesan ganda: sudah selesai sebelumnya
        st.queue.delete_message(msg)
        return

    if msg.dequeue_count > config.MAX_ATTEMPTS:
        _refund(row)
        _fail(row, "PROCESSING_FAILED")
        st.queue.delete_message(msg)
        return

    try:
        process(row)
        st.queue.delete_message(msg)
    except Exception:
        log.exception("job error job_id=%s percobaan=%s", job_id, msg.dequeue_count)
        # biarkan pesan muncul lagi sebentar lagi untuk dicoba ulang
        try:
            _update(row, status=jobs.QUEUED)
            st.queue.update_message(msg, visibility_timeout=config.RETRY_DELAY)
        except Exception:
            log.exception("gagal menjadwalkan ulang job_id=%s", job_id)


def run(once: bool) -> None:
    st.ensure()
    log.info("worker siap; mode=%s antrean=%s", "once" if once else "loop", config.QUEUE_NAME)
    idle = 0
    while not stopping:
        msgs = list(st.queue.receive_messages(max_messages=1, visibility_timeout=config.VISIBILITY_TIMEOUT))
        if msgs:
            idle = 0
            handle(msgs[0])
            if once:
                return
            continue
        if once:
            idle += 1
            if idle >= 3:  # KEDA menyalakan eksekusi karena ada pesan; bila sudah diambil worker lain, selesai
                return
        time.sleep(2)


def _stop(*_: object) -> None:
    global stopping
    stopping = True


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, _stop)
    signal.signal(signal.SIGINT, _stop)
    if os.getenv("WARMUP", "").lower() in {"1", "true"}:
        asr.whisper(MODELS["standar"].whisper)
    run(once=os.getenv("WORKER_MODE", "loop") == "once")
