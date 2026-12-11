import { useEffect } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { logout, refresh, useAccount, useSession } from "../lib/api";
import { useScrolled } from "../lib/hooks";
import { num } from "../lib/format";
import { Brand, CreditCube } from "./common";

/** kerangka halaman setelah masuk: header dengan saldo yang selalu terbaru */
export function AppLayout() {
  const { balance } = useAccount();
  const session = useSession();
  const scrolled = useScrolled();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    void refresh().catch(() => undefined);
  }, []);

  if (session === "anon") return <Navigate to="/masuk" replace state={{ from: location.pathname }} />;

  return (
    <>
      <a className="skip" href="#isi">
        Langsung ke isi
      </a>
      <header className={`site-head${scrolled ? " is-scrolled" : ""}`}>
        <div className="wrap">
          <Brand to="/dasbor" compact />
          <nav className="site-nav" aria-label="Aplikasi">
            <NavLink to="/dasbor">Dasbor</NavLink>
            <NavLink to="/kredit">Kredit</NavLink>
          </nav>
          <div className="head-actions">
            <Link className="balance-chip num" to="/kredit" title="Saldo kredit">
              <CreditCube />
              {num(balance)} kredit
            </Link>
            <button
              className="btn btn-quiet"
              type="button"
              onClick={async () => {
                await logout();
                navigate("/masuk");
              }}
            >
              Keluar
            </button>
          </div>
        </div>
      </header>
      <main id="isi" className="app-main wrap">
        {session === "ready" ? <Outlet /> : <p className="hint">Memuat akun…</p>}
      </main>
    </>
  );
}
