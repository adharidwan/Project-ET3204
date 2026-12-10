import { useState } from "react";
import { Link } from "react-router";
import { Brand } from "../../components/common";
import { HeroScene } from "../../iso/HeroScene";
import type { StationKey } from "../../iso/scenes";
import { useScrolled } from "../../lib/hooks";
import { AppMock } from "./AppMock";
import { Features } from "./Features";
import { HeroOrb } from "./HeroOrb";
import { Bars, MicIcon, TagIcon } from "./icons";
import { Pricing } from "./Pricing";
import { ReadAlong } from "./ReadAlong";
import { ScaleSim } from "./ScaleSim";

const USES = ["Kuliah", "Rapat tim", "Webinar", "Podcast", "Wawancara", "Video YouTube"];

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
    <div className="lp">
      <a className="skip" href="#isi">
        Langsung ke isi
      </a>
      <header className={`lp-head${scrolled ? " is-scrolled" : ""}`}>
        <div className="lp-head-bar">
          <Brand compact />
          <nav className="lp-nav" aria-label="Utama">
            <a href="#contoh">Contoh hasil</a>
            <a href="#cara-kerja">Cara kerja</a>
            <a href="#harga">Harga</a>
            <a href="#faq">Tanya jawab</a>
          </nav>
          <div className="lp-head-actions">
            <Link className="lp-signin" to="/masuk">
              Masuk
            </Link>
            <Link className="btn btn-primary" to="/daftar">
              Coba gratis
            </Link>
          </div>
        </div>
      </header>

      <main id="isi">
        <section className="lp-hero wrap" aria-labelledby="judul">
          <div className="lp-hero-copy">
            <p className="chip">
              <MicIcon /> Transkrip dan subtitle otomatis
            </p>
            <h1 id="judul">Rekaman masuk, teks keluar.</h1>
            <p className="lede">
              Unggah rekaman kuliah, rapat, atau webinar. Beberapa menit kemudian, transkrip dan subtitle-nya siap
              diunduh.
            </p>
            <div className="lp-cta">
              <Link className="btn btn-primary btn-lg" to="/daftar">
                Coba gratis
              </Link>
              <a className="btn btn-soft btn-lg" href="#contoh">
                Lihat contoh hasil
              </a>
            </div>
            <p className="lp-note">Daftar dapat 15 kredit, cukup untuk rekaman 15 menit.</p>
          </div>
          <HeroOrb />
        </section>

        <section className="wrap lp-demo" id="contoh" aria-label="Contoh hasil">
          <AppMock />
          <ul className="uses" aria-label="Biasa dipakai untuk">
            {USES.map((u) => (
              <li key={u}>{u}</li>
            ))}
          </ul>
        </section>

        <section className="lp-section wrap" id="cara-kerja" aria-labelledby="judul-cara">
          <div className="split-head">
            <h2 id="judul-cara">Unggah sekali, sisanya jalan sendiri.</h2>
            <div>
              <p>
                Rekaman disimpan, menunggu di antrean, lalu dikerjakan mesin yang menyala hanya saat ada pekerjaan.
                Arahkan kursor ke tiap langkah untuk melihat bagiannya.
              </p>
            </div>
          </div>
          <div className="stage">
            <HeroScene lit={lit} />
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
          </div>
        </section>

        <section className="lp-section wrap" aria-labelledby="judul-fitur">
          <div className="split-head">
            <h2 id="judul-fitur">Dibuat untuk rekaman yang panjang.</h2>
            <p>Bukan sekadar teks: ada waktu di setiap kalimat, subtitle siap pakai, dan biaya yang jelas sebelum mulai.</p>
          </div>
          <Features />
        </section>

        <section className="lp-section wrap" aria-label="Contoh pemakaian">
          <ReadAlong />
        </section>

        <section className="lp-section wrap" aria-labelledby="judul-skala">
          <ScaleSim />
        </section>

        <section className="lp-section wrap" id="harga" aria-labelledby="judul-harga">
          <div className="center-head">
            <p className="chip">
              <TagIcon /> Harga
            </p>
            <h2 id="judul-harga">Mulai gratis, bayar per menit.</h2>
            <p>
              1 kredit untuk 1 menit rekaman, dibulatkan ke atas. Kredit tidak hangus dan bisa dipakai kapan saja.
            </p>
          </div>
          <Pricing />
        </section>

        <section className="lp-section wrap faq-wrap" id="faq" aria-labelledby="judul-faq">
          <div>
            <h2 id="judul-faq">Yang sering ditanyakan</h2>
            <p>Masih ada yang belum jelas? Coba saja dengan 15 kredit gratis.</p>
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

        <section className="lp-section wrap" aria-labelledby="judul-tutup">
          <div className="closer">
            <div>
              <h2 id="judul-tutup">Biar mesin yang mencatat.</h2>
              <p>Rekaman pertamamu gratis, sampai 15 menit. Daftar pakai email, lalu langsung unggah.</p>
              <Link className="btn btn-primary btn-lg" to="/daftar">
                Coba gratis
              </Link>
            </div>
            <div className="closer-art" aria-hidden="true">
              <div className="paper">
                <b>rapat-mingguan.txt</b>
                <p>
                  [00:02:14] Untuk minggu depan, <mark>laporan biaya</mark> dikirim paling lambat hari Kamis. Tim infra
                  menyiapkan <u>uji beban</u> dengan seratus rekaman sekaligus.
                </p>
              </div>
              <span className="wave-pill">
                <span className="dot" />
                <Bars n={16} className="bars is-live" />
              </span>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-foot wrap">
        <div className="foot-card">
          <div className="foot-brand">
            <Brand />
            <p>Unggah rekaman, tutup tab, kembali saat teksnya sudah jadi. Transkrip dan subtitle dalam bahasa Indonesia dan Inggris.</p>
          </div>
          <nav className="foot-cols" aria-label="Kaki halaman">
            <div>
              <h3>Produk</h3>
              <a href="#contoh">Contoh hasil</a>
              <a href="#cara-kerja">Cara kerja</a>
              <a href="#harga">Harga</a>
              <a href="#faq">Tanya jawab</a>
            </div>
            <div>
              <h3>Akun</h3>
              <Link to="/daftar">Daftar</Link>
              <Link to="/masuk">Masuk</Link>
              <Link to="/dasbor">Dasbor</Link>
              <Link to="/kredit">Beli kredit</Link>
            </div>
          </nav>
        </div>
        <div className="foot-line">
          <span>Tugas besar ET3204 Layanan Tersambung dan Komputasi Awan, ITB.</span>
          <span>Dirancang untuk Azure Container Apps</span>
        </div>
      </footer>
    </div>
  );
}
