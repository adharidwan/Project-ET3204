import { useState, type DragEvent, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { BackLink, CloseIcon } from "../components/common";
import { IsoSvg } from "../iso/IsoSvg";
import { dropScene } from "../iso/scenes";
import { ApiError, EXTENSIONS, MAX_MB, MAX_SECONDS, createJob, useAccount, useConfig } from "../lib/api";
import { creditsFor, duration, num, rate } from "../lib/format";
import type { Lang } from "../lib/types";

const DROP = dropScene();

interface Picked {
  file: File;
  ext: string;
  sizeMb: number;
  seconds: number | null;
}

/** durasi dibaca di browser dari metadata; null bila tidak bisa (mis. sebagian .mkv) */
function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const media = document.createElement(file.type.startsWith("video") ? "video" : "audio");
    const url = URL.createObjectURL(file);
    let settled = false;
    const done = (v: number | null) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve(v);
    };
    media.preload = "metadata";
    media.onloadedmetadata = () => done(Number.isFinite(media.duration) ? media.duration : null);
    media.onerror = () => done(null);
    setTimeout(() => done(null), 5000);
    media.src = url;
  });
}

export function Unggah() {
  const navigate = useNavigate();
  const { balance } = useAccount();
  const config = useConfig();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [fileError, setFileError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [lang, setLang] = useState<Lang>("id");
  const [modelId, setModelId] = useState(config.defaultModel);
  const [diarize, setDiarize] = useState(false);
  const [speakers, setSpeakers] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);

  async function choose(file: File) {
    setFileError("");
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!(EXTENSIONS as readonly string[]).includes(ext)) {
      return setFileError(`Format .${ext} tidak didukung. Gunakan ${EXTENSIONS.join(", ")}.`);
    }
    const sizeMb = file.size / 1024 / 1024;
    if (sizeMb > MAX_MB) {
      return setFileError(
        `Ukuran maksimal ${MAX_MB} MB, berkas ini ${Math.round(sizeMb)} MB. Kompres atau potong dulu rekamannya.`,
      );
    }
    const seconds = await readDuration(file);
    if (seconds && seconds > MAX_SECONDS) {
      return setFileError(
        `Durasi maksimal 60 menit, rekaman ini ${duration(seconds)}. Potong rekaman jadi beberapa bagian.`,
      );
    }
    setPicked({ file, ext, sizeMb, seconds });
  }

  const model = config.models.find((m) => m.id === modelId) ?? config.models[0]!;
  const tenths = model.tenths + (diarize ? config.diarizeTenths : 0);
  const cost = picked?.seconds ? creditsFor(picked.seconds, tenths) : null;
  const short = cost !== null && balance < cost;
  const canStart = !!picked && !short && balance >= 1 && progress === null;

  async function start(e: FormEvent) {
    e.preventDefault();
    if (!picked || !canStart) return;
    setSubmitError("");
    setProgress(0);
    try {
      const job = await createJob(
        { file: picked.file, duration: picked.seconds, lang, model: model.id, diarize, speakers },
        setProgress,
      );
      navigate(`/job/${job.id}`);
    } catch (err) {
      setProgress(null);
      setSubmitError(err instanceof ApiError ? err.message : "Gagal memulai transkripsi. Coba lagi.");
    }
  }

  const onDrag = (e: DragEvent, on: boolean) => {
    e.preventDefault();
    setOver(on);
  };

  return (
    <>
      <BackLink />
      <div className="page-title">
        <div>
          <h1>Transkripsi baru</h1>
          <p>Biaya dihitung dari durasi dan pilihan model, dibulatkan ke atas per rekaman.</p>
        </div>
      </div>

      <div className="upload-grid">
        <div>
          <label
            className={`drop${over ? " is-over" : ""}`}
            onDragEnter={(e) => onDrag(e, true)}
            onDragOver={(e) => onDrag(e, true)}
            onDragLeave={(e) => onDrag(e, false)}
            onDrop={(e) => {
              onDrag(e, false);
              const f = e.dataTransfer.files[0];
              if (f) void choose(f);
            }}
          >
            <IsoSvg scene={DROP} className="drop-box" />
            <strong>Seret berkas ke sini</strong>
            <span>atau klik untuk memilih dari perangkat</span>
            <span className="hint">{EXTENSIONS.join(", ")}. Maksimal 500 MB dan 60 menit.</span>
            <input
              type="file"
              accept={`${EXTENSIONS.map((x) => `.${x}`).join(",")},audio/*,video/*`}
              aria-label="Pilih berkas rekaman"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void choose(f);
                e.target.value = "";
              }}
            />
          </label>

          {picked && (
            <div className="panel picked">
              <span className="file-ico">{picked.ext.toUpperCase()}</span>
              <div className="picked-text">
                <strong>{picked.file.name}</strong>
                <span className="num">
                  {picked.sizeMb.toFixed(1)} MB,{" "}
                  {picked.seconds ? duration(picked.seconds) : "durasi dibaca setelah diunggah"}
                </span>
              </div>
              <button
                className="icon-btn"
                type="button"
                aria-label="Hapus pilihan berkas"
                onClick={() => setPicked(null)}
                disabled={progress !== null}
              >
                <CloseIcon />
              </button>
            </div>
          )}

          {fileError && (
            <div className="alert alert-err after" role="alert">
              {fileError}
            </div>
          )}
        </div>

        <form className="panel panel-pad" onSubmit={start}>
          <fieldset className="seg-choice">
            <legend>Bahasa rekaman</legend>
            {(["id", "en"] as const).map((l) => (
              <label key={l}>
                <input type="radio" name="lang" value={l} checked={lang === l} onChange={() => setLang(l)} />
                {l === "id" ? "Indonesia" : "Inggris"}
              </label>
            ))}
          </fieldset>

          <fieldset className="model-choice">
            <legend>Model</legend>
            {config.models.map((m) => (
              <label key={m.id}>
                <input
                  type="radio"
                  name="model"
                  value={m.id}
                  checked={modelId === m.id}
                  onChange={() => setModelId(m.id)}
                />
                <span className="mc-name">{m.name}</span>
                <span className="mc-rate num">{rate(m.tenths)} kredit/menit</span>
                <span className="mc-blurb">{m.blurb}</span>
              </label>
            ))}
          </fieldset>

          <div className="diarize">
            <label className="switch">
              <input type="checkbox" checked={diarize} onChange={(e) => setDiarize(e.target.checked)} />
              <span>
                <b>Pisahkan pembicara</b>
                <small>
                  Untuk rapat, wawancara, atau obrolan. Tiap kalimat diberi label Pembicara 1, 2, dan seterusnya.
                  Tambah {rate(config.diarizeTenths)} kredit/menit.
                </small>
              </span>
            </label>
            {diarize && (
              <label className="speakers">
                Jumlah pembicara
                <select
                  value={speakers ?? ""}
                  onChange={(e) => setSpeakers(e.target.value ? Number(e.target.value) : null)}
                >
                  <option value="">Deteksi otomatis</option>
                  {Array.from({ length: config.speakers.max - config.speakers.min + 1 }, (_, k) => k + config.speakers.min).map(
                    (n) => (
                      <option key={n} value={n}>
                        {n} orang
                      </option>
                    ),
                  )}
                </select>
              </label>
            )}
          </div>

          <dl className="cost">
            <div>
              <dt>Tarif</dt>
              <dd>{rate(tenths)} kredit/menit</dd>
            </div>
            <div>
              <dt>Durasi</dt>
              <dd>{!picked ? "—" : picked.seconds ? duration(picked.seconds) : "belum terbaca"}</dd>
            </div>
            <div>
              <dt>Perkiraan biaya</dt>
              <dd>{!picked ? "—" : cost ? `${cost} kredit` : "dihitung setelah diperiksa"}</dd>
            </div>
            <div>
              <dt>Saldo sekarang</dt>
              <dd>{num(balance)} kredit</dd>
            </div>
            <div className="total">
              <dt>Sisa setelahnya</dt>
              <dd>{cost === null ? "—" : short ? "tidak cukup" : `${num(balance - cost)} kredit`}</dd>
            </div>
          </dl>

          {submitError && (
            <div className="alert alert-err" role="alert">
              {submitError}
            </div>
          )}

          {short && cost !== null && (
            <div className="alert alert-wait" role="status">
              <span>
                Butuh {cost} kredit, saldo {balance}. Tambah {cost - balance} kredit lagi.
              </span>
              <Link className="btn btn-quiet" to="/kredit">
                Beli kredit
              </Link>
            </div>
          )}

          <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={!canStart}>
            {progress === null ? "Mulai transkripsi" : "Mengunggah…"}
          </button>
          <p className="hint after">
            Kredit dipotong saat rekaman mulai diproses, sesuai durasi asli yang diukur server.
          </p>

          {progress !== null && (
            <div>
              <div className="progress">
                <i style={{ width: `${progress}%` }} />
              </div>
              <div className="progress-label">
                <span>Mengunggah</span>
                <span className="num">{Math.floor(progress)}%</span>
              </div>
            </div>
          )}
        </form>
      </div>
    </>
  );
}
