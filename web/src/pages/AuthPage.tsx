import { useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Brand } from "../components/common";
import { IsoSvg } from "../iso/IsoSvg";
import { authScene } from "../iso/scenes";
import { ApiError, login, register, SIGNUP_BONUS } from "../lib/api";

type Mode = "masuk" | "daftar";
type Field = "name" | "email" | "password";

const COPY: Record<Mode, { title: string; lede: string; submit: string; art: string }> = {
  masuk: {
    title: "Masuk",
    lede: "Lanjutkan ke dasbor dan transkripmu.",
    submit: "Masuk",
    art: "Kamu cukup unggah. Antrean, mesin, dan subtitle diurus di cloud.",
  },
  daftar: {
    title: "Buat akun",
    lede: "Satu akun untuk semua rekaman dan kreditmu.",
    submit: "Buat akun",
    art: "Unggah rekaman, tutup tab, kembali saat teksnya sudah jadi.",
  },
};

export function AuthPage({ mode }: { mode: Mode }) {
  const navigate = useNavigate();
  const scene = useMemo(authScene, []);
  const [error, setError] = useState<{ field: Field | null; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const refs = useRef<Partial<Record<Field, HTMLInputElement | null>>>({});
  const copy = COPY[mode];

  function fail(field: Field | null, msg: string) {
    setError({ field, msg });
    if (field) refs.current[field]?.focus();
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");

    if (mode === "daftar" && !name) return fail("name", "Isi nama dulu.");
    if (!email || !refs.current.email?.checkValidity())
      return fail("email", "Alamat email belum benar, contoh: nama@kampus.ac.id.");
    if (!password) return fail("password", "Isi kata sandi dulu.");
    if (mode === "daftar" && password.length < 8) return fail("password", "Kata sandi minimal 8 karakter.");

    setError(null);
    setBusy(true);
    try {
      if (mode === "daftar") await register(name, email, password);
      else await login(email, password);
      navigate("/dasbor");
    } catch (err) {
      fail(
        null,
        err instanceof ApiError
          ? err.message
          : mode === "daftar"
            ? "Email sudah dipakai. Silakan masuk."
            : "Email atau kata sandi salah.",
      );
    } finally {
      setBusy(false);
    }
  }

  const input = (field: Field) => ({
    ref: (el: HTMLInputElement | null) => {
      refs.current[field] = el;
    },
    name: field,
    "aria-invalid": error?.field === field || undefined,
  });

  return (
    <main className="auth">
      <div className="auth-form">
        <Brand />
        <div className="inner">
          <h1>{copy.title}</h1>
          <p className="lede">{copy.lede}</p>

          {mode === "daftar" && (
            <div className="bonus">
              <img src="/logo.svg" alt="" width={34} height={34} />
              <span>
                <b>{SIGNUP_BONUS} kredit gratis</b> langsung masuk ke saldo, cukup untuk rekaman {SIGNUP_BONUS} menit.
              </span>
            </div>
          )}

          {error && (
            <div className="alert alert-err" role="alert">
              {error.msg}
            </div>
          )}

          <form onSubmit={submit} noValidate>
            {mode === "daftar" && (
              <div className="field">
                <label htmlFor="nama">Nama</label>
                <input id="nama" type="text" autoComplete="name" required {...input("name")} />
              </div>
            )}
            <div className="field">
              <label htmlFor="email">Email</label>
              <input id="email" type="email" autoComplete="email" required {...input("email")} />
            </div>
            <div className="field">
              <label htmlFor="sandi">Kata sandi</label>
              <input
                id="sandi"
                type="password"
                autoComplete={mode === "daftar" ? "new-password" : "current-password"}
                required
                minLength={mode === "daftar" ? 8 : undefined}
                aria-describedby={mode === "daftar" ? "sandi-hint" : undefined}
                {...input("password")}
              />
              {mode === "daftar" && (
                <span className="hint" id="sandi-hint">
                  Minimal 8 karakter.
                </span>
              )}
            </div>
            <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
              {busy ? "Sebentar…" : copy.submit}
            </button>
          </form>

          <p className="form-foot">
            {mode === "masuk" ? (
              <>
                Belum punya akun?{" "}
                <Link className="link" to="/daftar">
                  Daftar, dapat {SIGNUP_BONUS} kredit
                </Link>
              </>
            ) : (
              <>
                Sudah punya akun?{" "}
                <Link className="link" to="/masuk">
                  Masuk
                </Link>
              </>
            )}
          </p>
        </div>
      </div>

      <aside className="auth-art" aria-hidden="true">
        <IsoSvg scene={scene} />
        <p className="auth-line">{copy.art}</p>
      </aside>
    </main>
  );
}
