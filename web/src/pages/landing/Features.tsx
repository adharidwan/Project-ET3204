import { StatusBadge } from "../../components/common";
import { Bars, ClockIcon } from "./icons";

const LINES = [
  ["00:00:01", "Selamat pagi semuanya, terima kasih sudah hadir."],
  ["00:00:05", "Hari ini kita membahas komputasi awan."],
  ["00:00:11", "Bayangkan seratus orang mengunggah bersamaan."],
  ["00:00:16", "Mesin baru dinyalakan saat antrean terisi."],
] as const;

export function Features() {
  return (
    <div className="bento">
      <article className="card card-wide">
        <h3>Setiap kalimat punya waktunya</h3>
        <p>Mesin pengenal suara menulis kalimat lengkap dengan menit dan detiknya, jadi bagian penting mudah dicari lagi.</p>
        <div className="viz-lines" aria-hidden="true">
          {LINES.map(([t, text], k) => (
            <div key={t} className={k === 1 ? "is-now" : undefined}>
              <Bars n={10} />
              <time>{t}</time>
              <span>{text}</span>
            </div>
          ))}
          <i className="playhead" />
        </div>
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
        <h3>Indonesia dan Inggris</h3>
        <p>Pilih bahasanya sebelum mulai supaya hasilnya lebih akurat.</p>
        <svg className="viz-lang" viewBox="0 0 240 120" aria-hidden="true">
          <path d="M120 60 L48 26 M120 60 L48 94 M120 60 L192 26 M120 60 L192 94" />
          <circle className="hub" cx="120" cy="60" r="22" />
          <text x="120" y="65" className="hub-t">
            ID / EN
          </text>
          {[
            [48, 26, "kuliah"],
            [48, 94, "rapat"],
            [192, 26, "lecture"],
            [192, 94, "meeting"],
          ].map(([x, y, w]) => (
            <g key={String(w)}>
              <rect x={Number(x) - 30} y={Number(y) - 11} width="60" height="22" rx="11" />
              <text x={x} y={Number(y) + 4}>
                {w}
              </text>
            </g>
          ))}
        </svg>
      </article>

      <article className="card">
        <h3>Bayar per menit</h3>
        <p>1 kredit untuk 1 menit rekaman, dibulatkan ke atas. Gagal karena sistem, kredit kembali.</p>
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
