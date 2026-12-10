import { useState } from "react";
import { Link } from "react-router";
import { Brand } from "../../components/common";
import { HeroScene } from "../../iso/HeroScene";
import type { StationKey } from "../../iso/scenes";
import { useScrolled } from "../../lib/hooks";
import { TranscriptDemo } from "./TranscriptDemo";
import { ScaleSim } from "./ScaleSim";
import { Pricing } from "./Pricing";

const STEPS: { key: StationKey; title: string; text: string }[] = [
  { key: "unggah", title: "Unggah", text: "Seret berkas audio atau video, sampai 500 MB dan 60 menit." },
  { key: "antre", title: "Antre", text: "Rekamanmu masuk antrean. Halaman boleh ditutup, proses tetap jalan." },
  { key: "proses", title: "Diproses", text: "Mesin pengenal suara menulis setiap kalimat lengkap dengan waktunya." },
  { key: "unduh", title: "Unduh", text: "Ambil sebagai .txt untuk catatan atau .srt untuk subtitle video." },
];

const FAQ: [string, string][] = [
  [
    "Berkas apa saja yang bisa diunggah?",
    "Audio mp3, wav, m4a, aac, ogg, dan flac, juga video mp4, mov, mkv, dan webm. Ukuran maksimal 500 MB dan durasi maksimal 60 menit per berkas.",
  ],
  [
    "Berapa lama prosesnya?",
    "Biasanya lebih cepat dari durasi rekamannya: rekaman 15 menit selesai sekitar 10 menit. Saat sedang ramai, rekamanmu mungkin menunggu giliran sebentar. Halaman boleh ditutup, hasilnya muncul di dasbor.",
  ],
  ["Bahasa apa yang didukung?", "Indonesia dan Inggris. Pilih bahasanya sebelum mulai supaya hasilnya lebih akurat."],
  [
    "Apa yang terjadi pada berkasku?",
    "Berkas asli dihapus otomatis 7 hari setelah diunggah. Transkrip tetap tersimpan sampai kamu menghapusnya sendiri.",
  ],
  [
    "Kalau gagal, kreditku hilang?",
    "Tidak. Berkas yang rusak atau tanpa suara tidak memotong kredit. Kalau gagal karena kesalahan sistem, kredit dikembalikan otomatis.",
  ],
];

export function Landing() {
  const scrolled = useScrolled();
  const [lit, setLit] = useState<StationKey | null>(null);

  return (
    <>
      <a className="skip" href="#isi">
        Langsung ke isi
      </a>
      <header className={`site-head${scrolled ? " is-scrolled" : ""}`}>
        <div className="wrap">
          <Brand compact />
          <nav className="site-nav is-landing" aria-label="Utama">
            <a href="#cara-kerja">Cara kerja</a>
            <a href="#contoh">Contoh hasil</a>
            <a href="#harga">Harga</a>
            <a href="#faq">Tanya jawab</a>
          </nav>
          <div className="head-actions">
            <Link className="btn btn-quiet" to="/masuk">
              Masuk
            </Link>
            <Link className="btn btn-primary" to="/daftar">
              Coba gratis
            </Link>
          </div>
        </div>
      </header>

      <main id="isi">
        <section className="hero wrap" aria-labelledby="judul">
          <div className="hero-copy">
            <h1 id="judul">Rekaman masuk, teks keluar.</h1>
            <div className="hero-side">
              <p>
                Unggah rekaman kuliah, rapat, atau webinar. Beberapa menit kemudian, transkrip dan subtitle-nya siap
                diunduh.
              </p>
              <div className="hero-cta">
                <Link className="btn btn-primary btn-lg" to="/daftar">
                  Coba gratis
                </Link>
                <a className="btn btn-quiet btn-lg" href="#contoh">
                  Lihat contoh hasil
                </a>
              </div>
              <p className="hero-note">Daftar dapat 15 kredit, cukup untuk rekaman 15 menit.</p>
            </div>
          </div>

          <div id="cara-kerja">
            <HeroScene lit={lit} />
          </div>

          <ol className="steps" aria-label="Cara kerja">
            {STEPS.map((s, i) => (
              <li key={s.key}>
                <button
                  type="button"
                  onPointerEnter={() => setLit(s.key)}
                  onPointerLeave={() => setLit(null)}
                  onFocus={() => setLit(s.key)}
                  onBlur={() => setLit(null)}
                >
                  <span className="step-n">{i + 1}</span>
                  <span className="step-title">{s.title}</span>
                  <span className="step-text">{s.text}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>

        <section className="section wrap" id="contoh" aria-labelledby="judul-contoh">
          <div className="section-head">
            <h2 id="judul-contoh">Hasilnya rapi, lengkap dengan waktu.</h2>
            <p>
              Tekan putar untuk melihat tiap kata tercatat. Berkas .srt yang sama bisa langsung dipasang di YouTube atau
              VLC.
            </p>
          </div>
          <TranscriptDemo />
        </section>

        <section className="section wrap" aria-labelledby="judul-skala">
          <ScaleSim />
        </section>

        <section className="section wrap" id="harga" aria-labelledby="judul-harga">
          <div className="section-head">
            <h2 id="judul-harga">Bayar sesuai menit yang dipakai.</h2>
            <p>
              1 kredit untuk 1 menit rekaman, dibulatkan ke atas. Berkas yang tidak bisa dibaca tidak memotong kredit,
              dan kalau gagal karena sistem, kredit dikembalikan.
            </p>
          </div>
          <Pricing />
        </section>

        <section className="section wrap" id="faq" aria-labelledby="judul-faq">
          <div className="section-head">
            <h2 id="judul-faq">Yang sering ditanyakan</h2>
          </div>
          <div className="faq">
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="wrap" aria-labelledby="judul-tutup">
          <div className="closing">
            <div>
              <h2 id="judul-tutup">Rekaman pertamamu gratis, sampai 15 menit.</h2>
              <p>Daftar pakai email, lalu langsung unggah.</p>
            </div>
            <Link className="btn btn-primary btn-lg" to="/daftar">
              Coba gratis
            </Link>
          </div>
        </section>
      </main>

      <footer className="site-foot">
        <div className="wrap">
          <span>TranscribeFlow, tugas besar ET3204 Layanan Tersambung dan Komputasi Awan, ITB.</span>
          <nav aria-label="Kaki halaman">
            <a href="#harga">Harga</a>
            <a href="#faq">Tanya jawab</a>
            <Link to="/masuk">Masuk</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
