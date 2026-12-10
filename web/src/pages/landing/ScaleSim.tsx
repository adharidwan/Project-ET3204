import { useState, type CSSProperties } from "react";

/** batas worker di Azure Container Apps (ARCHITECTURE §6) */
const MAX_WORKERS = 5;
/** perkiraan satu mesin untuk rekaman 15 menit (RTF ±0,6 + jeda awal); lihat BUSINESS.md */
const MINUTES_PER_JOB = 10;
const SHOW_WAITING = 12;

export function ScaleSim() {
  const [n, setN] = useState(8);
  const active = Math.min(n, MAX_WORKERS);
  const waiting = Math.max(0, n - MAX_WORKERS);

  return (
    <div className="scale">
      <div className="scale-controls">
        <div>
          <h2 id="judul-skala">Ramai atau sepi, antrean tetap jalan.</h2>
          <p className="scale-note">
            Setiap rekaman dikerjakan mesinnya sendiri. Saat banyak yang masuk, mesin tambahan menyala otomatis, sampai
            lima sekaligus. Saat sepi, semua mesin mati dan tidak ada biaya yang berjalan.
          </p>
        </div>

        <div>
          <div className="range-label">
            <label htmlFor="beban">Rekaman masuk bersamaan</label>
            <output htmlFor="beban" className="num">
              {n}
            </output>
          </div>
          <input id="beban" type="range" min={0} max={20} value={n} onChange={(e) => setN(+e.target.value)} />
        </div>

        <div className="scale-readout" aria-live="polite">
          <div>
            <b className="num">
              {active} dari {MAX_WORKERS}
            </b>
            <span>Mesin menyala</span>
          </div>
          <div>
            <b className="num">{waiting}</b>
            <span>Menunggu giliran</span>
          </div>
          <div>
            <b className="num">{n === 0 ? "Tidak ada" : `±${Math.ceil(n / MAX_WORKERS) * MINUTES_PER_JOB} menit`}</b>
            <span>Sampai semua selesai</span>
          </div>
        </div>
        <p className="hint">
          Perkiraan untuk rekaman 15 menit. Satu mesin butuh sekitar {MINUTES_PER_JOB} menit per rekaman.
        </p>
      </div>

      <div className="pool" aria-hidden="true">
        <div className="pool-queue">
          <span className="pool-h">Antrean</span>
          <div className="pool-dots">
            {waiting === 0 ? (
              <em>kosong</em>
            ) : (
              <>
                {Array.from({ length: Math.min(waiting, SHOW_WAITING) }, (_, k) => (
                  <i key={k} />
                ))}
                {waiting > SHOW_WAITING && <b className="num">+{waiting - SHOW_WAITING}</b>}
              </>
            )}
          </div>
        </div>
        <ul className="pool-workers">
          {Array.from({ length: MAX_WORKERS }, (_, k) => {
            const on = k < active;
            return (
              <li key={k} className={on ? "is-on" : undefined} style={{ "--d": `${k * -0.7}s` } as CSSProperties}>
                <span className="lamp" />
                <span className="name">Mesin {k + 1}</span>
                <span className="meter">
                  <i />
                </span>
                <span className="state">{on ? "menulis" : "mati"}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
