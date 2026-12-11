import { Link } from "react-router";
import { CheckIcon } from "./icons";

interface Tier {
  name: string;
  desc: string;
  price: string;
  unit: string;
  tag?: string;
  listHead: string;
  points: string[];
  cta: string;
  pick?: boolean;
}

/* Rp/menit dibandingkan paket Hemat (Rp167): Reguler 20% lebih murah, Pro 28% */
const TIERS: Tier[] = [
  {
    name: "Gratis",
    desc: "Untuk mencoba satu rekaman pendek.",
    price: "Rp0",
    unit: "15 kredit",
    listHead: "Saat daftar",
    points: ["15 kredit langsung masuk", "Rekaman sampai 15 menit", "Unduh .txt, .srt, dan .vtt"],
    cta: "Daftar gratis",
  },
  {
    name: "Hemat",
    desc: "Untuk satu atau dua rekaman kuliah.",
    price: "Rp10.000",
    unit: "60 kredit",
    listHead: "Isi paket",
    points: ["Rp167 per menit", "Cukup untuk 1 jam rekaman", "Bayar dengan QRIS atau GoPay"],
    cta: "Beli Hemat",
  },
  {
    name: "Reguler",
    desc: "Untuk rekaman rutin satu semester.",
    price: "Rp40.000",
    unit: "300 kredit",
    tag: "20% lebih murah",
    listHead: "Isi paket",
    points: ["Rp133 per menit", "Cukup untuk 5 jam rekaman", "QRIS, GoPay, atau virtual account"],
    cta: "Beli Reguler",
    pick: true,
  },
  {
    name: "Pro",
    desc: "Untuk tim, podcast, atau arsip rapat.",
    price: "Rp120.000",
    unit: "1.000 kredit",
    tag: "28% lebih murah",
    listHead: "Isi paket",
    points: ["Rp120 per menit", "Cukup untuk 16 jam lebih", "QRIS, GoPay, atau virtual account"],
    cta: "Beli Pro",
  },
];

export function Pricing() {
  return (
    <>
      <div className="plans">
        {TIERS.map((t) => (
          <article key={t.name} className={`plan${t.pick ? " is-pick" : ""}`}>
            <div className="plan-top">
              <h3>
                {t.name} {t.tag && <span className="tag">{t.tag}</span>}
              </h3>
              <p className="plan-desc">{t.desc}</p>
              <p className="plan-price">
                <span className="num">{t.price}</span>
                <small>/ {t.unit}</small>
              </p>
              <Link className={`btn btn-block ${t.pick ? "btn-primary" : "btn-soft"}`} to="/daftar">
                {t.cta}
              </Link>
            </div>
            <p className="plan-list-h">{t.listHead}</p>
            <ul className="checks">
              {t.points.map((p) => (
                <li key={p}>
                  <CheckIcon />
                  {p}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      <p className="price-foot">
        Hitungan menit memakai model Standar. Model Cepat 0,5 kredit per menit, Akurat 2 kredit, dan pisah pembicara
        menambah 0,5 kredit per menit. Harga dibandingkan dengan paket Hemat. Pembayaran lewat Midtrans; selama uji coba
        transaksi memakai simulator, tanpa uang sungguhan.
      </p>
    </>
  );
}
