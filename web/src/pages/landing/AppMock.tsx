import { StatusBadge } from "../../components/common";
import type { JobStatus } from "../../lib/types";
import { TranscriptDemo } from "./TranscriptDemo";

const STATS = [
  { value: "12:30", label: "Durasi rekaman" },
  { value: "13", label: "Kredit terpakai" },
  { value: "±8 mnt", label: "Lama proses" },
];

const RECENT: { file: string; status: JobStatus }[] = [
  { file: "kuliah-komputasi-awan.m4a", status: "completed" },
  { file: "rapat-mingguan.mp4", status: "processing" },
  { file: "wawancara-narasumber.wav", status: "queued" },
];

/** jendela aplikasi tiruan: isinya demo transkrip yang bisa diputar */
export function AppMock() {
  return (
    <div className="mock">
      <div className="mock-bar" aria-hidden="true">
        <span className="mock-dots">
          <i />
          <i />
          <i />
        </span>
        <span className="mock-url">transcribeflow.id/job/kuliah-komputasi-awan</span>
      </div>

      <div className="mock-body">
        <ul className="mock-stats" aria-label="Ringkasan contoh">
          {STATS.map((s) => (
            <li key={s.label}>
              <b className="num">{s.value}</b>
              <span>{s.label}</span>
            </li>
          ))}
        </ul>

        <div className="mock-main">
          <TranscriptDemo />
        </div>

        <aside className="mock-side" aria-label="Contoh dasbor">
          <h3>Rekaman terakhir</h3>
          <ul className="mock-jobs">
            {RECENT.map((j) => (
              <li key={j.file}>
                <span className="file">{j.file}</span>
                <StatusBadge status={j.status} />
              </li>
            ))}
          </ul>
          <h3>Unduh hasil</h3>
          <div className="mock-files" aria-hidden="true">
            <span>.txt</span>
            <span>.srt</span>
            <span>.vtt</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
