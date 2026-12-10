/* ikon garis kecil untuk landing; semua 16×16, warna ikut teks */

export function MicIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="ico">
      <rect x="5.5" y="1.5" width="5" height="8" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M3 7.5a5 5 0 0 0 10 0M8 12.5v2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="ico ico-check">
      <circle cx="8" cy="8" r="7" fill="currentColor" />
      <path d="m5 8.2 2 2 4-4.2" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function TagIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="ico">
      <path
        d="M2 2.5h5.5l6.5 6.5-5 5-6.5-6.5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="5.25" cy="5.75" r="1" fill="currentColor" />
    </svg>
  );
}

export function ClockIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="ico">
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** gelombang suara statis; tinggi batang deterministik supaya tidak berubah tiap render */
export function Bars({ n = 14, className = "bars" }: { n?: number; className?: string }) {
  return (
    <span className={className} aria-hidden="true">
      {Array.from({ length: n }, (_, k) => (
        <i key={k} style={{ height: `${30 + Math.abs(Math.sin(k * 1.9)) * 70}%`, animationDelay: `${k * -0.11}s` }} />
      ))}
    </span>
  );
}
