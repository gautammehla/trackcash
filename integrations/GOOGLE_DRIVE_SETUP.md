# Free Google Drive & Gmail Bank Server Setup ($0 Forever)

Turn your **own free Google account** into a private TrackCash server that:
1. **Syncs your phone, laptop, and spouse's device** via an **AES-256-GCM encrypted** file in your Google Drive.
2. **Pulls bank accounts, credit card balances, due dates, minimum payments, and recent transactions** directly from your bank's free email alerts & statement emails in Gmail — **strictly read-only, $0 forever**.

---

## Step 1 — Turn On Free Bank & Card Email Alerts
In each bank / credit card app (Chase, Bank of America, Capital One, Amex, Citi, Discover, Wells Fargo, Ally, SoFi, etc.), enable:
- **Statement Ready / Statement Available** emails (gives balance, due date & minimum payment!)
- **Payment Due Reminder** emails
- **Transaction / Purchase / Direct Deposit** alerts
- **Daily / Weekly Balance** alerts (for checking & savings!)

## Step 2 — Deploy Your Free Google Drive Server (~2 minutes)
1. Go to [script.google.com](https://script.google.com/) and click **New project**.
2. Open [`google-drive-server.gs`](google-drive-server.gs), copy everything, and paste it into `Code.gs`.
3. Change `SYNC_SECRET` at the top to your own random secret phrase (12+ characters).
4. Click **Deploy → New deployment**:
   - **Select type:** `Web app`
   - **Execute as:** `Me`
   - **Who has access:** `Anyone` *(required so TrackCash on your phone & PC can reach your URL; blocked without your `SYNC_SECRET`!)*
5. Approve Google's permission prompt (your own script reading your own Gmail/Drive — never sent anywhere else).
6. Copy the **Web App URL** (ends with `/exec`).

## Step 3 — Paste Into TrackCash
- **Sync:** Click **Sync → Google Drive Server (Free)**, paste your Web App URL + Secret Key, and tap **Send to Google Drive ↑** or **Get From Google Drive ↓**.
- **Bank & Debt Auto-Grab:** Click **Money → Bank Accounts → Connect Bank (View-Only)** and tap **Pull Accounts, Cards, Due Dates & Transactions**.

## Step 4 — Optional Hourly Auto-Scan
Inside Apps Script Editor, select **`setupAutoHourlyScan`** in the top dropdown and click **Run** once. Your Drive cache updates every hour automatically for **$0**!

---

## Privacy Note
- Your sync file (`TrackCash Private/TrackCash-Sync.tcsync`) is encrypted **inside TrackCash** using **AES-256-GCM** before leaving your device — Google cannot read your saved ledger.
- Your Apps Script runs solely inside your own Google account. TrackCash's developers have zero access to your URL, key, Gmail, or Drive.
- Always remember: email parsing captures whatever data your bank includes in alert/statement emails. For any bank that hides dollar amounts in emails, use the free **Import CSV** option inside **Money → Bank Accounts**.
