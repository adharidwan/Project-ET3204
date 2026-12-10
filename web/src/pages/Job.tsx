import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { BackLink, StatusBadge } from "../components/common";
import { IsoSvg } from "../iso/IsoSvg";
import { waitingScene } from "../iso/scenes";
import { simulateWorker, transcriptOf, useAccount } from "../lib/api";
import { LANG, clock, creditsFor, duration, toSrt, toTxt, toVtt } from "../lib/format";
import type { Job as JobT, JobStatus, Segment } from "../lib/types";

const WAITING = waitingScene();

const TRACK = ["Diunggah", "Antre", "Diproses", "Selesai"] as const;
const ORDER: Record<JobStatus, number> = { awaiting_upload: 0, queued: 1, processing: 2, completed: 3, failed: 3 };

const FORMATS = [
  { ext: "txt", label: "Teks biasa", make: toTxt },
  { ext: "srt", label: "Subtitle", make: toSrt },
  { ext: "vtt", label: "Subtitle web", make: toVtt },
] as const;

export function Job() {
  const { id = "" } = useParams();
  const { jobs } = useAccount();
  const job = jobs.find((j) => j.id === id);

  /* pengganti polling GET /api/jobs/{id} tiap 5 detik */
  useEffect(() => simulateWorker(id), [id]);

  if (!job) {
    return (
      <>
        <BackLink />
        <div className="page-title">
          <h1>Transkripsi tidak ditemukan</h1>
        </div>
        <p>
          Mungkin sudah dihapus.{" "}
          <Link className="link" to="/dasbor">
            Kembali ke dasbor
          </Link>
        </p>
      </>
    );
  }

  const done = job.status === "completed";
  const at = ORDER[job.status];

  return (
    <>
      <title>{`${job.file}, TranscribeFlow`}</title>
      <BackLink />
      <div className="page-title">
        <div>
          <h1>{job.file}</h1>
        </div>
        <StatusBadge status={job.status} />
      </div>

      <ol className="track" aria-label="Tahap proses">
        {TRACK.map((label, k) => (
          <li
            key={label}
            className={done || k < at ? "is-done" : k === at && job.status !== "failed" ? "is-now" : undefined}
            aria-current={k === at && !done ? "step" : undefined}
          >
            {label}
          </li>
        ))}
      </ol>

      <Meta job={job} />

      {job.status === "failed" && (
        <div className="alert alert-err" role="alert">
          <span>{job.error}</span>
          {job.code === "INSUFFICIENT_CREDIT" ? (
            <Link className="btn btn-quiet" to="/kredit">
              Beli kredit
            </Link>
          ) : (
            <Link className="btn btn-quiet" to="/unggah">
              Unggah ulang
            </Link>
          )}
        </div>
      )}

      <div className={`job-layout${done ? "" : " is-solo"}`}>
        <section className="panel" aria-live="polite">
          {done ? <Transcript segments={transcriptOf(job.id)} /> : <Waiting status={job.status} />}
        </section>
        {done && <Downloads job={job} segments={transcriptOf(job.id)} />}
      </div>
    </>
  );
}

function Meta({ job }: { job: JobT }) {
  const credit =
    job.status === "failed"
      ? "tidak dipotong"
      : job.credits == null
        ? `±${creditsFor(job.duration ?? 60)} kredit`
        : `${job.credits} kredit`;
  return (
    <div className="job-meta">
      <span>
        Durasi <b className="num">{job.status === "queued" ? "—" : duration(job.duration)}</b>
      </span>
      <span>
        Bahasa <b>{LANG[job.lang]}</b>
      </span>
      <span>
        Kredit <b className="num">{credit}</b>
      </span>
      {job.took && (
        <span>
          Lama proses <b className="num">{job.took} menit</b>
        </span>
      )}
    </div>
  );
}

function Waiting({ status }: { status: JobStatus }) {
  const [title, text] =
    status === "failed"
      ? ["Transkripsi tidak selesai", "Alasannya ada di atas. Kredit tidak dipotong."]
      : status === "processing"
        ? ["Sedang ditulis", "Mesin sedang mengubah suara jadi teks. Kredit sudah dipotong sesuai durasi."]
        : ["Menunggu giliran", "Rekamanmu sudah aman di antrean. Mesin akan menyala dan mengerjakannya."];
  return (
    <div className="waiting">
      <IsoSvg scene={WAITING} />
      <h2>{title}</h2>
      <p>{text}</p>
      {status !== "failed" && <p className="hint after">Halaman ini boleh ditutup. Hasilnya akan ada di dasbor.</p>}
    </div>
  );
}

function highlight(text: string, q: string) {
  if (!q) return text;
  const re = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
  return text.split(re).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}

function Transcript({ segments }: { segments: readonly Segment[] }) {
  const [q, setQ] = useState("");
  const query = q.trim();
  return (
    <>
      <label className="search">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth={1.5} />
          <path d="m10.5 10.5 3 3" stroke="currentColor" strokeWidth={1.5} />
        </svg>
        <span className="visually-hidden">Cari di transkrip</span>
        <input type="search" placeholder="Cari kata di transkrip" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <ol className="seg-list transcript">
        {segments.map(([s, , t]) => (
          <li className="seg" key={s}>
            <time>{clock(s)}</time>
            <p>{highlight(t, query)}</p>
          </li>
        ))}
      </ol>
    </>
  );
}

function Downloads({ job, segments }: { job: JobT; segments: readonly Segment[] }) {
  const base = useMemo(() => job.file.replace(/\.[^.]+$/, ""), [job.file]);
  /* TODO(api): GET /api/jobs/{id}/download?format=... */
  const save = (ext: string, body: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], { type: "text/plain;charset=utf-8" }));
    a.download = `${base}.${ext}`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <aside className="panel panel-pad">
      <h2 className="side-h">Unduh hasil</h2>
      <div className="downloads">
        {FORMATS.map((f) => (
          <button key={f.ext} className="btn btn-quiet" type="button" onClick={() => save(f.ext, f.make(segments))}>
            {f.label} <span>.{f.ext}</span>
          </button>
        ))}
      </div>
      <p className="hint after">Berkas asli dihapus otomatis 7 hari setelah diunggah. Transkrip tetap ada.</p>
    </aside>
  );
}
