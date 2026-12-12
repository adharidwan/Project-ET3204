// Uji end-to-end alur pengguna (docs/USERFLOW.md §2, §3, §5) dengan Playwright, direkam sebagai video.
//
//   docker compose up -d                         # stack lokal: Azurite + api + worker
//   NODE_PATH=<folder node_modules berisi playwright> node scripts/e2e/userflow.mjs
//   BASE=http://localhost:8000 OUT=e2e-hasil node scripts/e2e/userflow.mjs
//
// Membuat akun uji baru setiap kali dijalankan (email acak), jadi aman diulang. Hanya untuk stack lokal.

import { createRequire } from "node:module";
import { mkdirSync, readFileSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const BASE = process.env.BASE ?? "http://localhost:8000";
const OUT = path.resolve(process.env.OUT ?? path.join(ROOT, "e2e-hasil"));
const SAMPLE = path.join(ROOT, "scripts/samples/rapat-dua-orang.mp3");
const NOT_AUDIO = path.join(ROOT, "scripts/samples/uji/rapat-en.txt");

const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 12);
const USER = { name: "Uji E2E", email: `e2e-${stamp}@contoh.id`, password: `uji-e2e-${stamp}` };

mkdirSync(OUT, { recursive: true });
const results = [];
const t0 = Date.now();

function check(cond, what) {
  results.push({ ok: !!cond, what, at: ((Date.now() - t0) / 1000).toFixed(0) });
  console.log(`${cond ? "LULUS" : "GAGAL"}  ${what}`);
  if (!cond) throw new Error(`gagal: ${what}`);
}

const browser = await chromium.launch({ slowMo: 120 });
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  recordVideo: { dir: OUT, size: { width: 1280, height: 800 } },
  acceptDownloads: true,
});
const page = await context.newPage();

/** keterangan langkah di pojok layar supaya video bisa dibaca tanpa narasi */
async function caption(text) {
  console.log(`\n== ${text}`);
  await page.evaluate((t) => {
    let el = document.getElementById("__e2e");
    if (!el) {
      el = document.createElement("div");
      el.id = "__e2e";
      el.style.cssText =
        "position:fixed;left:16px;bottom:16px;z-index:2147483647;max-width:560px;padding:10px 14px;" +
        "border-radius:10px;background:rgba(17,20,33,.88);color:#fff;font:600 15px/1.4 system-ui,sans-serif;" +
        "box-shadow:0 6px 24px rgba(0,0,0,.25);pointer-events:none";
      document.body.appendChild(el);
    }
    el.textContent = t;
  }, text);
}

const balance = async () => Number((await page.locator(".balance-chip").innerText()).replace(/\D/g, ""));

try {
  // ---------- §2 Alur pengguna baru ----------
  await page.goto(BASE);
  await caption("1. Landing: buka TranscribeFlow");
  await page.waitForTimeout(3500);
  await page.locator(".viz-lines").scrollIntoViewIfNeeded();
  await caption("1. Landing: fitur dan cara kerja");
  await page.waitForTimeout(4000);
  await page.evaluate(() => window.scrollTo({ top: 0 }));

  await page.getByRole("link", { name: "Coba gratis" }).first().click();
  await page.waitForURL("**/daftar");
  await caption("2. Daftar: isi nama, email, kata sandi");
  await page.getByLabel("Nama").fill(USER.name);
  await page.getByLabel("Email").fill(USER.email);
  await page.getByLabel("Kata sandi", { exact: true }).fill(USER.password);
  await page.getByRole("button", { name: "Buat akun" }).click();
  await page.waitForURL("**/dasbor");
  await page.locator(".balance-chip").waitFor();
  await caption("2. Akun dibuat, langsung masuk ke dasbor");
  check((await balance()) === 15, "saldo awal 15 kredit (bonus daftar)");
  await page.waitForTimeout(1500);

  await page.getByRole("link", { name: /Transkripsi baru/ }).first().click();
  await page.waitForURL("**/unggah");
  await caption("5. Kasus salah: berkas bukan audio/video ditolak");
  await page.getByLabel("Pilih berkas rekaman").setInputFiles(NOT_AUDIO);
  const formatErr = page.getByText(/tidak didukung/i).first();
  await formatErr.waitFor({ timeout: 5000 });
  check(await formatErr.isVisible(), "format .txt ditolak dengan pesan 'tidak didukung'");
  await page.waitForTimeout(1500);

  await caption("3. Unggah: rapat 2 orang (Inggris), model Standar, pisahkan pembicara");
  await page.getByLabel("Pilih berkas rekaman").setInputFiles(SAMPLE);
  await page.getByRole("radio", { name: "Inggris" }).check();
  await page.getByRole("radio", { name: /Standar/ }).check();
  await page.getByRole("checkbox", { name: /Pisahkan pembicara/ }).check();
  await page.waitForTimeout(1500);
  const start = page.getByRole("button", { name: "Mulai transkripsi" });
  await start.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1000);
  await start.click();

  await page.waitForURL(/\/job\//, { timeout: 60000 });
  await caption("4. Detail job: menunggu di antrean, lalu diproses worker");
  const seen = new Set();
  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline) {
    // badge status (bukan langkah di stepper, yang selalu menampilkan semua label)
    const label = (await page.locator(".status").first().innerText().catch(() => "")).trim();
    if (label) seen.add(label);
    if (seen.has("Selesai") || seen.has("Gagal")) break;
    await page.waitForTimeout(1000);
  }
  check(seen.has("Selesai"), `job selesai (status terlihat: ${[...seen].join(" → ")})`);

  await caption("4. Selesai: transkrip dengan label Pembicara 1 dan 2");
  await page.getByText("Pembicara 2").first().waitFor({ timeout: 15000 });
  check(await page.getByText("Pembicara 1").first().isVisible(), "transkrip berlabel Pembicara 1");
  check(await page.getByText("Pembicara 2").first().isVisible(), "transkrip berlabel Pembicara 2");
  await page.waitForTimeout(2000);
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(2500);
  await page.mouse.wheel(0, -500);

  await caption("4. Unduh subtitle .srt");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: /\.srt/ }).first().click(),
  ]);
  const srtPath = path.join(OUT, `hasil-${stamp}.srt`);
  await download.saveAs(srtPath);
  const srt = readFileSync(srtPath, "utf8");
  check(/-->/.test(srt) && /Pembicara 1/.test(srt), "berkas .srt berisi cap waktu dan label pembicara");
  await page.waitForTimeout(1500);

  check((await balance()) === 13, "saldo terpotong 2 kredit (45 detik × 1,5 kredit/menit, dibulatkan ke atas)");
  await page.goto(`${BASE}/dasbor`);
  await caption("Dasbor: saldo 13, job tercatat Selesai");
  check(await page.locator(".status", { hasText: "Selesai" }).first().isVisible(), "job tampil di dasbor dengan status Selesai");
  await page.waitForTimeout(2500);

  // ---------- §3 Alur beli kredit ----------
  await page.goto(`${BASE}/kredit`);
  await caption("Kredit: beli paket Hemat (mode simulasi, tanpa uang sungguhan)");
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: /Beli Hemat/ }).click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: /^Bayar / }).click();
  await page.getByText(/Pembayaran berhasil/).waitFor({ timeout: 20000 });
  await page.waitForTimeout(1000);
  check((await balance()) === 73, "saldo bertambah 60 kredit menjadi 73");
  check(await page.getByText(/Hemat/).nth(1).isVisible(), "riwayat transaksi mencatat pembelian");
  await page.getByRole("heading", { name: "Riwayat" }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(2500);

  // ---------- §5 Kasus salah: login ----------
  await page.getByRole("button", { name: "Keluar" }).click();
  await page.goto(`${BASE}/masuk`);
  await caption("5. Kasus salah: kata sandi salah");
  await page.getByLabel("Email").fill(USER.email);
  await page.getByLabel("Kata sandi", { exact: true }).fill("bukan-sandi-ini");
  await page.getByRole("button", { name: "Masuk" }).click();
  const loginErr = page.getByRole("alert");
  await loginErr.waitFor();
  check(/salah/i.test(await loginErr.innerText()), "kata sandi salah ditolak dengan pesan jelas");
  await page.waitForTimeout(1500);

  await caption("Masuk lagi dengan kata sandi benar: job dan saldo tetap ada");
  await page.getByLabel("Kata sandi", { exact: true }).fill(USER.password);
  await page.getByRole("button", { name: "Masuk" }).click();
  await page.waitForURL("**/dasbor");
  await page.locator(".balance-chip").waitFor();
  check((await balance()) === 73, "setelah masuk lagi saldo tetap 73");
  await page.waitForTimeout(2000);

  await page.getByRole("button", { name: "Keluar" }).click();
  await page.goto(`${BASE}/daftar`);
  await caption("5. Kasus salah: daftar dengan email yang sudah dipakai");
  await page.getByLabel("Nama").fill(USER.name);
  await page.getByLabel("Email").fill(USER.email);
  await page.getByLabel("Kata sandi", { exact: true }).fill(USER.password);
  await page.getByRole("button", { name: "Buat akun" }).click();
  const dupErr = page.getByRole("alert");
  await dupErr.waitFor();
  check(/sudah dipakai/i.test(await dupErr.innerText()), "email ganda ditolak: 'Email sudah dipakai'");
  await caption(`Selesai: ${results.filter((r) => r.ok).length} pemeriksaan lulus`);
  await page.waitForTimeout(3000);
} catch (err) {
  console.error(err.message);
  await page.screenshot({ path: path.join(OUT, `gagal-${stamp}.png`) }).catch(() => {});
  process.exitCode = 1;
} finally {
  const video = page.video();
  await context.close();
  await browser.close();
  if (video) {
    const target = path.join(OUT, `userflow-${stamp}.webm`);
    renameSync(await video.path(), target);
    console.log(`\nvideo: ${target}`);
  }
  const ok = results.filter((r) => r.ok).length;
  console.log(`hasil: ${ok}/${results.length} pemeriksaan lulus`);
}
