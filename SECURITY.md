# Security & Privacy Policy

## Privacy Architecture
TrackCash is designed to keep sensitive financial information strictly **on the user's device**:
- All state is stored locally in `localStorage` (`trackcash_private_v1`).
- Optional app passcode locks are hashed locally with SHA-256 via Web Crypto (`crypto.subtle.digest`)—plaintext passcodes are never stored.
- No telemetry, external fonts, ad scripts, or remote backend servers are used.
- Bank statement `.csv` parsing runs 100% locally in the browser.
- External `Google Search` and `Google Calendar` links are plain `<a>` links opened only on explicit user click (`rel="noopener noreferrer"` and `referrer="no-referrer"`).

## Reporting a Vulnerability
If you discover a security or privacy vulnerability (for example, an XSS issue in CSV/import parsing, a CSP weakness in `src-tauri/tauri.conf.json`, or unintended outbound network activity):
1. **Please do not post exploit details or sensitive data in a public issue.**
2. Use GitHub's **Security Advisories → Report a vulnerability** tab (once enabled on the repository) or contact the repository maintainer privately.
3. Include minimal reproduction steps using **synthetic/fake data only**.

## Note on Browser Storage
Because TrackCash runs client-side with zero server, clearing browser site data deletes local data unless you export a backup via **Data & Privacy → Export JSON**.
