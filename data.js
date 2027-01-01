/* ================================================================
   TRACKCASH — Categories, Bank Accounts, Debt Catalog, Swaps & Helpers
   100% Local-Only · Zero External Requests
   ================================================================ */

const DEBT_KINDS = {
  bank: { id: 'bank', label: 'Bank / Lender', badge: 'pill-red', short: 'Bank' },
  personal: { id: 'personal', label: 'Personal (0% No Interest)', badge: 'pill-green', short: 'Personal · 0%' },
  promo: { id: 'promo', label: '0% Promo Plan', badge: 'pill-gold', short: '0% Promo' },
};

const ACCOUNT_TYPES = {
  checking: { id: 'checking', label: 'Checking Account', liquid: true, badge: 'pill-blue' },
  savings: { id: 'savings', label: 'High-Yield / Savings', liquid: true, badge: 'pill-green' },
  cash: { id: 'cash', label: 'Physical Cash / Wallet', liquid: true, badge: 'pill-green' },
  investment: { id: 'investment', label: 'Brokerage / Investment', liquid: false, badge: 'pill-gold' },
  credit: { id: 'credit', label: 'Credit Card (Tracking)', liquid: false, badge: 'pill-neutral' },
};

const DEBT_CATEGORIES = [
  {
    id: 'credit_card',
    label: 'Credit Cards',
    examples: 'Visa, Mastercard, Amex, retail/store cards, balance transfers',
    defaultKind: 'bank',
    defaultApr: 22.99,
    color: '#B84A39',
  },
  {
    id: 'auto_loan',
    label: 'Auto & Vehicle Loans',
    examples: 'Car loan, truck, motorcycle, RV, boat, lease buyout',
    defaultKind: 'bank',
    defaultApr: 6.75,
    color: '#2F6690',
  },
  {
    id: 'student_loan',
    label: 'Student Loans',
    examples: 'Federal subsidized/unsubsidized, PLUS, private student loans',
    defaultKind: 'bank',
    defaultApr: 5.5,
    color: '#5C54A4',
  },
  {
    id: 'mortgage',
    label: 'Mortgage & Home Equity',
    examples: 'Primary home loan, HELOC, second mortgage, condo loan',
    defaultKind: 'bank',
    defaultApr: 6.25,
    color: '#0B3D2E',
  },
  {
    id: 'personal_loan',
    label: 'Personal Bank / Installment Loans',
    examples: 'Bank/credit union loan, consolidation loan, online lenders',
    defaultKind: 'bank',
    defaultApr: 11.9,
    color: '#A77A12',
  },
  {
    id: 'family_personal',
    label: 'Family, Friends & Personal IOUs',
    examples: 'Interest-free loans from parents, relatives, friends, roommates',
    defaultKind: 'personal',
    defaultApr: 0,
    color: '#1B7A54',
  },
  {
    id: 'medical',
    label: 'Medical & Healthcare Debt',
    examples: 'Hospital bills, dental financing, interest-free payment plans',
    defaultKind: 'promo',
    defaultApr: 0,
    color: '#2A7B76',
  },
  {
    id: 'bnpl',
    label: 'Buy Now, Pay Later (BNPL)',
    examples: 'Affirm, Klarna, Afterpay, PayPal Pay in 4',
    defaultKind: 'promo',
    defaultApr: 0,
    color: '#C98A2C',
  },
  {
    id: 'tax_gov',
    label: 'Tax & Government Debt',
    examples: 'IRS payment plan, state back taxes, municipal fees',
    defaultKind: 'bank',
    defaultApr: 7.0,
    color: '#6E5A4B',
  },
  {
    id: 'other_financing',
    label: 'Furniture, Business & Other',
    examples: '0% appliance/furniture plans, equipment loans, misc',
    defaultKind: 'promo',
    defaultApr: 0,
    color: '#5B6E7D',
  },
];

const EXPENSE_GROUPS = {
  essentials: [
    { id: 'housing', label: 'Housing & Rent', hint: 'Rent, HOA, property tax', color: '#0B3D2E', icon: 'H' },
    { id: 'utilities', label: 'Utilities & Internet', hint: 'Electric, water, gas, Wi-Fi', color: '#1F5E78', icon: 'U' },
    { id: 'groceries', label: 'Groceries', hint: 'Supermarket & household staples', color: '#1B7A54', icon: 'G' },
    { id: 'transport', label: 'Transportation & Gas', hint: 'Fuel, transit, parking, maintenance', color: '#2F6690', icon: 'T' },
    { id: 'insurance', label: 'Insurance', hint: 'Auto, renters, health, life', color: '#3F7D6A', icon: 'I' },
    { id: 'healthcare', label: 'Health & Pharmacy', hint: 'Copays, meds, dental, vision', color: '#2A7B76', icon: 'M' },
    { id: 'phone', label: 'Phone Plan', hint: 'Mobile carrier & device fee', color: '#4E7A5D', icon: 'P' },
  ],
  lifestyle: [
    { id: 'dining', label: 'Dining & Takeout', hint: 'Restaurants, coffee, delivery apps', color: '#C98A2C', icon: 'D' },
    { id: 'subscriptions', label: 'Subscriptions', hint: 'Streaming, apps, gym, memberships', color: '#7D638A', icon: 'S' },
    { id: 'shopping', label: 'Shopping & Retail', hint: 'Clothes, Amazon, home goods', color: '#B85C3A', icon: 'R' },
    { id: 'entertainment', label: 'Entertainment & Social', hint: 'Events, hobbies, nights out', color: '#A77A12', icon: 'E' },
    { id: 'personal_care', label: 'Personal Care', hint: 'Haircut, skincare, wellness', color: '#5E8C73', icon: 'C' },
    { id: 'travel_misc', label: 'Travel & Misc', hint: 'Gifts, trips, unexpected costs', color: '#6F7D76', icon: 'V' },
  ],
  savings: [
    { id: 'emergency_fund', label: 'Emergency Fund', hint: 'High-yield cash reserve', color: '#156343', icon: 'E' },
    { id: 'retirement', label: 'Retirement (401k / IRA)', hint: 'Long-term tax-advantaged', color: '#0F4F3C', icon: 'R' },
    { id: 'investing', label: 'Brokerage / Investing', hint: 'Index funds, stocks, bonds', color: '#279468', icon: 'I' },
    { id: 'sinking_fund', label: 'Sinking Fund / Goal', hint: 'Vacation, car repair, house fund', color: '#49A078', icon: 'S' },
  ],
};

/* Curated Financial Freedom Swap Library (generic Google search queries only) */
const SWAP_LIBRARY = [
  {
    title: 'Swap Major Carrier → MVNO Phone Plan',
    desc: 'Prepaid carriers like Mint Mobile, Visible, and US Mobile use the same major cell towers for $15–$30/mo instead of $80–$120/mo.',
    est: 'Est. save $45–$85/mo',
    query: 'best prepaid MVNO phone plans unlimited data comparison 2027',
  },
  {
    title: 'Swap 0.05% Bank → High-Yield Savings (HYSA)',
    desc: 'Moving idle cash out of a traditional bank savings account into a no-fee FDIC-insured HYSA lets your emergency fund earn real interest.',
    est: 'Earn 10×–80× more interest',
    query: 'best high yield savings accounts no fees FDIC 2027',
  },
  {
    title: 'Re-Shop Auto & Renters Insurance',
    desc: 'Long-term customers often pay a “loyalty penalty.” Comparing independent quotes annually and checking a higher deductible can slash premiums.',
    est: 'Est. save $30–$100/mo',
    query: 'compare cheap auto insurance quotes save money annual switch',
  },
  {
    title: 'Replace High-APR Card → 0% Balance Transfer',
    desc: 'Moving high-interest bank card debt to a 12–21 month 0% APR card puts 100% of every payment toward principal (watch 3–5% transfer fee).',
    est: 'Save hundreds in interest',
    query: 'best 0 APR balance transfer credit cards low fee',
  },
  {
    title: 'Rotate Streaming & Audit Subscriptions',
    desc: 'Keep just one streaming platform active per month, binge what you want, and rotate. Cancel unused apps, software, and gym plans.',
    est: 'Est. save $25–$65/mo',
    query: 'how to audit and cancel unused subscriptions save money',
  },
  {
    title: 'Brand-Name Groceries → Store Brands + Pickup',
    desc: 'Generic pantry staples save 20–30%, and ordering curbside pickup cuts impulse buys and lets you price-compare before checking out.',
    est: 'Est. save $50–$150/mo',
    query: 'cheapest grocery stores store brand meal prep budget swaps',
  },
  {
    title: 'Negotiate Internet & Utility Bills',
    desc: 'Check competing fiber/5G home internet promos and ask your current provider for retention pricing or a lower-tier speed plan.',
    est: 'Est. save $20–$50/mo',
    query: 'cheap 5G home internet alternatives negotiate lower internet bill',
  },
  {
    title: 'Consolidate High-APR Bank Debt via Credit Union',
    desc: 'Fixed-rate consolidation loans at local credit unions often beat 20%+ card APRs and simplify multiple due dates into one payment.',
    est: 'Lower APR & single payment',
    query: 'best credit union debt consolidation loans low APR',
  },
  {
    title: 'Non-Profit Credit Counseling (DMP)',
    desc: 'NFCC-accredited non-profits can negotiate directly with banks to reduce credit card interest rates without taking out a new loan.',
    est: 'Structured interest relief',
    query: 'NFCC nonprofit debt management plan lower credit card interest',
  },
];

/* Smart merchant keyword rules for private local CSV statement import */
const CSV_MERCHANT_RULES = [
  { cat: 'groceries', words: ['trader joe', 'kroger', 'safeway', 'aldi', 'whole foods', 'publix', 'wegmans', 'sprouts', 'grocery', 'supermarket', 'costco', 'walmart'] },
  { cat: 'dining', words: ['starbucks', 'chipotle', 'panera', 'doordash', 'uber eats', 'grubhub', 'mcdonald', 'coffee', 'cafe', 'restaurant', 'pizza', 'sushi', 'taco', 'dunkin', 'bar '] },
  { cat: 'transport', words: ['shell', 'chevron', 'exxon', 'bp ', 'mobil', 'sunoco', 'gas', 'fuel', 'uber', 'lyft', 'parking', 'toll', 'metro', 'transit'] },
  { cat: 'utilities', words: ['electric', 'water', 'comcast', 'xfinity', 'spectrum', 'verizon fios', 'internet', 'utility', 'pg&e', 'coned', 'duke energy', 'at&t fiber'] },
  { cat: 'phone', words: ['verizon', 't-mobile', 'at&t wireless', 'mint mobile', 'visible', 'us mobile', 'cricket', 'wireless'] },
  { cat: 'insurance', words: ['geico', 'progressive', 'state farm', 'allstate', 'liberty mutual', 'lemonade', 'insurance', 'usaa'] },
  { cat: 'subscriptions', words: ['netflix', 'spotify', 'hulu', 'disney', 'max ', 'apple.com/bill', 'youtube', 'patreon', 'icloud', 'google one', 'gym', 'planet fitness', 'prime video', 'adobe', 'openai'] },
  { cat: 'housing', words: ['rent', 'apartment', 'property', 'hoa', 'mortgage', 'zillow', 'buildium', 'appfolio'] },
  { cat: 'healthcare', words: ['cvs', 'walgreens', 'pharmacy', 'clinic', 'hospital', 'dental', 'doctor', 'medical', 'optometr'] },
  { cat: 'shopping', words: ['amazon', 'target', 'best buy', 'ikea', 'nike', 'old navy', 'h&m', 'zara', 'home depot', 'lowes', 'etsy', 'ebay'] },
  { cat: 'entertainment', words: ['amc', 'regal', 'ticketmaster', 'steam', 'playstation', 'xbox', 'nintendo', 'concert', 'bowling'] },
  { cat: 'personal_care', words: ['salon', 'barber', 'sephora', 'ulta', 'spa', 'haircut'] },
];

function googleSearchUrl(query) {
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

/* Billing frequency helpers for Subscriptions & Monthly Predictor */
const BILL_FREQUENCIES = {
  weekly:    { id: 'weekly',    label: 'Weekly',    monthlyFactor: 4.3333, rrule: 'FREQ=WEEKLY',            daysStep: 7 },
  biweekly:  { id: 'biweekly',  label: 'Bi-weekly', monthlyFactor: 2.1667, rrule: 'FREQ=WEEKLY;INTERVAL=2', daysStep: 14 },
  monthly:   { id: 'monthly',   label: 'Monthly',   monthlyFactor: 1,      rrule: 'FREQ=MONTHLY',           monthsStep: 1 },
  quarterly: { id: 'quarterly', label: 'Quarterly', monthlyFactor: 1 / 3,  rrule: 'FREQ=MONTHLY;INTERVAL=3', monthsStep: 3 },
  yearly:    { id: 'yearly',    label: 'Yearly',    monthlyFactor: 1 / 12, rrule: 'FREQ=YEARLY',            monthsStep: 12 },
};

function getBillMonthlyAmount(bill) {
  const f = BILL_FREQUENCIES[bill?.frequency] || BILL_FREQUENCIES.monthly;
  return (Number(bill?.amount) || 0) * f.monthlyFactor;
}

function getNextOccurrenceISO(startISO, freqId) {
  if (!startISO) return toISODate(new Date());
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let d = parseISODate(startISO);
  const f = BILL_FREQUENCIES[freqId] || BILL_FREQUENCIES.monthly;
  let guard = 0;
  while (d < today && guard < 120) {
    if (f.daysStep) d.setDate(d.getDate() + f.daysStep);
    else d.setMonth(d.getMonth() + (f.monthsStep || 1));
    guard += 1;
  }
  return toISODate(d);
}

function toGCalDate(iso) {
  return String(iso).replaceAll('-', '');
}

function buildGoogleCalendarUrl(bill, ownerLabel) {
  const freq = BILL_FREQUENCIES[bill.frequency] || BILL_FREQUENCIES.monthly;
  const nextISO = getNextOccurrenceISO(bill.nextDate, bill.frequency);
  const endISO = addDaysISO(nextISO, 1);
  const title = `TrackCash Bill: ${bill.name} (${fmtMoneyExact(bill.amount)})`;
  const details = [
    `Recurring ${freq.label.toLowerCase()} bill tracked in TrackCash.`,
    `Owner / Paid by: ${ownerLabel}`,
    `Amount: ${fmtMoneyExact(bill.amount)}`,
    bill.note ? `Note: ${bill.note}` : '',
  ].filter(Boolean).join('\n');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${toGCalDate(nextISO)}/${toGCalDate(endISO)}`,
    recur: `RRULE:${freq.rrule}`,
    details,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(s) {
  return String(s || '')
    .replaceAll('\\', '\\\\')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,')
    .replaceAll('\n', '\\n');
}

function buildIcsCalendar(bills, getOwnerLabelFn) {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TrackCash//Private Subscriptions Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:TrackCash Bills & Subscriptions',
  ];

  bills.filter((b) => b.active !== false).forEach((b) => {
    const freq = BILL_FREQUENCIES[b.frequency] || BILL_FREQUENCIES.monthly;
    const nextISO = getNextOccurrenceISO(b.nextDate, b.frequency);
    const endISO = addDaysISO(nextISO, 1);
    const owner = getOwnerLabelFn(b.ownerId);
    const desc = `Recurring ${freq.label} bill | Owner: ${owner} | Amount: ${fmtMoneyExact(b.amount)}${b.note ? ` | ${b.note}` : ''}`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:${b.id}@trackcash.local`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;VALUE=DATE:${toGCalDate(nextISO)}`,
      `DTEND;VALUE=DATE:${toGCalDate(endISO)}`,
      `RRULE:${freq.rrule}`,
      `SUMMARY:${escapeIcsText(`Bill Due: ${b.name} (${fmtMoneyExact(b.amount)})`)}`,
      `DESCRIPTION:${escapeIcsText(desc)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:-P2D',
      `DESCRIPTION:${escapeIcsText(`Upcoming bill in 2 days: ${b.name} (${fmtMoneyExact(b.amount)})`)}`,
      'END:VALARM',
      'END:VEVENT'
    );
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

const DEFAULT_PLAN_CATEGORIES = [
  'groceries',
  'dining',
  'transport',
  'shopping',
  'entertainment',
  'personal_care',
  'healthcare',
  'travel_misc',
];

function getAllCategoriesFlat() {
  return [
    ...EXPENSE_GROUPS.essentials.map((c) => ({ ...c, group: 'essentials' })),
    ...EXPENSE_GROUPS.lifestyle.map((c) => ({ ...c, group: 'lifestyle' })),
    ...EXPENSE_GROUPS.savings.map((c) => ({ ...c, group: 'savings' })),
  ];
}

function getDebtCategory(id) {
  return DEBT_CATEGORIES.find((c) => c.id === id) || DEBT_CATEGORIES[DEBT_CATEGORIES.length - 1];
}

function getDebtKindInfo(debt) {
  if (debt?.debtKind && DEBT_KINDS[debt.debtKind]) return DEBT_KINDS[debt.debtKind];
  if (debt?.category === 'family_personal') return DEBT_KINDS.personal;
  if ((Number(debt?.apr) || 0) === 0 && ['bnpl', 'medical', 'other_financing'].includes(debt?.category)) return DEBT_KINDS.promo;
  return DEBT_KINDS.bank;
}

function getCategoryById(id) {
  return getAllCategoriesFlat().find((c) => c.id === id) || { id, label: id, color: '#6F7D76', group: 'lifestyle', icon: '?' };
}

/* ==================== DATE & WEEK HELPERS ==================== */
function pad2(n) {
  return String(n).padStart(2, '0');
}

function toISODate(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseISODate(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function getWeekStart(dateInput) {
  const d = typeof dateInput === 'string' ? parseISODate(dateInput) : new Date(dateInput.getFullYear(), dateInput.getMonth(), dateInput.getDate());
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toISODate(d);
}

function addDaysISO(iso, days) {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

function formatWeekRange(weekStartISO) {
  const start = parseISODate(weekStartISO);
  const end = parseISODate(addDaysISO(weekStartISO, 6));
  const opts = { month: 'short', day: 'numeric' };
  const startStr = start.toLocaleDateString('en-US', opts);
  const endStr = end.toLocaleDateString('en-US', { ...opts, year: start.getFullYear() !== end.getFullYear() ? 'numeric' : undefined });
  return `${startStr} – ${endStr}`;
}

function formatShortWeek(weekStartISO) {
  const start = parseISODate(weekStartISO);
  return start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/* ==================== CURRENCY HELPERS ==================== */
function fmtMoney(val, decimals = 0) {
  const num = Number(val) || 0;
  const abs = Math.abs(num).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${num < 0 ? '-' : ''}$${abs}`;
}

function fmtMoneyExact(val) {
  return fmtMoney(val, 2);
}

function fmtCompactMoney(val) {
  const num = Number(val) || 0;
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  if (abs >= 1000000) return `${sign}$${(abs / 1000000).toFixed(1)}M`;
  if (abs >= 1000) return `${sign}$${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  return `${sign}$${Math.round(abs)}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function makeId(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36).slice(-4)}`;
}

/* ==================== SAMPLE DATA ==================== */
function createSampleState() {
  const currentWeek = getWeekStart(new Date());
  const weeks = [-5, -4, -3, -2, -1, 0].map((offset) => addDaysISO(currentWeek, offset * 7));

  const accounts = [
    {
      id: 'acct_chk_joint',
      institution: 'Chase',
      name: 'Joint Family Checking',
      type: 'checking',
      ownerId: 'joint',
      last4: '4821',
      balance: 2850,
      apy: 0.01,
      status: 'Manual',
      lastSynced: null,
      note: 'Rent, groceries & joint bills paid here',
    },
    {
      id: 'acct_sav_joint',
      institution: 'Bank of America',
      name: 'Joint Emergency Savings',
      type: 'savings',
      ownerId: 'joint',
      last4: '7190',
      balance: 4400,
      apy: 0.05,
      status: 'Manual',
      lastSynced: null,
      note: 'Low APY — great candidate for HYSA swap',
    },
    {
      id: 'acct_chk_m1',
      institution: 'Capital One',
      name: 'Personal Checking (You)',
      type: 'checking',
      ownerId: 'm1',
      last4: '2044',
      balance: 820,
      apy: 0.1,
      status: 'Manual',
      lastSynced: null,
      note: 'Personal spending & fun money',
    },
    {
      id: 'acct_chk_m2',
      institution: 'Ally Bank',
      name: 'Personal Checking (Wife)',
      type: 'savings',
      ownerId: 'm2',
      last4: '6619',
      balance: 1050,
      apy: 3.85,
      status: 'Manual',
      lastSynced: null,
      note: 'Personal savings & allowance',
    },
    {
      id: 'acct_inv1',
      institution: 'Fidelity',
      name: 'Joint Index Brokerage',
      type: 'investment',
      ownerId: 'joint',
      last4: '3304',
      balance: 8450,
      apy: 0,
      status: 'Manual',
      lastSynced: null,
      note: 'Automated monthly investing',
    },
  ];

  const debts = [
    {
      id: 'd_cc1',
      debtKind: 'bank',
      ownerId: 'm1',
      name: 'Sapphire Rewards Visa',
      category: 'credit_card',
      balance: 4850,
      originalBalance: 6400,
      apr: 23.49,
      minimum: 145,
      dueDay: 18,
      note: 'High-APR bank card — top payoff priority',
    },
    {
      id: 'd_auto',
      debtKind: 'bank',
      ownerId: 'joint',
      name: 'Honda Civic Auto Loan',
      category: 'auto_loan',
      balance: 13400,
      originalBalance: 19800,
      apr: 6.45,
      minimum: 342,
      dueDay: 10,
      note: 'Joint family car loan',
    },
    {
      id: 'd_student',
      debtKind: 'bank',
      ownerId: 'm2',
      name: 'Federal Student Loan Group A',
      category: 'student_loan',
      balance: 17200,
      originalBalance: 22500,
      apr: 5.05,
      minimum: 215,
      dueDay: 15,
      note: 'Autopay 0.25% discount enabled',
    },
    {
      id: 'd_fam1',
      debtKind: 'personal',
      ownerId: 'joint',
      name: 'Personal Loan from Family',
      category: 'family_personal',
      balance: 1200,
      originalBalance: 1800,
      apr: 0,
      minimum: 100,
      dueDay: 1,
      note: 'Interest-free — $100/mo friendly payback',
    },
    {
      id: 'd_cc2',
      debtKind: 'promo',
      ownerId: 'joint',
      name: 'Store Furniture Plan',
      category: 'other_financing',
      balance: 920,
      originalBalance: 1600,
      apr: 0,
      minimum: 80,
      dueDay: 24,
      note: '0% promo APR ends in 6 months',
    },
    {
      id: 'd_med',
      debtKind: 'promo',
      ownerId: 'm2',
      name: 'Dental Clinic Payment Plan',
      category: 'medical',
      balance: 540,
      originalBalance: 900,
      apr: 0,
      minimum: 90,
      dueDay: 5,
      note: 'Interest-free monthly plan',
    },
    {
      id: 'd_bnpl',
      debtKind: 'promo',
      ownerId: 'm1',
      name: 'Affirm Laptop Plan',
      category: 'bnpl',
      balance: 360,
      originalBalance: 720,
      apr: 0,
      minimum: 60,
      dueDay: 22,
      note: '6 payments left',
    },
  ];

  const today = new Date();
  const inDays = (n) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + n);
    return toISODate(d);
  };

  const subscriptions = [
    { id: 'sub_rent', name: 'Apartment Rent', category: 'housing', amount: 1150, frequency: 'monthly', nextDate: inDays(4), ownerId: 'joint', accountId: 'acct_chk_joint', active: true, note: 'Paid from Joint Checking' },
    { id: 'sub_util', name: 'Electric & Fiber Internet', category: 'utilities', amount: 128, frequency: 'monthly', nextDate: inDays(9), ownerId: 'joint', accountId: 'acct_chk_joint', active: true, note: 'Autopay enabled' },
    { id: 'sub_ins', name: 'Auto & Renters Insurance', category: 'insurance', amount: 155, frequency: 'monthly', nextDate: inDays(12), ownerId: 'joint', accountId: 'acct_chk_joint', active: true, note: 'Bundle policy' },
    { id: 'sub_phone', name: 'Mobile Family Phone Plan', category: 'phone', amount: 88, frequency: 'monthly', nextDate: inDays(16), ownerId: 'joint', accountId: 'acct_chk_joint', active: true, note: '2 lines — compare MVNO swap' },
    { id: 'sub_netflix', name: 'Netflix Standard', category: 'subscriptions', amount: 15.99, frequency: 'monthly', nextDate: inDays(6), ownerId: 'joint', accountId: 'acct_chk_joint', active: true, note: 'Shared streaming' },
    { id: 'sub_spotify', name: 'Spotify Duo', category: 'subscriptions', amount: 16.99, frequency: 'monthly', nextDate: inDays(19), ownerId: 'joint', accountId: 'acct_chk_joint', active: true, note: 'Both personal playlists' },
    { id: 'sub_gym1', name: 'Gym Membership (You)', category: 'subscriptions', amount: 24.99, frequency: 'monthly', nextDate: inDays(11), ownerId: 'm1', accountId: 'acct_chk_m1', active: true, note: 'Personal fitness' },
    { id: 'sub_icloud', name: 'Cloud Storage & Apps (Wife)', category: 'subscriptions', amount: 12.99, frequency: 'monthly', nextDate: inDays(21), ownerId: 'm2', accountId: 'acct_chk_m2', active: true, note: 'Photos & backup' },
  ];

  const checkins = [
    {
      weekStart: weeks[0],
      income: [
        { id: 'i1', source: 'Primary Paycheck', amount: 1450, note: 'Bi-weekly net pay' },
        { id: 'i2', source: 'Side Hustle / Freelance', amount: 220, note: 'Design edit' },
      ],
      categories: {
        housing: { amount: 1150, items: [] },
        utilities: { amount: 118, items: [] },
        groceries: { amount: 134, items: [] },
        transport: { amount: 52, items: [] },
        dining: { amount: 74, items: [] },
        subscriptions: { amount: 28, items: [] },
        shopping: { amount: 46, items: [] },
        emergency_fund: { amount: 100, items: [] },
      },
      debtPayments: { d_cc1: 145, d_med: 90 },
      notes: 'First week of tracking — rent hit this week.',
    },
    {
      weekStart: weeks[1],
      income: [
        { id: 'i3', source: 'Primary Paycheck', amount: 1450, note: 'Bi-weekly net pay' },
      ],
      categories: {
        groceries: { amount: 112, items: [] },
        transport: { amount: 48, items: [] },
        insurance: { amount: 155, items: [] },
        phone: { amount: 88, items: [] },
        dining: { amount: 96, items: [{ desc: 'Friday dinner out', amount: 62 }, { desc: 'Coffee & lunch', amount: 34 }] },
        entertainment: { amount: 42, items: [] },
        emergency_fund: { amount: 200, items: [] },
        retirement: { amount: 150, items: [] },
      },
      debtPayments: { d_auto: 342, d_student: 215 },
      notes: 'Strong savings week; phone bill & insurance hit this week.',
    },
    {
      weekStart: weeks[2],
      income: [
        { id: 'i4', source: 'Primary Paycheck', amount: 1450, note: 'Bi-weekly net pay' },
        { id: 'i5', source: 'Side Hustle / Freelance', amount: 340, note: 'Weekend project' },
      ],
      categories: {
        groceries: { amount: 128, items: [] },
        transport: { amount: 58, items: [] },
        healthcare: { amount: 35, items: [] },
        dining: { amount: 88, items: [] },
        shopping: { amount: 92, items: [{ desc: 'Running shoes', amount: 74 }, { desc: 'Household items', amount: 18 }] },
        personal_care: { amount: 45, items: [] },
        emergency_fund: { amount: 250, items: [] },
      },
      debtPayments: { d_cc1: 300, d_bnpl: 60, d_cc2: 80, d_fam1: 100 },
      notes: 'Put extra $155 onto Sapphire Visa and paid family loan.',
    },
    {
      weekStart: weeks[3],
      income: [
        { id: 'i6', source: 'Primary Paycheck', amount: 1450, note: 'Bi-weekly net pay' },
        { id: 'i7', source: 'Refund / Cashback', amount: 64, note: 'Credit card cashback' },
      ],
      categories: {
        utilities: { amount: 68, items: [] },
        groceries: { amount: 142, items: [] },
        transport: { amount: 44, items: [] },
        dining: { amount: 118, items: [] },
        subscriptions: { amount: 58, items: [] },
        entertainment: { amount: 65, items: [] },
        travel_misc: { amount: 55, items: [] },
        investing: { amount: 150, items: [] },
      },
      debtPayments: { d_auto: 342, d_student: 215 },
      notes: 'Takeout and subscriptions crept up.',
    },
    {
      weekStart: weeks[4],
      income: [
        { id: 'i8', source: 'Primary Paycheck', amount: 1450, note: 'Bi-weekly net pay' },
        { id: 'i9', source: 'Tips / Bonus', amount: 300, note: 'Year-end spot bonus' },
      ],
      categories: {
        housing: { amount: 1150, items: [] },
        groceries: { amount: 121, items: [] },
        transport: { amount: 39, items: [] },
        dining: { amount: 74, items: [] },
        shopping: { amount: 68, items: [] },
        emergency_fund: { amount: 150, items: [] },
      },
      debtPayments: { d_cc1: 220, d_med: 90 },
      notes: 'Bonus cushioned rent week cleanly.',
    },
    {
      weekStart: weeks[5],
      income: [
        { id: 'i10', source: 'Primary Paycheck', amount: 1450, note: 'Bi-weekly net pay' },
        { id: 'i11', source: 'Side Hustle / Freelance', amount: 195, note: 'Tutoring session' },
      ],
      categories: {
        utilities: { amount: 122, items: [] },
        groceries: { amount: 119, items: [{ desc: 'Produce & pantry', amount: 81 }, { desc: 'Bulk staples', amount: 38 }] },
        transport: { amount: 51, items: [] },
        phone: { amount: 88, items: [] },
        dining: { amount: 82, items: [] },
        subscriptions: { amount: 48, items: [] },
        shopping: { amount: 64, items: [] },
        entertainment: { amount: 35, items: [] },
        emergency_fund: { amount: 200, items: [] },
        retirement: { amount: 150, items: [] },
      },
      debtPayments: { d_cc1: 250, d_cc2: 80, d_bnpl: 60 },
      notes: 'Starting the new year strong — good momentum!',
    },
  ];

  return {
    version: 3,
    isSampleData: true,
    cashOnHand: 9120,
    syncCashFromAccounts: true,
    emergencyGoal: 12000,
    profile: {
      mode: 'family', // 'solo' | 'family'
      householdName: 'You & Wife',
      members: [
        { id: 'm1', name: 'You', color: '#1B7A54' },
        { id: 'm2', name: 'Wife', color: '#2F6690' },
      ],
    },
    accounts,
    debts,
    subscriptions,
    monthlyPlan: {
      expectedIncome: 6600,
      extraDebtBudget: 250,
      categories: {
        groceries: 520,
        dining: 280,
        transport: 200,
        shopping: 200,
        entertainment: 120,
        personal_care: 80,
        healthcare: 60,
        travel_misc: 100,
      },
    },
    checkins,
    privacy: {
      pinHash: null,
    },
    settings: {
      extraMonthlyPayment: 250,
      payoffStrategy: 'avalanche',
    },
  };
}
