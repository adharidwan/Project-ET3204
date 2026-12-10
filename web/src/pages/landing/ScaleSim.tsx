import { useMemo, useState } from "react";
import { IsoSvg } from "../../iso/IsoSvg";
import { MAX_WORKERS, scaleScene } from "../../iso/scenes";

/** perkiraan satu mesin untuk rekaman 15 menit (RTF ±0,6 + jeda awal); lihat BUSINESS.md */
const MINUTES_PER_JOB = 10;

export function ScaleSim() {
  const [n, setN] = useState(8);
  const active = Math.min(n, MAX_WORKERS);
  const waiting = Math.max(0, n - MAX_WORKERS);
  const scene = useMemo(() => scaleScene(active, waiting), [active, waiting]);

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

      <IsoSvg
        scene={scene}
        label="Lima mesin transkripsi berderet. Mesin menyala sesuai jumlah rekaman, sisanya menunggu di landasan antrean."
      />
    </div>
  );
}
