import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { BackLink, StatusBadge } from "../components/common";
import { ProcessViz } from "../components/ProcessViz";
import { IsoSvg } from "../iso/IsoSvg";
import { waitingScene } from "../iso/scenes";
import { ApiError, deleteJob, downloadUrl, fetchTranscript, useConfig, useJob, type Transcript as TranscriptT } from "../lib/api";
import { LANG, clock, duration, speaker } from "../lib/format";
import type { Job as JobT, JobStatus } from "../lib/types";

const WAITING = waitingScene();

const TRACK = ["Diunggah", "Antre", "Diproses", "Selesai"] as const;
const ORDER: Record<JobStatus, number> = { awaiting_upload: 0, queued: 1, processing: 2, completed: 3, failed: 3 };

const FORMATS = [
  { ext: "txt", label: "Teks biasa" },
  { ext: "srt", label: "Subtitle" },
  { ext: "vtt", label: "Subtitle web" },
] as const;

export function Job() {
  const { id = "" } = useParams();
  const job = useJob(id);
  const [transcript, setTranscript] = useState<TranscriptT | null>(null);
  const [loadError, setLoadError] = useState("");
  const done = job?.status === "completed";

  useEffect(() => {
    if (!done) return;
    let alive = true;
    fetchTranscript(id)
      .then((t) => alive && setTranscript(t))
      .catch((e: unknown) => alive && setLoadError(e instanceof ApiError ? e.message : "Transkrip gagal dimuat."));
    return () => {
      alive = false;
    };
  }, [id, done]);

  if (job === undefined) {
    return (
      <>
        <BackLink />
        <p className="hint">Memuat transkripsi…</p>
      </>
    );
  }

  if (job === null) {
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
          {done ? (
            transcript ? (
              <Transcript data={transcript} />
            ) : (
              <p className="hint transcript">{loadError || "Memuat transkrip…"}</p>
            )
          ) : (
            <Waiting status={job.status} />
          )}
        </section>
        {(done || job.status === "failed") && <Side job={job} />}
      </div>
    </>
  );
}

function Meta({ job }: { job: JobT }) {
  const { models } = useConfig();
  const model = models.find((m) => m.id === job.model)?.name ?? job.model;
  const credit =
    job.status === "failed" && !job.credits
      ? "tidak dipotong"
      : job.credits == null
        ? job.estimate
          ? `±${job.estimate} kredit`
          : "dihitung saat diproses"
        : `${job.credits} kredit`;
  return (
    <div className="job-meta">
      <span>
        Durasi <b className="num">{duration(job.duration)}</b>
      </span>
      <span>
        Bahasa <b>{LANG[job.lang]}</b>
      </span>
      <span>
        Model <b>{model}</b>
      </span>
      <span>
        Pembicara{" "}
        <b>
          {!job.diarize
            ? "tidak dipisah"
            : job.speakers
              ? `${job.speakers} orang`
              : "dideteksi otomatis"}
        </b>
      </span>
      <span>
        Kredit <b className="num">{credit}</b>
      </span>
      {job.took ? (
        <span>
          Lama proses <b className="num">{job.took} menit</b>
        </span>
      ) : null}
    </div>
  );
}

function Waiting({ status }: { status: JobStatus }) {
  const [title, text] =
    status === "failed"
      ? ["Transkripsi tidak selesai", "Alasannya ada di atas."]
      : status === "processing"
        ? ["Sedang ditulis", "Mesin sedang mengubah suara jadi teks. Kredit sudah dipotong sesuai durasi."]
        : ["Menunggu giliran", "Rekamanmu sudah aman di antrean. Mesin sedang dinyalakan, biasanya kurang dari satu menit."];
  return (
    <div className="waiting">
      {status === "failed" ? (
        <IsoSvg scene={WAITING} />
      ) : (
        <ProcessViz mode={status === "processing" ? "processing" : "queued"} />
      )}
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

function Transcript({ data }: { data: TranscriptT }) {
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
      {data.segments.length === 0 ? (
        <p className="hint transcript">Tidak ada ucapan yang terdengar di rekaman ini.</p>
      ) : (
        <ol className="seg-list transcript">
          {data.segments.map(([s, , t, spk], k) => {
            const prev = data.segments[k - 1];
            const showSpeaker = spk != null && (!prev || prev[3] !== spk);
            return (
              <li className={`seg${spk != null && !showSpeaker ? " is-cont" : ""}`} key={`${s}-${k}`}>
                <time>{clock(s)}</time>
                <div>
                  {showSpeaker && <span className={`spk spk-${((spk - 1) % 6) + 1}`}>{speaker(spk)}</span>}
                  <p>{highlight(t, query)}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}

function Side({ job }: { job: JobT }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  return (
    <aside className="panel panel-pad">
      {job.status === "completed" && (
        <>
          <h2 className="side-h">Unduh hasil</h2>
          <div className="downloads">
            {FORMATS.map((f) => (
              <a key={f.ext} className="btn btn-quiet" href={downloadUrl(job.id, f.ext)} download>
                {f.label} <span>.{f.ext}</span>
              </a>
            ))}
          </div>
          <p className="hint after">
            {job.diarize ? "Setiap baris diberi label pembicara. " : ""}Berkas asli dihapus otomatis 7 hari setelah
            diunggah. Transkrip tetap ada.
          </p>
        </>
      )}
      <button
        className="btn btn-quiet btn-block after"
        type="button"
        disabled={busy}
        onClick={async () => {
          if (!window.confirm(`Hapus ${job.file} beserta transkripnya? Ini tidak bisa dibatalkan.`)) return;
          setBusy(true);
          try {
            await deleteJob(job.id);
            navigate("/dasbor");
          } catch (e) {
            window.alert(e instanceof ApiError ? e.message : "Gagal menghapus.");
            setBusy(false);
          }
        }}
      >
        Hapus transkripsi
      </button>
    </aside>
  );
}
