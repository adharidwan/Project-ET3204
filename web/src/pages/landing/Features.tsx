import { useRef } from "react";
import { StatusBadge } from "../../components/common";
import { useLoopClock } from "../../lib/hooks";
import { Bars, ClockIcon } from "./icons";

/* detik mulai tiap kalimat dalam rekaman contoh */
const LINES = [
  [1, "Selamat pagi semuanya, terima kasih sudah hadir."],
  [5, "Hari ini kita membahas komputasi awan."],
  [11, "Bayangkan seratus orang mengunggah bersamaan."],
  [16, "Mesin baru dinyalakan saat antrean terisi."],
] as const;
const LENGTH = 21.5; // panjang rekaman contoh, detik
const TYPE = 24; // huruf per detik saat transkrip "ditulis"
const BARS = 64;
/* tinggi batang gelombang: ramai saat ada yang bicara, sepi di jeda antarkalimat */
const WAVE = Array.from({ length: BARS }, (_, k) => {
  const sec = (k / BARS) * LENGTH;
  const talking = LINES.some(([start]) => sec >= start && sec < start + 3.4);
  const shape = Math.abs(Math.sin(k * 0.9) * Math.sin(k * 0.23 + 1));
  return talking ? 30 + shape * 70 : 10 + shape * 14;
});

const stamp = (sec: number) => `00:00:${String(Math.floor(sec)).padStart(2, "0")}`;

/** gelombang audio yang diputar, dan transkrip yang muncul kalimat demi kalimat mengikuti waktunya */
function LiveLines() {
  const ref = useRef<HTMLDivElement>(null);
  const clock = useLoopClock(LENGTH, ref);
  const t = clock ?? 7; // gerak dikurangi: tampilkan keadaan diam di tengah rekaman
  const progress = t / LENGTH;
  const head = Math.floor(progress * BARS);
  const now = LINES.reduce((cur, [start], k) => (t >= start ? k : cur), -1);
  const ending = clock !== null && t > LENGTH - 0.7;

  return (
    <div className={`viz-lines${ending ? " is-ending" : ""}`} aria-hidden="true" ref={ref}>
      <div className="lw-wave">
        <span className="lw-time">{stamp(t)}</span>
        <span className="lw-bars">
          {WAVE.map((h, k) => (
            <i
              key={k}
              className={k < head ? (head - k < 4 && clock !== null ? "is-played is-hot" : "is-played") : undefined}
              style={{ height: `${h}%` }}
            />
          ))}
          <b className="lw-head" style={{ left: `${progress * 100}%` }} />
        </span>
      </div>
      <div className="lw-rows">
        {LINES.map(([start, text], k) => {
          const shown = clock === null ? text : text.slice(0, Math.max(0, Math.floor((t - start) * TYPE)));
          const writing = clock !== null && k === now && shown.length < text.length;
          return (
            <div key={start} className={k === now ? "is-now" : k > now && clock !== null ? "is-wait" : undefined}>
              <Bars n={10} className={k === now ? "bars is-live" : "bars"} />
              <time>{stamp(start)}</time>
              <span>
                {shown}
                {writing && <i className="caret" />}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Features() {
  return (
    <div className="bento">
      <article className="card card-wide">
        <h3>Setiap kalimat punya waktunya</h3>
        <p>Mesin pengenal suara menulis kalimat lengkap dengan menit dan detiknya, jadi bagian penting mudah dicari lagi.</p>
        <LiveLines />
      </article>

      <article className="card card-wide">
        <h3>Subtitle siap pasang</h3>
        <p>Unduh .srt atau .vtt, lalu pasang langsung di YouTube, VLC, atau aplikasi edit video.</p>
        <div className="viz-video" aria-hidden="true">
          <div className="screen">
            <span className="tc num">00:00:05,200</span>
            <span className="caption">Hari ini kita membahas komputasi awan.</span>
          </div>
          <div className="scrub">
            <i />
          </div>
        </div>
      </article>

      <article className="card">
        <h3>Tahu siapa yang bicara</h3>
        <p>Untuk rapat dan wawancara, tiap kalimat diberi label Pembicara 1, 2, dan seterusnya. Indonesia atau Inggris.</p>
        <div className="viz-spk" aria-hidden="true">
          {[
            [1, 78],
            [2, 54],
            [1, 66],
            [3, 42],
          ].map(([n, w], k) => (
            <div key={k}>
              <span className={`spk spk-${n}`}>Pembicara {n}</span>
              <i style={{ width: `${w}%` }} />
            </div>
          ))}
        </div>
      </article>

      <article className="card">
        <h3>Bayar per menit</h3>
        <p>Model Standar 1 kredit per menit. Cepat setengahnya, Akurat dua kali. Gagal karena sistem, kredit kembali.</p>
        <div className="viz-calc" aria-hidden="true">
          <span className="num">12:30</span>
          <i />
          <span className="num is-credit">13 kredit</span>
        </div>
      </article>

      <article className="card">
        <h3>Tutup tab, tetap jalan</h3>
        <p>Rekaman menunggu di antrean dan diproses di cloud. Hasilnya muncul di dasbor.</p>
        <div className="viz-queue" aria-hidden="true">
          <div>
            <i />
            <StatusBadge status="completed" />
          </div>
          <div>
            <i />
            <StatusBadge status="processing" />
          </div>
          <div>
            <i />
            <StatusBadge status="queued" />
          </div>
          <span className="clock">
            <ClockIcon />
          </span>
        </div>
      </article>
    </div>
  );
}
