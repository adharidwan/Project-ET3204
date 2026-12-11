import { useRef } from "react";
import { useLoopClock } from "../../lib/hooks";
import { Bars } from "./icons";

/* kalimat yang "didengar" lalu diketik; ganti-ganti supaya terasa seperti rekaman yang berjalan */
const PHRASES = ["Selamat pagi semuanya", "Mari kita mulai", "Good morning, everyone"];
const TYPE = 14; // huruf per detik saat mengetik
const ERASE = 32; // huruf per detik saat menghapus
const HOLD = 1.8; // detik kalimat utuh ditampilkan
const GAP = 0.4; // detik kosong sebelum kalimat berikutnya

const STEPS = PHRASES.map((text) => ({ text, type: text.length / TYPE, erase: text.length / ERASE }));
const LOOP = STEPS.reduce((sum, s) => sum + s.type + HOLD + s.erase + GAP, 0);

/** teks yang tampil pada detik ke-t dalam satu putaran */
function typed(t: number): string {
  for (const s of STEPS) {
    if (t < s.type) return s.text.slice(0, Math.floor(t * TYPE));
    t -= s.type;
    if (t < HOLD) return s.text;
    t -= HOLD;
    if (t < s.erase) return s.text.slice(0, s.text.length - Math.floor(t * ERASE));
    t -= s.erase;
    if (t < GAP) return "";
    t -= GAP;
  }
  return "";
}

/* format masuk di kiri lingkaran, hasil keluar di kanan: alurnya terbaca tanpa kata */
const CHIPS: { label: string; angle: number; out?: boolean }[] = [
  { label: "mp3", angle: 165 },
  { label: "mp4", angle: 195 },
  { label: "wav", angle: 222 },
  { label: "m4a", angle: 248 },
  { label: ".srt", angle: -15, out: true },
  { label: ".txt", angle: -45, out: true },
  { label: ".vtt", angle: -72, out: true },
];

const R = 46; // jari-jari orbit dalam persen

export function HeroOrb() {
  const ref = useRef<HTMLDivElement>(null);
  const t = useLoopClock(LOOP, ref);
  const text = t === null ? "Selamat pagi" : typed(t);
  return (
    <div className="orb" aria-hidden="true" ref={ref}>
      <div className="orb-orbit" />
      <svg className="orb-text" viewBox="0 0 400 400">
        <path id="orb-arc" d="M 40 200 A 160 160 0 0 0 360 200" fill="none" />
        <text>
          <textPath href="#orb-arc" startOffset="50%" textAnchor="middle">
            rekaman kuliah, rapat, dan webinar jadi teks yang rapi
          </textPath>
        </text>
      </svg>

      {CHIPS.map((c) => {
        const a = (c.angle * Math.PI) / 180;
        return (
          <span
            key={c.label}
            className={`orb-chip${c.out ? " is-out" : ""}`}
            style={{ left: `${50 + R * Math.cos(a)}%`, top: `${50 + R * Math.sin(a)}%` }}
          >
            {c.label}
          </span>
        );
      })}

      <div className="orb-core">
        <div className="orb-glow" />
        <div className="orb-pill">
          <Bars n={12} className="bars is-live" />
          <span className="orb-typed">{text}</span>
          <i className="caret" />
        </div>
      </div>
    </div>
  );
}
