import { useEffect, useRef, useState, type FormEvent } from "react";
import { CloseIcon } from "../components/common";
import { IsoSvg } from "../iso/IsoSvg";
import { creditStacks } from "../iso/scenes";
import { ApiError, PACKS, buyPack, useAccount, useConfig } from "../lib/api";
import { date, num, rupiah, time } from "../lib/format";
import type { Pack, PackId, PayMethod } from "../lib/types";

const ORDER: { id: PackId; stack: { layers: number; cols: number }; perMinute: number; pay: string }[] = [
  { id: "hemat", stack: { layers: 1, cols: 2 }, perMinute: 167, pay: "QRIS atau GoPay" },
  { id: "reguler", stack: { layers: 3, cols: 2 }, perMinute: 133, pay: "QRIS, GoPay, atau virtual account" },
  { id: "pro", stack: { layers: 4, cols: 3 }, perMinute: 120, pay: "QRIS, GoPay, atau virtual account" },
];
const STACKS = creditStacks(ORDER.map((o) => o.stack));

/* biaya Midtrans ditanggung kami, jadi tidak ditampilkan ke pembeli (BUSINESS.md) */
const METHODS: { id: PayMethod; label: string; sub: string }[] = [
  { id: "qris", label: "QRIS", sub: "semua e-wallet dan m-banking" },
  { id: "gopay", label: "GoPay", sub: "" },
  { id: "va", label: "Virtual account", sub: "BCA, BNI, BRI, Mandiri" },
];

const methodsFor = (p: Pack) => METHODS.filter((m) => m.id !== "va" || p.va);

export function Kredit() {
  const { balance, ledger } = useAccount();
  const [buying, setBuying] = useState<Pack | null>(null);
  const [paid, setPaid] = useState<Pack | null>(null);

  return (
    <>
      <title>Kredit, TranscribeFlow</title>
      <div className="page-title">
        <div>
          <h1>Kredit</h1>
          <p>
            Saldo <b className="num">{num(balance)}</b> kredit, cukup untuk <span className="num">{num(balance)}</span>{" "}
            menit rekaman.
          </p>
        </div>
      </div>

      {paid && (
        <div className="alert alert-ok" role="status">
          Pembayaran berhasil. {num(paid.credits)} kredit sudah masuk ke saldo.
        </div>
      )}

      <section aria-labelledby="judul-paket">
        <h2 id="judul-paket" className="section-h">
          Tambah kredit
        </h2>
        <div className="packs">
          {ORDER.map((o, k) => {
            const p = PACKS[o.id];
            return (
              <article key={p.id} className={`pack${p.id === "reguler" ? " is-pick" : ""}`}>
                <IsoSvg scene={STACKS[k]!} preserveAspectRatio="xMinYMax meet" />
                <h3>{p.name}</h3>
                <p className="amount num">{num(p.credits)} kredit</p>
                <p>
                  {rupiah(p.price)}, Rp{o.perMinute} per menit
                </p>
                <p>{o.pay}</p>
                <button
                  className={`btn btn-block ${p.id === "reguler" ? "btn-primary" : "btn-quiet"}`}
                  type="button"
                  onClick={() => setBuying(p)}
                >
                  Beli {p.name}
                </button>
              </article>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="judul-riwayat">
        <div className="table-head">
          <h2 id="judul-riwayat">Riwayat</h2>
        </div>
        <div className="panel table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Tanggal</th>
                <th scope="col">Keterangan</th>
                <th scope="col" className="r">
                  Jumlah
                </th>
                <th scope="col" className="r">
                  Saldo
                </th>
              </tr>
            </thead>
            <tbody>
              {ledger.map((r) => (
                <tr key={r.at + r.note}>
                  <td className="num">
                    {date(r.at)} <span className="sub">{time(r.at)}</span>
                  </td>
                  <td>{r.note}</td>
                  <td className={`r num ${r.amount > 0 ? "plus" : "minus"}`}>
                    {r.amount > 0 ? "+" : "−"}
                    {num(Math.abs(r.amount))}
                  </td>
                  <td className="r num">{num(r.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <PayDialog
        pack={buying}
        onClose={() => setBuying(null)}
        onPaid={(p) => {
          setBuying(null);
          setPaid(p);
        }}
      />
    </>
  );
}

/** meniru popup Midtrans Snap (sandbox) */
function PayDialog({ pack, onClose, onPaid }: { pack: Pack | null; onClose: () => void; onPaid: (p: Pack) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [method, setMethod] = useState<PayMethod>("qris");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { payment } = useConfig();

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (pack && !dlg.open) {
      setMethod("qris");
      setError("");
      dlg.showModal();
    }
    if (!pack && dlg.open) dlg.close();
  }, [pack]);

  async function pay(e: FormEvent) {
    e.preventDefault();
    if (!pack) return;
    setBusy(true);
    try {
      await buyPack(pack.id, method);
      onPaid(pack);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Pembayaran gagal. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} aria-labelledby="judul-bayar" onClose={onClose}>
      {pack && (
        <form onSubmit={pay}>
          <div className="dlg-head">
            <h2 id="judul-bayar">Bayar paket {pack.name}</h2>
            <button className="icon-btn" type="button" aria-label="Tutup" onClick={onClose} disabled={busy}>
              <CloseIcon />
            </button>
          </div>
          <div className="dlg-body">
            <div className="sum">
              <span>{num(pack.credits)} kredit</span>
              <b className="num">{rupiah(pack.price)}</b>
            </div>
            <fieldset className="pay-methods">
              <legend className="visually-hidden">Metode pembayaran</legend>
              {methodsFor(pack).map((m) => (
                <label key={m.id}>
                  <input
                    type="radio"
                    name="method"
                    value={m.id}
                    checked={method === m.id}
                    onChange={() => setMethod(m.id)}
                  />
                  {m.label}
                  <span>{m.sub}</span>
                </label>
              ))}
            </fieldset>
            <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
              {busy ? "Menunggu konfirmasi pembayaran…" : `Bayar ${rupiah(pack.price)}`}
            </button>
            {error && (
              <div className="alert alert-err after" role="alert">
                {error}
              </div>
            )}
            <p className="sandbox-note">
              {payment.mode === "midtrans"
                ? "Mode uji coba Midtrans: pembayaran memakai simulator, tidak ada uang sungguhan yang berpindah."
                : "Mode simulasi: kredit langsung ditambahkan tanpa pembayaran sungguhan."}
            </p>
          </div>
        </form>
      )}
    </dialog>
  );
}
