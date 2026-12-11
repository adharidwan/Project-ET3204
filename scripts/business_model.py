"""Model biaya, BEP, dan profit TranscribeFlow.

Jalankan:  python scripts/business_model.py
Ubah angka di bagian ASUMSI lalu jalankan ulang. Hasilnya tabel Markdown
yang dipakai di docs/BUSINESS.md.
"""

import math

# ============================================================================
# ASUMSI
# ============================================================================

# --- Kurs ---
USD_TO_IDR = 16_500  # asumsi kurs

# --- Harga Azure, region Southeast Asia (Azure Retail Prices API, Des 2026) ---
CA_VCPU_ACTIVE = 0.000034   # USD per vCPU-detik (aktif)
CA_MEM_ACTIVE = 0.000004    # USD per GiB-detik (aktif)
CA_VCPU_IDLE = 0.000004     # USD per vCPU-detik (idle)
CA_MEM_IDLE = 0.000004      # USD per GiB-detik (idle)
CA_FREE_VCPU_S = 180_000    # free grant per bulan per langganan
CA_FREE_GIB_S = 360_000
ACR_BASIC_PER_DAY = 0.1666  # USD per hari
LOG_FREE_GB = 5             # GB per bulan
LOG_PER_GB = 2.99           # USD per GB di atas free tier
BLOB_HOT_PER_GB_MONTH = 0.02  # USD, asumsi (belum dicek di API)

# --- Midtrans (midtrans.com/pricing, Des 2026) ---
FEE_QRIS = 0.007            # 0,7%
FEE_GOPAY = 0.02            # 2%
FEE_VA_FLAT = 4_000         # Rp per transaksi
PAYMENT_MIX = {"qris": 0.70, "gopay": 0.20, "va": 0.10}  # asumsi pilihan pembeli

# --- Worker ---
WORKER_VCPU = 2
WORKER_GIB = 4
# RTF terukur di Azure, 11 Des 2026 (docs/data/rtf-2026-12-11.md), rekaman 3 menit, termasuk muat model
RTF_MEASURED = {            # (model, pisah pembicara): RTF
    ("cepat", False): 0.04,
    ("standar", False): 0.17,
    ("akurat", False): 0.46,
    ("cepat", True): 0.24,
    ("standar", True): 0.32,
    ("akurat", True): 0.72,
}
CREDITS_PER_MIN = {"cepat": 0.5, "standar": 1.0, "akurat": 2.0}  # shared/pricing.py
DIARIZE_CREDITS_PER_MIN = 0.5
# porsi kredit yang dihabiskan di tiap pilihan (asumsi; Standar bawaan)
CREDIT_MIX = {
    ("cepat", False): 0.10,
    ("standar", False): 0.60,
    ("akurat", False): 0.10,
    ("standar", True): 0.15,
    ("akurat", True): 0.05,
}


def rtf_per_credit(model: str, diarize: bool) -> float:
    """Detik proses per detik audio, dibagi kredit per menit: biaya komputasi yang ditanggung 1 kredit."""
    return RTF_MEASURED[(model, diarize)] / (CREDITS_PER_MIN[model] + (DIARIZE_CREDITS_PER_MIN if diarize else 0))


# RTF efektif per kredit (rata-rata tertimbang). Seluruh perhitungan di bawah memakai "1 kredit = 1 menit
# dengan RTF ini", jadi biaya per kredit sudah memperhitungkan campuran model.
RTF = round(sum(share * rtf_per_credit(m, d) for (m, d), share in CREDIT_MIX.items()), 3)
JOB_OVERHEAD_S = 70         # terukur: KEDA mendeteksi pesan + nyala container + tarik image ±2 GB (anggap ditagih semua)
AVG_JOB_MIN = 15            # rata-rata durasi rekaman per job (asumsi)
AVG_MB_PER_AUDIO_MIN = 10   # rata-rata ukuran unggahan per menit (campuran audio/video)
RETENTION_DAYS = 7

# --- api (Container App) untuk produksi ---
API_VCPU = 0.5
API_GIB = 1
API_ACTIVE_FRACTION = 0.10  # 10% waktu aktif, sisanya idle (asumsi)
SECONDS_PER_MONTH = 30 * 24 * 3600

# --- Biaya tetap lain ---
LOG_GB_PER_MONTH = 6        # asumsi
DOMAIN_IDR_PER_YEAR = 200_000

# --- Produk ---
PACKAGES = {                # nama: (kredit, harga Rp)
    "Hemat": (60, 10_000),
    "Reguler": (300, 40_000),
    "Pro": (1_000, 120_000),
}
PACKAGE_MIX = {"Hemat": 0.50, "Reguler": 0.40, "Pro": 0.10}  # asumsi
CREDIT_USAGE = 1.0          # porsi kredit terbeli yang benar-benar dipakai (1.0 = konservatif)
SIGNUP_BONUS = 15          # rekomendasi; 30 terlalu mahal jika konversi rendah (lihat sensitivitas)
BONUS_USAGE = 0.70          # pengguna gratis memakai 70% bonus (asumsi)
CONVERSION = 0.10           # 10% pendaftar akhirnya membeli (asumsi)

# --- Beban puncak ---
PEAK_SHARE = 0.5            # 50% volume harian datang dalam jam sibuk
PEAK_HOURS = 4
MAX_WORKERS = 4             # kuota Azure for Students 10 vCPU (infra/config.sh)


# ============================================================================
# PERHITUNGAN
# ============================================================================

def rp(x: float) -> str:
    return "Rp" + f"{x:,.0f}".replace(",", ".")


def compute_cost_per_audio_min() -> float:
    proc_s = RTF * 60
    usd = proc_s * (WORKER_VCPU * CA_VCPU_ACTIVE + WORKER_GIB * CA_MEM_ACTIVE)
    return usd * USD_TO_IDR


def overhead_cost_per_job() -> float:
    usd = JOB_OVERHEAD_S * (WORKER_VCPU * CA_VCPU_ACTIVE + WORKER_GIB * CA_MEM_ACTIVE)
    return usd * USD_TO_IDR


def storage_cost_per_audio_min() -> float:
    gb_month = AVG_MB_PER_AUDIO_MIN / 1000 * RETENTION_DAYS / 30
    return gb_month * BLOB_HOT_PER_GB_MONTH * USD_TO_IDR


def variable_cost_per_min() -> float:
    """Biaya variabel per menit audio, termasuk overhead per job dibagi rata."""
    return (compute_cost_per_audio_min()
            + overhead_cost_per_job() / AVG_JOB_MIN
            + storage_cost_per_audio_min())


def payment_fee(price: float) -> float:
    return (PAYMENT_MIX["qris"] * FEE_QRIS * price
            + PAYMENT_MIX["gopay"] * FEE_GOPAY * price
            + PAYMENT_MIX["va"] * FEE_VA_FLAT)


def fixed_costs(production: bool = True) -> dict:
    items = {}
    if production:
        active = SECONDS_PER_MONTH * API_ACTIVE_FRACTION
        idle = SECONDS_PER_MONTH - active
        api_usd = (active * (API_VCPU * CA_VCPU_ACTIVE + API_GIB * CA_MEM_ACTIVE)
                   + idle * (API_VCPU * CA_VCPU_IDLE + API_GIB * CA_MEM_IDLE))
        items["api selalu menyala (0,5 vCPU / 1 GiB)"] = api_usd * USD_TO_IDR
    items["Container Registry Basic"] = ACR_BASIC_PER_DAY * 30 * USD_TO_IDR
    items["Log Analytics"] = max(0, LOG_GB_PER_MONTH - LOG_FREE_GB) * LOG_PER_GB * USD_TO_IDR
    if production:
        items["Domain"] = DOMAIN_IDR_PER_YEAR / 12
    return items


def free_grant_value() -> float:
    """Nilai maksimum free grant Container Apps (Rp). Hanya memotong pemakaian nyata."""
    return (CA_FREE_VCPU_S * CA_VCPU_ACTIVE + CA_FREE_GIB_S * CA_MEM_ACTIVE) * USD_TO_IDR


def api_cost(production: bool) -> float:
    return fixed_costs(production).get("api selalu menyala (0,5 vCPU / 1 GiB)", 0.0)


def bonus_cost_per_signup() -> float:
    minutes = SIGNUP_BONUS * BONUS_USAGE
    jobs = max(1, round(minutes / AVG_JOB_MIN))
    return (minutes * (compute_cost_per_audio_min() + storage_cost_per_audio_min())
            + jobs * overhead_cost_per_job())


def package_rows():
    vc = variable_cost_per_min()
    rows = []
    for name, (credits, price) in PACKAGES.items():
        fee = payment_fee(price)
        cogs = credits * CREDIT_USAGE * vc
        margin = price - fee - cogs
        rows.append((name, credits, price, price / credits, fee, cogs, margin, margin / price))
    return rows


def mix_averages():
    rows = {r[0]: r for r in package_rows()}
    revenue = sum(PACKAGE_MIX[n] * rows[n][2] for n in PACKAGES)
    margin = sum(PACKAGE_MIX[n] * rows[n][6] for n in PACKAGES)
    credits = sum(PACKAGE_MIX[n] * rows[n][1] for n in PACKAGES)
    fee = sum(PACKAGE_MIX[n] * rows[n][4] for n in PACKAGES)
    cogs = sum(PACKAGE_MIX[n] * rows[n][5] for n in PACKAGES)
    return revenue, margin, credits, fee, cogs


def scenario(payers: int, production: bool = True) -> dict:
    revenue_pp, margin_pp, credits_pp, fee_pp, cogs_pp = mix_averages()
    signups = payers / CONVERSION
    fixed = sum(fixed_costs(production).values())
    bonus = signups * bonus_cost_per_signup()
    revenue = payers * revenue_pp
    fees = payers * fee_pp
    cogs = payers * cogs_pp
    container_apps_usage = api_cost(production) + cogs + bonus  # storage diabaikan (kecil)
    free = min(free_grant_value(), container_apps_usage)
    profit = revenue - fees - cogs - bonus - fixed + free
    minutes = payers * credits_pp * CREDIT_USAGE + signups * SIGNUP_BONUS * BONUS_USAGE
    jobs = minutes / AVG_JOB_MIN
    worker_hours = (minutes * 60 * RTF + jobs * JOB_OVERHEAD_S) / 3600
    peak_min_per_hour = minutes / 30 * PEAK_SHARE / PEAK_HOURS
    workers_peak = math.ceil(peak_min_per_hour / (60 / RTF)) if minutes else 0
    return dict(payers=payers, signups=signups, revenue=revenue, fees=fees, cogs=cogs,
                bonus=bonus, fixed=fixed, free=free, profit=profit, minutes=minutes,
                worker_hours=worker_hours, workers_peak=workers_peak)


def breakeven(production: bool = True, new_users: bool = True) -> int:
    """Jumlah pembeli per bulan terkecil yang membuat laba >= 0."""
    global CONVERSION
    saved = CONVERSION
    if not new_users:
        CONVERSION = float("inf")  # tidak ada pendaftar gratis baru
    try:
        for p in range(1, 100_000):
            if scenario(p, production)["profit"] >= 0:
                return p
        return -1
    finally:
        CONVERSION = saved


def bep_str(production: bool = True, new_users: bool = True) -> str:
    n = breakeven(production, new_users)
    return "tidak tercapai" if n < 0 else str(n)


def main():
    global CONVERSION, RTF, SIGNUP_BONUS
    print("## Biaya variabel\n")
    print("| Komponen | Nilai |\n|---|---|")
    print(f"| Komputasi worker per menit audio (RTF {RTF}, {WORKER_VCPU} vCPU / {WORKER_GIB} GiB) | {rp(compute_cost_per_audio_min())} |")
    print(f"| Overhead per job ({JOB_OVERHEAD_S} dtk) | {rp(overhead_cost_per_job())} |")
    print(f"| Storage per menit audio | {rp(storage_cost_per_audio_min())} |")
    print(f"| **Total per menit audio** (job rata-rata {AVG_JOB_MIN} menit) | **{rp(variable_cost_per_min())}** |")
    print(f"| Biaya bonus per pendaftar ({SIGNUP_BONUS} kredit, dipakai {BONUS_USAGE:.0%}) | {rp(bonus_cost_per_signup())} |")

    print("\n## Biaya komputasi per pilihan model (terukur)\n")
    print("| Pilihan | RTF | Kredit/menit | Biaya worker per menit audio | Biaya per kredit |\n|---|---|---|---|---|")
    per_s = (WORKER_VCPU * CA_VCPU_ACTIVE + WORKER_GIB * CA_MEM_ACTIVE) * USD_TO_IDR
    for (m, d), r in RTF_MEASURED.items():
        cpm = CREDITS_PER_MIN[m] + (DIARIZE_CREDITS_PER_MIN if d else 0)
        label = m.capitalize() + (" + pisah" if d else "")
        print(f"| {label} | {r} | {cpm:g} | {rp(r * 60 * per_s)} | {rp(r * 60 * per_s / cpm)} |")
    print(f"\nRTF efektif per kredit (campuran model): **{RTF}**")

    print("\n## Unit economics per paket\n")
    print("| Paket | Kredit | Harga | Harga/menit | Biaya bayar | Biaya Azure | Margin | Margin % |")
    print("|---|---|---|---|---|---|---|---|")
    for name, credits, price, ppm, fee, cogs, margin, pct in package_rows():
        print(f"| {name} | {credits} | {rp(price)} | {rp(ppm)} | {rp(fee)} | {rp(cogs)} | {rp(margin)} | {pct:.0%} |")
    rev, mar, cred, fee, cogs = mix_averages()
    print(f"| **Rata-rata (campuran)** | {cred:.0f} | {rp(rev)} | | {rp(fee)} | {rp(cogs)} | {rp(mar)} | {mar / rev:.0%} |")

    for prod in (True, False):
        label = "Produksi (api selalu menyala)" if prod else "Mode tubes (api scale ke 0)"
        print(f"\n## Biaya tetap per bulan: {label}\n")
        print("| Item | Rp/bulan |\n|---|---|")
        items = fixed_costs(prod)
        for k, v in items.items():
            print(f"| {k} | {rp(v)} |")
        print(f"| **Total sebelum free grant** | **{rp(sum(items.values()))}** |")
    print(f"\nFree grant Container Apps bernilai hingga {rp(free_grant_value())}/bulan, tetapi hanya memotong pemakaian Container Apps yang nyata.")

    print("\n## BEP (pelanggan bayar per bulan)\n")
    print("| Kondisi | Produksi | Mode tubes |\n|---|---|---|")
    print(f"| Semua pembeli pengguna baru (tiap pembeli ikut menanggung bonus {1/CONVERSION:.0f} pendaftar) | {bep_str(True, True)} | {bep_str(False, True)} |")
    print(f"| Semua pembeli pelanggan lama (tanpa biaya bonus) | {bep_str(True, False)} | {bep_str(False, False)} |")

    print("\n## Skenario per bulan (produksi, semua pembeli pengguna baru)\n")
    print("| Pembeli | Pendaftar | Pendapatan | Biaya bayar | Biaya Azure variabel | Biaya bonus | Biaya tetap | Free grant | **Laba** | Menit audio | Jam worker | Worker saat puncak |")
    print("|---|---|---|---|---|---|---|---|---|---|---|---|")
    for p in (10, 25, 50, 100, 250, 500):
        s = scenario(p)
        flag = "" if s["workers_peak"] <= MAX_WORKERS else " (naikkan maks.)"
        print(f"| {p} | {s['signups']:.0f} | {rp(s['revenue'])} | {rp(s['fees'])} | {rp(s['cogs'])} | {rp(s['bonus'])} | {rp(s['fixed'])} | -{rp(s['free'])} | **{rp(s['profit'])}** | {s['minutes']:,.0f} | {s['worker_hours']:,.0f} | {s['workers_peak']}{flag} |")

    print("\n## Sensitivitas BEP produksi: konversi x bonus daftar\n")
    base_c, base_r, base_b = CONVERSION, RTF, SIGNUP_BONUS
    bonuses = (10, 15, 30)
    print("| Konversi \\ Bonus | " + " | ".join(f"{b} kredit" for b in bonuses) + " |")
    print("|---|" + "---|" * len(bonuses))
    for c in (0.05, 0.10, 0.20):
        cells = []
        for b in bonuses:
            CONVERSION, SIGNUP_BONUS = c, b
            cells.append(bep_str(True, True))
        print(f"| {c:.0%} | " + " | ".join(cells) + " |")
    CONVERSION, SIGNUP_BONUS = base_c, base_b

    print("\n## Sensitivitas BEP produksi: kecepatan worker (RTF)\n")
    print("| RTF | Biaya per menit audio | BEP pembeli/bulan |\n|---|---|---|")
    for r in (RTF, 0.3, 0.6, 1.0):
        RTF = r
        print(f"| {r} | {rp(variable_cost_per_min())} | {bep_str(True, True)} |")
    RTF = base_r


if __name__ == "__main__":
    import sys
    sys.stdout.reconfigure(encoding="utf-8")
    main()
