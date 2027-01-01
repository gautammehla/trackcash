/**
 * ============================================================================
 * TrackCash — Free Personal Google Drive & Gmail Bank Server
 * ============================================================================
 * Runs 100% inside YOUR OWN free Google account.
 *   - Cost: $0 forever (zero subscriptions, zero third-party servers)
 *   - Privacy: Sync data is AES-256-GCM encrypted by TrackCash BEFORE upload.
 *              Bank alert parsing runs strictly read-only on your own Gmail.
 *   - Security: Every request requires your personal SYNC_SECRET key.
 *
 * SETUP (takes ~2 minutes):
 *   1. Go to https://script.google.com/ and click "New project".
 *   2. Paste this ENTIRE file into Code.gs (replace everything there).
 *   3. Change SYNC_SECRET below to your own random secret phrase (12+ chars).
 *   4. Click "Deploy" -> "New deployment" -> Type: "Web app"
 *        - Execute as: Me
 *        - Who has access: Anyone (required so TrackCash can reach your URL;
 *          protected by your SYNC_SECRET key!)
 *   5. Authorize Gmail (read-only) & Drive permissions, then copy the Web App URL
 *      into TrackCash -> Sync -> Google Drive Server (and Money -> Connect Bank).
 *   6. (Optional) Select "setupAutoHourlyScan" at the top and click "Run"
 *      so bank alerts refresh automatically every hour!
 * ============================================================================
 */

const CONFIG = {
  // CHANGE THIS to your own private secret key (keep it only in TrackCash):
  SYNC_SECRET: 'CHANGE_ME_TO_A_STRONG_SECRET_KEY',

  // Private folder created inside your own Google Drive:
  DRIVE_FOLDER_NAME: 'TrackCash Private',
  SYNC_FILE_NAME: 'TrackCash-Sync.tcsync',
  BANK_CACHE_FILE_NAME: 'TrackCash-BankData.json',

  // How many days of Gmail bank/card alerts & statements to scan:
  SCAN_DAYS: 35,
  MAX_THREADS: 80,
};

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function isAuthorized(key) {
  if (!CONFIG.SYNC_SECRET || CONFIG.SYNC_SECRET === 'CHANGE_ME_TO_A_STRONG_SECRET_KEY') {
    return false;
  }
  return String(key || '').trim() === CONFIG.SYNC_SECRET;
}

function getOrCreateFolder() {
  const existing = DriveApp.getFoldersByName(CONFIG.DRIVE_FOLDER_NAME);
  if (existing.hasNext()) return existing.next();
  return DriveApp.createFolder(CONFIG.DRIVE_FOLDER_NAME);
}

function writeFileInFolder(folder, name, content, mimeType) {
  const files = folder.getFilesByName(name);
  if (files.hasNext()) {
    const file = files.next();
    file.setContent(content);
    return file;
  }
  return folder.createFile(name, content, mimeType || MimeType.PLAIN_TEXT);
}

function readFileInFolder(folder, name) {
  const files = folder.getFilesByName(name);
  if (!files.hasNext()) return null;
  return files.next().getBlob().getDataAsString();
}

/**
 * HTTP GET handler:
 *   ?action=ping&key=...           -> Health check
 *   ?action=pull_sync&key=...      -> Returns encrypted TrackCash-Sync.tcsync
 *   ?action=pull_bank_data&key=... -> Scans Gmail (or cache) & returns accounts,
 *                                     credit cards, balances, due dates, minimums & txns
 */
function doGet(e) {
  const params = (e && e.parameter) || {};
  if (!isAuthorized(params.key)) {
    return jsonResponse({ ok: false, error: 'Unauthorized: check SYNC_SECRET key in Apps Script and TrackCash.' });
  }

  const action = String(params.action || 'ping');
  const folder = getOrCreateFolder();

  if (action === 'ping') {
    return jsonResponse({ ok: true, service: 'TrackCash Google Drive Server', updatedAt: new Date().toISOString() });
  }

  if (action === 'pull_sync') {
    const raw = readFileInFolder(folder, CONFIG.SYNC_FILE_NAME);
    if (!raw) {
      return jsonResponse({ ok: false, error: 'No sync snapshot saved on Google Drive yet. Push from one device first.' });
    }
    return jsonResponse({ ok: true, envelope: JSON.parse(raw) });
  }

  if (action === 'pull_bank_data') {
    const forceScan = params.refresh !== '0';
    let payload = null;
    if (!forceScan) {
      const cached = readFileInFolder(folder, CONFIG.BANK_CACHE_FILE_NAME);
      if (cached) payload = JSON.parse(cached);
    }
    if (!payload) {
      payload = scanGmailForBankData();
      writeFileInFolder(folder, CONFIG.BANK_CACHE_FILE_NAME, JSON.stringify(payload), MimeType.PLAIN_TEXT);
    }
    return jsonResponse({ ok: true, ...payload });
  }

  return jsonResponse({ ok: false, error: 'Unknown action: ' + action });
}

/**
 * HTTP POST handler:
 *   Body JSON: { action: "push_sync", key: "...", envelope: {...} }
 *   Note: Envelope is already AES-256-GCM encrypted by TrackCash!
 */
function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!isAuthorized(body.key)) {
      return jsonResponse({ ok: false, error: 'Unauthorized: check SYNC_SECRET key.' });
    }

    if (body.action === 'push_sync') {
      if (!body.envelope || body.envelope.format !== 'trackcash-e2ee-v1') {
        return jsonResponse({ ok: false, error: 'Expected an encrypted trackcash-e2ee-v1 envelope.' });
      }
      const folder = getOrCreateFolder();
      writeFileInFolder(folder, CONFIG.SYNC_FILE_NAME, JSON.stringify(body.envelope), MimeType.PLAIN_TEXT);
      return jsonResponse({ ok: true, savedAt: new Date().toISOString() });
    }

    return jsonResponse({ ok: false, error: 'Unknown POST action.' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err.message || err) });
  }
}

/**
 * Optional: Run this function once manually inside Apps Script Editor
 * to automatically refresh bank/card data into Drive every hour.
 */
function setupAutoHourlyScan() {
  ScriptApp.getProjectTriggers().forEach((t) => {
    if (t.getHandlerFunction() === 'hourlyBankScan') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('hourlyBankScan').timeBased().everyHours(1).create();
  hourlyBankScan();
}

function hourlyBankScan() {
  const folder = getOrCreateFolder();
  const payload = scanGmailForBankData();
  writeFileInFolder(folder, CONFIG.BANK_CACHE_FILE_NAME, JSON.stringify(payload), MimeType.PLAIN_TEXT);
}

/**
 * Read-only Gmail bank, credit card, debt, due date, minimum payment & transaction parser.
 * Searches ONLY financial alert & statement emails — never modifies or deletes emails.
 */
function scanGmailForBankData() {
  const query = `newer_than:${CONFIG.SCAN_DAYS}d ("statement is ready" OR "statement available" OR "payment due" OR "minimum payment" OR "available balance" OR "current balance" OR "transaction alert" OR "made a purchase" OR "direct deposit" OR "you spent" OR "charge of")`;
  const threads = GmailApp.search(query, 0, CONFIG.MAX_THREADS);

  const accountsMap = {};
  const debtsMap = {};
  const transactions = [];

  threads.forEach((thread) => {
    const msgs = thread.getMessages();
    const msg = msgs[msgs.length - 1];
    const subject = msg.getSubject() || '';
    const from = msg.getFrom() || '';
    const dateISO = Utilities.formatDate(msg.getDate(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    const plain = (msg.getPlainBody() || '').replace(/\s+/g, ' ').slice(0, 6000);
    const combined = `${subject} ${plain}`;

    const bank = detectBankName(from, combined);
    const last4 = detectLast4(combined);
    const keyBase = `${bank.toLowerCase().replace(/[^a-z0-9]/g, '')}_${last4 || 'main'}`;

    // 1. Detect Credit Card / Loan Statement & Debt (balance, minimum payment, due date)
    const isStatementOrDebt = /statement|minimum payment|payment due|amount due|total balance due|credit card|auto loan|student loan|mortgage|personal loan/i.test(combined);
    if (isStatementOrDebt) {
      const balance = extractMoney(combined, /(?:new|current|statement|total|outstanding|loan)\s*balance[^$]{0,30}\$\s*([0-9,]+\.[0-9]{2}|[0-9,]+)/i);
      const minimum = extractMoney(combined, /minimum\s*(?:payment|amount)?\s*(?:due)?[^$]{0,30}\$\s*([0-9,]+\.[0-9]{2}|[0-9,]+)/i);
      const dueDateRaw = extractDueDate(combined);

      if (balance !== null || minimum !== null || dueDateRaw) {
        const isBankAcct = /checking|savings|available balance/i.test(subject) && !/card|credit|loan|minimum/i.test(combined);
        if (isBankAcct && balance !== null) {
          accountsMap[keyBase] = {
            institution: bank,
            name: /saving/i.test(combined) ? `${bank} Savings` : `${bank} Checking`,
            type: /saving/i.test(combined) ? 'savings' : 'checking',
            last4,
            balance,
            updatedAt: dateISO,
          };
        } else {
          const prev = debtsMap[keyBase] || {};
          debtsMap[keyBase] = {
            institution: bank,
            name: `${bank} ${detectDebtLabel(combined)}${last4 ? ` ••${last4}` : ''}`,
            category: detectDebtCategory(combined),
            debtKind: /0%\s*(?:apr|promo)|afterpay|klarna|affirm|medical|dental/i.test(combined) ? 'promo' : 'bank',
            last4,
            balance: balance !== null ? balance : (prev.balance || 0),
            minimum: minimum !== null ? minimum : (prev.minimum || 0),
            dueDay: dueDateRaw ? parseDueDay(dueDateRaw) : (prev.dueDay || null),
            dueDate: dueDateRaw || prev.dueDate || '',
            updatedAt: dateISO,
          };
        }
      }
    }

    // 2. Detect Checking / Savings Balance Alert
    const availBal = extractMoney(combined, /available\s*balance[^$]{0,25}\$\s*([0-9,]+\.[0-9]{2}|[0-9,]+)/i);
    if (availBal !== null && !/credit\s*(?:available|limit)/i.test(combined)) {
      accountsMap[keyBase] = {
        institution: bank,
        name: /saving/i.test(combined) ? `${bank} Savings` : `${bank} Checking`,
        type: /saving/i.test(combined) ? 'savings' : 'checking',
        last4,
        balance: availBal,
        updatedAt: dateISO,
      };
    }

    // 3. Detect Purchase / Deposit Transactions
    const txPurchase = combined.match(/(?:purchase|charge|spent|transaction|debit|payment)[^$]{0,40}\$\s*([0-9,]+\.[0-9]{2})\s*(?:at|to|from)?\s*([A-Za-z0-9 &'*._-]{2,38})/i);
    if (txPurchase && !/minimum payment|statement|payment due/i.test(subject)) {
      const amt = Number(txPurchase[1].replace(/,/g, ''));
      const isDeposit = /direct deposit|received|credited|payroll|refund/i.test(combined);
      if (amt > 0 && amt < 50000) {
        transactions.push({
          date: dateISO,
          desc: `${txPurchase[2].trim()} (${bank}${last4 ? ` ••${last4}` : ''})`.slice(0, 60),
          amount: amt,
          type: isDeposit ? 'income' : 'expense',
        });
      }
    }
  });

  return {
    updatedAt: new Date().toISOString(),
    scannedThreads: threads.length,
    accounts: Object.values(accountsMap),
    debts: Object.values(debtsMap),
    transactions: transactions.slice(0, 100),
  };
}

function detectBankName(from, text) {
  const s = `${from} ${text}`.toLowerCase();
  const banks = [
    ['chase', 'Chase'], ['bank of america', 'Bank of America'], ['bofa', 'Bank of America'],
    ['capital one', 'Capital One'], ['citi', 'Citi'], ['american express', 'American Express'],
    ['amex', 'American Express'], ['discover', 'Discover'], ['wells fargo', 'Wells Fargo'],
    ['ally', 'Ally Bank'], ['sofi', 'SoFi'], ['us bank', 'U.S. Bank'],
    ['navy federal', 'Navy Federal'], ['pnc', 'PNC'], ['td bank', 'TD Bank'],
    ['fidelity', 'Fidelity'], ['charles schwab', 'Schwab'], ['affirm', 'Affirm'],
    ['klarna', 'Klarna'], ['sallie mae', 'Sallie Mae'], ['nelnet', 'Nelnet'],
    ['barclays', 'Barclays'], ['apple card', 'Apple Card'],
  ];
  for (const [needle, label] of banks) {
    if (s.includes(needle)) return label;
  }
  const m = String(from).match(/"?([A-Za-z0-9 &]{2,24})"?\s*</);
  return m ? m[1].trim() : 'Bank';
}

function detectLast4(text) {
  const m = text.match(/(?:ending\s*(?:in)?|account|card|\*{2,4}|x{2,4})\s*([0-9]{4})\b/i);
  return m ? m[1] : '';
}

function detectDebtCategory(text) {
  if (/auto loan|vehicle|car loan/i.test(text)) return 'auto_loan';
  if (/student loan|nelnet|mohela|sallie mae|navient/i.test(text)) return 'student_loan';
  if (/mortgage|home loan|heloc/i.test(text)) return 'mortgage';
  if (/affirm|klarna|afterpay|pay in 4/i.test(text)) return 'bnpl';
  if (/medical|dental|hospital/i.test(text)) return 'medical';
  if (/personal loan|installment/i.test(text)) return 'personal_loan';
  return 'credit_card';
}

function detectDebtLabel(text) {
  if (/auto loan|vehicle|car loan/i.test(text)) return 'Auto Loan';
  if (/student loan/i.test(text)) return 'Student Loan';
  if (/mortgage/i.test(text)) return 'Mortgage';
  if (/affirm|klarna|afterpay/i.test(text)) return 'BNPL Plan';
  if (/medical|dental/i.test(text)) return 'Medical Plan';
  if (/personal loan/i.test(text)) return 'Loan';
  return 'Credit Card';
}

function extractMoney(text, regex) {
  const m = text.match(regex);
  if (!m) return null;
  const val = Number(m[1].replace(/,/g, ''));
  return Number.isFinite(val) ? val : null;
}

function extractDueDate(text) {
  const m = text.match(/(?:payment\s*due|due\s*date|due\s*on|pay\s*by)[^A-Za-z0-9]{0,18}((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+[0-9]{1,2}(?:,?\s*[0-9]{4})?|[0-9]{1,2}\/[0-9]{1,2}(?:\/[0-9]{2,4})?)/i);
  return m ? m[1].trim() : '';
}

function parseDueDay(rawDate) {
  const numSlash = rawDate.match(/[0-9]{1,2}\/([0-9]{1,2})/);
  if (numSlash) return Math.min(31, Math.max(1, Number(numSlash[1])));
  const monthDay = rawDate.match(/[A-Za-z]+\.?\s+([0-9]{1,2})/);
  if (monthDay) return Math.min(31, Math.max(1, Number(monthDay[1])));
  return null;
}
