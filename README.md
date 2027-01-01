# TrackCash

**100% Private, Open-Source Cash, Bank, Debt & Household Tracking Dashboard**

TrackCash is a local-first personal and family finance app with a clean money-green design. Track every bank account (joint or personal), separate interest-bearing bank debts from 0% personal debts, complete weekly income/spending check-ins, manage subscriptions with Google Calendar reminders, forecast future months, and discover practical ways to save—**without sending a single byte of financial data to any server**.

![TrackCash Overview Dashboard](docs/screenshot-overview.png)

---

## Features

- **100% Private & Local-First**
  - All data stays exclusively on your device (`localStorage`).
  - Zero backend servers, zero tracking, zero analytics, zero external font requests (`referrer="no-referrer"`).
  - Optional **Passcode Lock** stored locally as a SHA-256 hash.
- **Solo & Family Household Profiles**
  - Use **Solo Mode** for personal tracking or **Family / Household Mode** for couples and families (e.g., *You & Wife*, joint accounts + individual accounts).
  - Global `All | Joint | Member` scope filter across Overview, Bank Accounts, Debts, and Bills & Forecast.
- **Bank Accounts, Direct Read-Only Connect & CSV Import**
  - Track Checking, High-Yield Savings, Physical Cash, Investments, and Credit Cards using masked last 4 digits only—never passwords or routing numbers.
  - **Direct Read-Only Sync (SimpleFIN Bridge):** connect 10,000+ US/Canadian banks via the open read-only **SimpleFIN** protocol (`GET`-only — can pull balances & transactions, **cannot move money or change accounts**). Optional local-only CORS relay script included at `scripts/simplefin-proxy.ps1`.
  - **Private CSV Statement Import:** drop any bank `.csv` statement (`Date, Description, Amount` or `Debit/Credit`) locally with automatic merchant categorization straight into Weekly Check-Ins.
- **Phone & Other PC Sync (End-to-End Encrypted)**
  - Sync seamlessly across phones and other computers using **AES-256-GCM + PBKDF2 (250k iterations)** encryption — zero TrackCash cloud servers.
  - Supports **Encrypted `.tcsync` File** (works with iCloud Drive, Google Drive, OneDrive, Dropbox, AirDrop), **Copy/Paste Encrypted Sync Code**, or your own **Private WebDAV / HTTPS Endpoint**, with **Smart Merge** or **Replace** modes.
- **Weekly Check-In & Visual Money Flow**
  - Step-by-step weekly entry for income, essentials, debt payments (auto-sync option), lifestyle spending, and savings—with itemized sub-entries (`+ item`).
  - Interactive pure-SVG **Where Your Money Goes** Sankey diagram, **Weekly Income vs. Outflows** bar/line chart, and **Spending Breakdown** donut chart (zero chart library dependencies).
- **Bank vs. Personal (0% No Interest) Debts & Payoff Simulator**
  - **Debt Checklist Wizard** across 10 debt categories.
  - Separate **Bank / Lender (APR %)**, **Personal (locked 0% no interest)**, and **0% Promo / BNPL** plans.
  - Compare **Avalanche** vs. **Snowball** payoff strategies with an extra monthly payment slider and SVG projection curve.
- **Subscriptions, Google Calendar & 6-Month Cash Predictor**
  - Manage recurring bills (weekly, bi-weekly, monthly, quarterly, yearly) with active/paused toggles and a 30-day upcoming timeline.
  - One-click **+ GCal** recurring Google Calendar links (`RRULE`) and bulk **`.ics` export** with 2-day reminders.
  - **6-Month Spending & Cash Predictor** chart combining recurring bills, debt payments, and editable flexible monthly budgets.
- **Save & Reduce Coach**
  - Dynamically analyzes spending, bank APY, and high-APR debt to estimate monthly savings, annual interest drain, and 10-year invested value.
  - Includes a **Financial Freedom Swap Library** with generic Google Search links (your personal numbers are never sent).
- **Cross-Platform Packaging**
  - Works immediately in any browser, as an **Offline PWA**, as a **~3 MB native Windows `.exe` (Tauri v2)**, and as an **Apple App Store iOS package (Capacitor)**.

---

## Quick Start

### 1. Run in Browser / Offline PWA
Clone the repo and open `index.html` directly, or serve it locally:
```bash
# Any static server works — example with Python or VS Code Live Server
python -m http.server 8765
```
Then open `http://localhost:8765/`. Install as an app via your browser's **Install** or **Add to Home Screen** button.

### 2. Build Native Windows `.exe` (Tauri v2)
Requires Rust + Visual Studio C++ Build Tools (WebView2 is built into Windows 10/11).
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/sync-web.ps1
cargo build --release --manifest-path src-tauri/Cargo.toml
```
Output: `src-tauri/target/release/trackcash.exe`

### 3. Build for Apple App Store (iOS via Capacitor)
See [PACKAGING.md](PACKAGING.md) for both **GitHub Actions macOS CI** and local Xcode steps.

---

## Project Structure

```text
├── index.html                    # App shell, views, modals & PWA registration
├── styles.css                    # Money-green design system & responsive layouts
├── data.js                       # Debt/expense catalogs, swaps, ICS/GCal & sample data
├── charts.js                     # Pure SVG interactive charts (Sankey, Trend, Donut, Payoff, Forecast)
├── app.js                        # Local state, privacy lock, CSV parser, savings coach & UI logic
├── manifest.json / sw.js         # Offline PWA manifest & network-first service worker
├── icons/                        # SVG, PNG (180–1024) & multi-res Windows ICO
├── scripts/                      # PowerShell icon generator & dist sync scripts
├── src-tauri/                    # Tauri v2 Windows desktop app project
├── capacitor.config.json         # Capacitor config for iOS / Android stores
├── .github/workflows/            # Automated Windows EXE & iOS archive CI workflows
└── PACKAGING.md                  # Full desktop & App Store release guide
```

---

## Privacy Commitment

TrackCash is designed to stay **100% private**:
- **Do not** open PRs adding third-party analytics, telemetry, remote fonts, ad scripts, or cloud bank-login proxies.
- External links (`Google Search` swaps and `+ GCal` reminders) only fire when a user explicitly clicks them, and never include account balances or sensitive numbers.
- Please never commit real financial CSV/JSON/ICS exports (protected via `.gitignore`).

---

## Contributing & License

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), and [SECURITY.md](SECURITY.md) before opening a pull request.

Released under the **MIT License** — see [LICENSE](LICENSE).
