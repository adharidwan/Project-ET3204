import { Bars } from "./icons";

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
  return (
    <div className="orb" aria-hidden="true">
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
          <span>Selamat pagi</span>
          <i className="caret" />
        </div>
      </div>
    </div>
  );
}
