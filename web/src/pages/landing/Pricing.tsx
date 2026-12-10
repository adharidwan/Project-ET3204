import { Link } from "react-router";
import { IsoSvg } from "../../iso/IsoSvg";
import { creditStacks } from "../../iso/scenes";

interface Tier {
  name: string;
  price: string;
  credits?: string;
  tag?: string;
  points: string[];
  cta: string;
  pick?: boolean;
  stack: { layers: number; cols: number };
}

/* Rp/menit dibandingkan paket Hemat (Rp167): Reguler 20% lebih murah, Pro 28% */
const TIERS: Tier[] = [
  {
    name: "Gratis",
    price: "Rp0",
    points: ["15 kredit saat daftar", "Rekaman sampai 15 menit", "Unduh .txt dan .srt"],
    cta: "Daftar gratis",
    stack: { layers: 1, cols: 1 },
  },
  {
    name: "Hemat",
    price: "Rp10.000",
    credits: "60 kredit",
    points: ["Rp167 per menit", "Cukup untuk 1 jam rekaman", "Bayar dengan QRIS atau GoPay"],
    cta: "Beli Hemat",
    stack: { layers: 1, cols: 2 },
  },
  {
    name: "Reguler",
    price: "Rp40.000",
    credits: "300 kredit",
    tag: "20% lebih murah",
    points: ["Rp133 per menit", "Cukup untuk 5 jam rekaman", "QRIS, GoPay, atau virtual account"],
    cta: "Beli Reguler",
    pick: true,
    stack: { layers: 3, cols: 2 },
  },
  {
    name: "Pro",
    price: "Rp120.000",
    credits: "1.000 kredit",
    tag: "28% lebih murah",
    points: ["Rp120 per menit", "Cukup untuk 16 jam lebih", "QRIS, GoPay, atau virtual account"],
    cta: "Beli Pro",
    stack: { layers: 4, cols: 3 },
  },
];

const STACKS = creditStacks(TIERS.map((t) => t.stack));

export function Pricing() {
  return (
    <>
      <div className="prices">
        {TIERS.map((t, k) => (
          <article key={t.name} className={`price${t.pick ? " is-pick" : ""}`}>
            <div className="price-art">
              <IsoSvg scene={STACKS[k]!} preserveAspectRatio="xMinYMax meet" />
            </div>
            <h3>
              {t.name} {t.tag && <span className="tag">{t.tag}</span>}
            </h3>
            <p className="price-amount">
              {t.price} {t.credits && <small>{t.credits}</small>}
            </p>
            <ul>
              {t.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <Link className={`btn btn-block ${t.pick ? "btn-primary" : "btn-quiet"}`} to="/daftar">
              {t.cta}
            </Link>
          </article>
        ))}
      </div>
      <div className="price-foot">
        <span>Harga dibandingkan dengan paket Hemat.</span>
        <span>Pembayaran lewat Midtrans. Selama uji coba, transaksi memakai simulator, tanpa uang sungguhan.</span>
      </div>
    </>
  );
}
