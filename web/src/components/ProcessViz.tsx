import { useRef } from "react";
import { useLoopClock } from "../lib/hooks";

/*
 * Animasi selama job berjalan. Bukan bilah progres (server tidak melaporkan persen),
 * hanya tanda bahwa mesin sedang bekerja:
 * - antre:    gelombang datar dengan riak pelan, baris teks masih kosong;
 * - diproses: kepala pemindai menyapu gelombang, kata-kata muncul mengikuti sapuan.
 */

const BARS = 48;
const SWEEP = 4.2; // detik per sapuan saat diproses
const RIPPLE = 2.6; // detik per riak saat antre

const WAVE = Array.from({ length: BARS }, (_, k) => {
  const shape = Math.abs(Math.sin(k * 0.9) * Math.sin(k * 0.23 + 1));
  const pause = k % 16 > 12; // jeda antarkalimat
  return pause ? 12 + shape * 10 : 28 + shape * 72;
});

// lebar "kata" dalam rem, tiga baris
const LINES = [
  [3.2, 4.6, 2.4, 5.8, 3.4],
  [4.2, 2.6, 6.2, 3],
  [2.8, 5.2, 3.6, 4.4, 2.2],
];
const WORDS = LINES.flat().length;

export function ProcessViz({ mode }: { mode: "queued" | "processing" }) {
  const ref = useRef<HTMLDivElement>(null);
  const length = mode === "processing" ? SWEEP : RIPPLE;
  const clock = useLoopClock(length, ref);
  const p = (clock ?? length * 0.55) / length;

  const working = mode === "processing";
  const head = p * BARS;
  // kata muncul sampai 85% sapuan, lalu semuanya memudar sebelum sapuan berikutnya
  const shown = working ? Math.floor(Math.min(1, p / 0.85) * WORDS) : 0;
  const ending = working && clock !== null && p > 0.9;

  let n = 0;
  return (
    <div className={`pv pv-${mode}${ending ? " is-ending" : ""}`} aria-hidden="true" ref={ref}>
      <div className="pv-wave">
        {WAVE.map((h, k) => {
          let height = h;
          let cls: string | undefined;
          if (working) {
            if (k < head) cls = head - k < 3 && clock !== null ? "is-hot" : "is-read";
          } else {
            // riak: gelombang rekaman yang "tertidur", terangkat saat riak lewat
            const d = Math.min(Math.abs(k - head), BARS - Math.abs(k - head));
            const bump = Math.exp(-(d * d) / 18);
            height = 8 + h * 0.9 * (0.18 + 0.82 * bump);
            if (bump > 0.45) cls = "is-lift";
          }
          return <i key={k} className={cls} style={{ height: `${height}%` }} />;
        })}
        {working && <b className="pv-head" style={{ left: `${p * 100}%` }} />}
      </div>
      <div className="pv-lines">
        {LINES.map((line, r) => (
          <div key={r}>
            {line.map((w) => {
              const k = n++;
              const on = k < shown;
              return (
                <span key={k} className={on ? "is-on" : undefined} style={{ width: `${w}rem` }}>
                  {working && clock !== null && k === shown - 1 && <i className="pv-caret" />}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
