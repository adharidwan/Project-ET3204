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
