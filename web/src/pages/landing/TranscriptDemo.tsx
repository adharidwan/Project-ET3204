import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { usePrefersReducedMotion } from "../../lib/hooks";
import { clock, toSrt, toTxt } from "../../lib/format";
import { DEMO_AUDIO, DEMO_LENGTH, DEMO_PEAKS, DEMO_SEGMENTS } from "./demoAudio";

const PLAIN = DEMO_SEGMENTS.map(([s, e, t]) => [s, e, t] as const);

/*
 * Putar otomatis saat demo terlihat; volume naik saat demo masuk layar dan turun saat digulir
 * keluar, lalu jeda. Browser menolak suara sebelum pengguna berinteraksi, jadi audio mulai
 * tanpa suara dan suara menyala pada klik/ketukan/tombol pertama di halaman.
 */
const FADE_IN_FROM = 0.2; // rasio terlihat saat volume mulai naik
const FADE_FULL_AT = 0.65; // rasio terlihat saat volume penuh
const EASE = 0.35; // detik, kelembaman perubahan volume

const TABS = [
  { id: "teks", label: "Transkrip" },
  { id: "srt", label: ".srt" },
  { id: "txt", label: ".txt" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const mmss = (s: number) => clock(s).slice(3);

function visibleVolume(ratio: number) {
  const x = Math.min(1, Math.max(0, (ratio - FADE_IN_FROM) / (FADE_FULL_AT - FADE_IN_FROM)));
  return x * x * (3 - 2 * x);
}

export function TranscriptDemo() {
  const reduced = usePrefersReducedMotion();
  const [pos, setPos] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [silent, setSilent] = useState(false); // diputar otomatis tanpa suara, menunggu interaksi
  const [tab, setTab] = useState<TabId>("teks");
  const root = useRef<HTMLDivElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({ teks: null, srt: null, txt: null });

  const target = useRef(0); // volume yang dituju menurut posisi gulir
  const volume = useRef(0);
  const userPaused = useRef(false);
  const leftView = useRef(true);

  const start = async () => {
    const a = audio.current;
    if (!a || !a.paused) return;
    if (a.ended || a.currentTime >= DEMO_LENGTH - 0.1) a.currentTime = 0;
    volume.current = 0;
    a.volume = 0;
    try {
      await a.play();
    } catch {
      // belum ada interaksi: putar tanpa suara dulu
      a.muted = true;
      setSilent(true);
      await a.play().catch(() => {});
    }
  };

  /* putar/jeda menurut seberapa banyak demo terlihat */
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        target.current = visibleVolume(entry.intersectionRatio);
        if (target.current === 0) leftView.current = true;
        else if (!reduced && !userPaused.current && document.visibilityState === "visible") {
          const a = audio.current;
          if (a?.paused && (!a.ended || leftView.current)) {
            leftView.current = false;
            void start();
          }
        }
      },
      { threshold: Array.from({ length: 21 }, (_, k) => k / 20) },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduced]);

  /* interaksi pertama di halaman menyalakan suara */
  useEffect(() => {
    if (!silent) return;
    const unmute = () => {
      const a = audio.current;
      if (!a) return;
      volume.current = 0;
      a.volume = 0;
      a.muted = false;
      setSilent(false);
    };
    const opts = { once: true, capture: true } as const;
    window.addEventListener("pointerdown", unmute, opts);
    window.addEventListener("keydown", unmute, opts);
    return () => {
      window.removeEventListener("pointerdown", unmute, opts);
      window.removeEventListener("keydown", unmute, opts);
    };
  }, [silent]);

  /* tab lain dibuka: jeda, lanjut saat kembali */
  useEffect(() => {
    const onVis = () => {
      const a = audio.current;
      if (!a) return;
      if (document.visibilityState === "hidden") a.pause();
      else if (target.current > 0 && !userPaused.current && !reduced && !a.ended) void start();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [reduced]);

  /* jam putar + volume mengikuti gulir */
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const a = audio.current;
      if (!a) return;
      const dt = (now - last) / 1000;
      last = now;
      volume.current += (target.current - volume.current) * Math.min(1, dt / EASE);
      a.volume = Math.min(1, Math.max(0, volume.current));
      if (target.current === 0 && volume.current < 0.02) a.pause();
      setPos(a.currentTime);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  /* gulir daftar (bukan halaman) agar segmen aktif tetap terlihat */
  const nowIndex = DEMO_SEGMENTS.findIndex(([s, e]) => pos >= s && pos < e);
  useEffect(() => {
    const ol = list.current;
    const li = ol?.children[nowIndex] as HTMLElement | undefined;
    if (!ol || !li) return;
    const below = li.offsetTop + li.offsetHeight - (ol.scrollTop + ol.clientHeight);
    const above = ol.scrollTop - li.offsetTop;
    if (below > 0) ol.scrollTo({ top: ol.scrollTop + below + 8, behavior: "smooth" });
    else if (above > 0) ol.scrollTo({ top: li.offsetTop - 8, behavior: "smooth" });
  }, [nowIndex]);

  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (!a.paused) {
      userPaused.current = true;
      a.pause();
      return;
    }
    userPaused.current = false;
    a.muted = false;
    setSilent(false);
    target.current = Math.max(target.current, 1);
    void start();
  };

  const seek = (e: MouseEvent<HTMLDivElement>) => {
    const a = audio.current;
    if (!a) return;
    const box = e.currentTarget.getBoundingClientRect();
    a.currentTime = Math.min(DEMO_LENGTH, Math.max(0, ((e.clientX - box.left) / box.width) * DEMO_LENGTH));
    setPos(a.currentTime);
  };

  const onTabKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    const next = TABS[(i + step + TABS.length) % TABS.length]!.id;
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  const past = (pos / DEMO_LENGTH) * DEMO_PEAKS.length;

  return (
    <div className="demo" ref={root}>
      <audio
        ref={audio}
        src={DEMO_AUDIO.src}
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setPos(DEMO_LENGTH);
        }}
        onSeeked={(e) => setPos(e.currentTarget.currentTime)}
      />
      <div className="demo-main">
        <div className="demo-bar">
          <button className="play" type="button" onClick={toggle} aria-label={playing ? "Jeda contoh" : "Putar contoh"}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d={playing ? "M4 2.5h3v11H4zM9 2.5h3v11H9z" : "M4 2.5v11l9-5.5z"} fill="currentColor" />
            </svg>
          </button>
          <div className="demo-file">
            <strong>{DEMO_AUDIO.file}</strong>
            <span className="num">
              {mmss(pos)} / {mmss(DEMO_LENGTH)}
            </span>
          </div>
          <div className="wave is-seek" onClick={seek} aria-hidden="true">
            {DEMO_PEAKS.map((h, k) => (
              <i key={k} className={k < past ? "is-past" : undefined} style={{ height: `${h}%` }} />
            ))}
          </div>
        </div>

        {silent && playing && (
          <button
            className="sound-chip"
            type="button"
            onClick={() => {
              if (audio.current) audio.current.muted = false;
              setSilent(false);
            }}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M2 6h3l4-3v10L5 10H2z" fill="currentColor" />
              <path d="m11 6 4 4m0-4-4 4" stroke="currentColor" strokeWidth={1.5} />
            </svg>
            Suara mati. Ketuk di mana saja untuk menyalakan.
          </button>
        )}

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
            {DEMO_SEGMENTS.map(([start, end, , words]) => (
              <li key={start} className={`seg${pos >= end ? " is-done" : pos >= start ? " is-now" : ""}`}>
                <time>{clock(start)}</time>
                <p>
                  {words.map(([at, w], i) => (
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
          <pre className="code-out">{toSrt(PLAIN)}</pre>
        </div>
        <div role="tabpanel" id="tab-txt" aria-labelledby="t-txt" hidden={tab !== "txt"}>
          <pre className="code-out">{toTxt(PLAIN)}</pre>
        </div>
        <p className="hint after">
          Hasil TranscribeFlow model Akurat dengan daftar istilah astronomi sebagai petunjuk, tanpa disunting. Rekaman: {DEMO_AUDIO.credit},{" "}
          <a className="link" href={DEMO_AUDIO.source} target="_blank" rel="noreferrer">
            Wikimedia Commons
          </a>
          , {DEMO_AUDIO.license}, dipotong.
        </p>
      </div>
    </div>
  );
}
