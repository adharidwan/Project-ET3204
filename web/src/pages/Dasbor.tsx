import { useMemo } from "react";
import { Link, useNavigate } from "react-router";
import { StatusBadge } from "../components/common";
import { IsoSvg } from "../iso/IsoSvg";
import { dropScene, emptyScene, walletScene } from "../iso/scenes";
import { useAccount } from "../lib/api";
import { LANG, date, duration, num } from "../lib/format";
import type { Job } from "../lib/types";

const DROP = dropScene();
const EMPTY = emptyScene();

export function Dasbor() {
  const { user, balance, jobs } = useAccount();
  const wallet = useMemo(() => walletScene(balance), [balance]);
  const sorted = useMemo(() => [...jobs].sort((a, b) => b.created.localeCompare(a.created)), [jobs]);

  return (
    <>
      <div className="page-title">
        <div>
          <h1>Halo, {user.name.split(" ")[0]}</h1>
          <p>Semua rekamanmu ada di sini, termasuk yang masih diproses.</p>
        </div>
      </div>

      <div className="dash-top">
        <section className="panel wallet" aria-labelledby="judul-saldo">
          <IsoSvg scene={wallet} />
          <div>
            <h2 id="judul-saldo" className="visually-hidden">
              Saldo kredit
            </h2>
            <p className="big num">
              {num(balance)}
              <small>kredit</small>
            </p>
            <p>
              Cukup untuk {num(balance)} menit rekaman.{" "}
              {balance < 5 && <span className="low">Saldo hampir habis.</span>}
            </p>
            <Link className="btn btn-quiet" to="/kredit">
              Beli kredit
            </Link>
          </div>
        </section>

        <Link className="new-job" to="/unggah">
          <div>
            <h2>Transkripsi baru</h2>
            <p>Unggah audio atau video sampai 500 MB. Biaya terlihat sebelum mulai.</p>
          </div>
          <span className="go">Unggah rekaman</span>
          <IsoSvg scene={DROP} className="deco" />
        </Link>
      </div>

      <section aria-labelledby="judul-job">
        <div className="table-head">
          <h2 id="judul-job">Transkripsi</h2>
        </div>
        <div className="panel">
          {sorted.length ? (
            <JobTable jobs={sorted} />
          ) : (
            <div className="empty">
              <IsoSvg scene={EMPTY} />
              <h3>Belum ada transkripsi</h3>
              <p>
                Unggah rekaman pertamamu. Saldo {balance} kredit cukup untuk rekaman {balance} menit.
              </p>
              <Link className="btn btn-primary" to="/unggah">
                Unggah rekaman
              </Link>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

function JobTable({ jobs }: { jobs: Job[] }) {
  const navigate = useNavigate();
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Berkas</th>
            <th scope="col">Durasi</th>
            <th scope="col" className="hide-sm">
              Bahasa
            </th>
            <th scope="col" className="r">
              Kredit
            </th>
            <th scope="col">Status</th>
            <th scope="col" className="r hide-sm">
              Tanggal
            </th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((j) => {
            const to = `/job/${encodeURIComponent(j.id)}`;
            const waiting = j.status === "queued" || j.status === "awaiting_upload";
            return (
              /* seluruh baris bisa diklik; tautan nama berkas tetap untuk keyboard */
              <tr key={j.id} className="is-link" onClick={() => navigate(to)}>
                <td>
                  <Link className="file" to={to} onClick={(e) => e.stopPropagation()}>
                    {j.file}
                  </Link>
                  <span className="sub num">{j.sizeMb} MB</span>
                </td>
                <td className="num">{waiting ? "—" : duration(j.duration)}</td>
                <td className="hide-sm">{LANG[j.lang]}</td>
                <td className="r num">{j.credits ?? "—"}</td>
                <td>
                  <StatusBadge status={j.status} />
                </td>
                <td className="r hide-sm num">{date(j.created)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
