# Security & Privacy Policy

## Privacy Architecture
TrackCash is designed to keep sensitive financial information strictly **on the user's device**:
- All state is stored locally in `localStorage` (`trackcash_private_v1`).
- Optional app passcode locks are hashed locally with SHA-256 via Web Crypto (`crypto.subtle.digest`)—plaintext passcodes are never stored.
- Optional **Direct Read-Only Bank Sync** uses the open **SimpleFIN Bridge** protocol with **strictly `GET` requests** (blocked in code from sending write/transfer requests; `POST` is permitted solely for the one-time `/claim/` token exchange). Device-specific Access URLs are excluded from sync exports.
- **Phone & Other PC Sync** encrypts payloads client-side with **AES-256-GCM** (key derived via **PBKDF2-SHA256**, 250,000 iterations, random 16-byte salt & 12-byte IV) before export or WebDAV upload.
- No telemetry, external fonts, ad scripts, or TrackCash backend servers are used.
- Bank statement `.csv` parsing runs 100% locally in the browser.
- External `Google Search` and `Google Calendar` links are plain `<a>` links opened only on explicit user click (`rel="noopener noreferrer"` and `referrer="no-referrer"`).

## Reporting a Vulnerability
If you discover a security or privacy vulnerability (for example, an XSS issue in CSV/import parsing, a CSP weakness in `src-tauri/tauri.conf.json`, or unintended outbound network activity):
1. **Please do not post exploit details or sensitive data in a public issue.**
2. Use GitHub's **Security Advisories → Report a vulnerability** tab (once enabled on the repository) or contact the repository maintainer privately.
3. Include minimal reproduction steps using **synthetic/fake data only**.

## Note on Browser Storage
Because TrackCash runs client-side with zero server, clearing browser site data deletes local data unless you export a backup via **Data & Privacy → Export JSON**.
