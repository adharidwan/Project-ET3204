import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { SAMPLE_SEGMENTS } from "../../lib/api";
import { clock, toSrt, toTxt } from "../../lib/format";

/* cuplikan 28 detik pertama dari transkrip contoh */
const SEGMENTS = SAMPLE_SEGMENTS.slice(0, 5);
const LENGTH = 28;
const BARS = 56;

const WORDS = SEGMENTS.map(([start, end, text]) => {
  const parts = text.split(" ");
  const per = (end - start) / parts.length;
  return parts.map((w, k) => ({ w, at: start + k * per }));
});

const BAR_HEIGHTS = Array.from({ length: BARS }, (_, k) =>
  Math.min(100, 25 + Math.abs(Math.sin(k * 1.7) * 55) + Math.abs(Math.cos(k * 0.6)) * 20),
);

const TABS = [
  { id: "teks", label: "Transkrip" },
  { id: "srt", label: ".srt" },
  { id: "txt", label: ".txt" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const mmss = (s: number) => clock(s).slice(3);

export function TranscriptDemo() {
  const [pos, setPos] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [tab, setTab] = useState<TabId>("teks");
  const list = useRef<HTMLOListElement>(null);
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({ teks: null, srt: null, txt: null });

  /* jam putar */
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(t) {
      const dt = (t - last) / 1000;
      last = t;
      setPos((p) => Math.min(LENGTH, p + dt));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  useEffect(() => {
    if (pos >= LENGTH) setPlaying(false);
  }, [pos]);

  /* gulir daftar (bukan halaman) agar segmen aktif tetap terlihat */
  const nowIndex = SEGMENTS.findIndex(([s, e]) => pos >= s && pos < e);
  useEffect(() => {
    const ol = list.current;
    const li = ol?.children[nowIndex] as HTMLElement | undefined;
    if (!ol || !li) return;
    const below = li.offsetTop + li.offsetHeight - (ol.scrollTop + ol.clientHeight);
    if (below > 0) ol.scrollTop += below + 8;
  }, [nowIndex]);

  const toggle = () => {
    if (!playing && pos >= LENGTH) setPos(0);
    setPlaying((p) => !p);
  };

  const onTabKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    const next = TABS[(i + step + TABS.length) % TABS.length]!.id;
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  const past = Math.floor((pos / LENGTH) * BARS);

  return (
    <div className="demo">
      <div className="demo-main">
        <div className="demo-bar">
          <button className="play" type="button" onClick={toggle} aria-label={playing ? "Jeda contoh" : "Putar contoh"}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d={playing ? "M4 2.5h3v11H4zM9 2.5h3v11H9z" : "M4 2.5v11l9-5.5z"} fill="currentColor" />
            </svg>
          </button>
          <div className="demo-file">
            <strong>kuliah-komputasi-awan.m4a</strong>
            <span className="num">
              {mmss(pos)} / {mmss(LENGTH)}
            </span>
          </div>
          <div className="wave" aria-hidden="true">
            {BAR_HEIGHTS.map((h, k) => (
              <i key={k} className={k < past ? "is-past" : undefined} style={{ height: `${h}%` }} />
            ))}
          </div>
        </div>

        <div className="tabs" role="tablist" aria-label="Format hasil">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el;
              }}
              role="tab"
              id={`t-${t.id}`}
              aria-controls={`tab-${t.id}`}
              aria-selected={tab === t.id}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => onTabKey(e, i)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div role="tabpanel" id="tab-teks" aria-labelledby="t-teks" hidden={tab !== "teks"}>
          <ol className="seg-list" ref={list}>
            {SEGMENTS.map(([start, end], k) => (
              <li
                key={start}
                className={`seg${pos >= end ? " is-done" : pos >= start ? " is-now" : ""}`}
              >
                <time>{clock(start)}</time>
                <p>
                  {WORDS[k]!.map(({ w, at }, i) => (
                    <span key={i}>
                      <span className={`w${pos >= at ? " is-on" : ""}`}>{w}</span>{" "}
                    </span>
                  ))}
                </p>
              </li>
            ))}
          </ol>
        </div>
        <div role="tabpanel" id="tab-srt" aria-labelledby="t-srt" hidden={tab !== "srt"}>
          <pre className="code-out">{toSrt(SEGMENTS)}</pre>
        </div>
        <div role="tabpanel" id="tab-txt" aria-labelledby="t-txt" hidden={tab !== "txt"}>
          <pre className="code-out">{toTxt(SEGMENTS)}</pre>
        </div>
      </div>

      <aside className="demo-side" aria-label="Detail contoh">
        <dl>
          <div>
            <dt>Durasi rekaman</dt>
            <dd className="num">12:30</dd>
          </div>
          <div>
            <dt>Bahasa</dt>
            <dd>Indonesia</dd>
          </div>
          <div>
            <dt>Kredit terpakai</dt>
            <dd className="num">13 kredit</dd>
          </div>
          <div>
            <dt>Lama proses</dt>
            <dd>sekitar 8 menit</dd>
          </div>
        </dl>
        <p className="hint">Cuplikan 28 detik pertama dari rekaman contoh.</p>
      </aside>
    </div>
  );
}
