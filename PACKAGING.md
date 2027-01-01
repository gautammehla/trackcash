# TrackCash Packaging Guide — Windows `.exe` & Apple App Store

TrackCash ships from **one 100% private web codebase** into:
1. **Standalone Windows `.exe`** via **Tauri v2** (Rust + WebView2, ~5 MB, zero cloud tracking)
2. **Apple App Store (iOS)** via **Capacitor** (wraps `dist/` into a native Xcode project)
3. **Installable Offline PWA** via `manifest.json` + `sw.js`

---

## 1. Windows `.exe` (Tauri v2)

All Tauri config files live in `src-tauri/` with icons already generated in `src-tauri/icons/`.

### Local Build (Windows PC with Rust + VS 2022 Build Tools)
```powershell
# 1. Copy web assets into dist/
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/sync-web.ps1

# 2. Build standalone release EXE
cd src-tauri
cargo build --release
```
Output executable:
```
src-tauri/target/release/trackcash.exe
```

### Full MSI / NSIS Installer Build (Optional)
```powershell
cargo install tauri-cli --version "^2" --locked
cargo tauri build --bundles msi,nsis
```
Or push a git tag (`v1.0.0`) to run `.github/workflows/build-windows-exe.yml` automatically.

---

## 2. Apple App Store (iOS via Capacitor)

Apple requires **macOS + Xcode** (or a cloud macOS runner) and a paid **Apple Developer Program** membership ($99/year) to sign and submit apps to TestFlight / the App Store.

### Option A — Automated Cloud Build (No Mac Required for First Build)
1. Push this repository to GitHub.
2. Go to **Actions → Build iOS App Store Package (Capacitor) → Run workflow**.
3. Download the compiled `TrackCash.xcarchive` artifact (add your Apple signing certificate/provisioning secrets or Codemagic/Xcode Cloud to submit to TestFlight).

### Option B — Build on a Mac with Xcode
```bash
# 1. Install Node.js LTS, then install Capacitor deps
npm install

# 2. Copy TrackCash web files into dist/
mkdir -p dist
cp index.html styles.css data.js charts.js app.js manifest.json sw.js dist/
cp -r icons dist/icons

# 3. Generate native iOS Xcode project & sync
npx cap add ios
npx cap sync ios

# 4. Copy master 1024x1024 opaque App Store icon
cp icons/icon-1024.png ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png

# 5. Open in Xcode, choose your Apple Developer Team, and Archive for App Store Connect
npx cap open ios
```

### App Store Review Privacy Checklist
- **Privacy Nutrition Label:** *Data Not Collected* (TrackCash stores all data locally on-device with zero servers, zero analytics, and zero trackers).
- **App Bundle ID:** `com.trackcash.private` (edit in `capacitor.config.json` & `src-tauri/tauri.conf.json` if desired).
- **App Icon:** `icons/icon-1024.png` (1024×1024, RGB opaque, no transparency — already meets Apple's requirement).

---

## 3. Installable Offline PWA (Instant on Phone & Desktop)
Serve TrackCash over HTTPS (or `http://localhost:8765/`):
- **Chrome / Edge (Windows/Android):** Click the **Install** icon in the address bar.
- **Safari (iPhone/iPad):** Tap **Share → Add to Home Screen**.

---

## Regenerating Icons
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/generate-icons.ps1
```
