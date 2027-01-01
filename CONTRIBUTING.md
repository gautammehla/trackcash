# Contributing to TrackCash

Thank you for helping improve TrackCash! This project exists to give individuals and families a **100% private, zero-tracker, local-first** way to understand their money.

## Core Principles (Please Preserve!)
1. **Local-first privacy:** No analytics, telemetry, remote fonts, tracking pixels, or cloud servers.
2. **Zero build friction:** Keep the core web app in clean HTML/CSS/vanilla JS with pure SVG charts so anyone can run `index.html` offline immediately.
3. **Never ask for sensitive bank secrets:** No passwords, routing numbers, or full account numbers.
4. **Cross-platform ready:** Any web change should keep `src-tauri/` (Windows) and `dist/` (Capacitor iOS/Android) compatible.

## Making a Change
1. Fork the repository and create a branch:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Make your edits in `index.html`, `styles.css`, `data.js`, `charts.js`, or `app.js`.
3. If you modified cached assets and changed behavior significantly, bump `CACHE_NAME` in `sw.js`.
4. Test locally in a browser with **zero console errors**, checking:
   - Overview Dashboard (`All`, `Joint`, member filters & timeframe toggles)
   - Bank Accounts CRUD & CSV statement import
   - Weekly Check-In save/edit/delete
   - Debts (`Bank`, `Personal 0%`, `0% Promo`) & Payoff Simulator
   - Bills & Forecast (`+ GCal`, `.ics` export & monthly targets)
   - Save & Reduce coach
   - Data & Privacy passcode lock/unlock
5. Sync `dist/` (optional for verifying Tauri builds):
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/sync-web.ps1
   ```
6. Open a clear Pull Request using the PR template!

## Reporting Bugs
Please open an issue using the Bug Report template. **Never attach real bank statements or personal financial backups**—use made-up example rows instead.
