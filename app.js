/* ================================================================
   TRACKCASH — Private Local State, Bank CSV Connect, Debts & Coach
   Zero Servers · Zero Tracking · On-Device Only
   ================================================================ */

const STORAGE_KEY = 'trackcash_private_v1';
const LEGACY_STORAGE_KEY = 'greenback_cash_tracker_v1';

const VIEW_META = {
  dashboard: {
    title: 'Cash Overview',
    subtitle: 'A clear, private view of your accounts, income, spending, and debts',
  },
  accounts: {
    title: 'Bank Accounts',
    subtitle: 'Add masked accounts and sync locally via CSV statements — zero passwords shared',
  },
  checkin: {
    title: 'Weekly Check-In',
    subtitle: 'Log weekly income, spending, debt payments, and savings in minutes',
  },
  debts: {
    title: 'Debts & Payoff Plan',
    subtitle: 'Separate Bank (interest-bearing) loans from Personal (0% no-interest) debts',
  },
  plans: {
    title: 'Bills & Forecast',
    subtitle: 'Subscriptions, Google Calendar reminders, and monthly spending predictor',
  },
  savings: {
    title: 'Save & Reduce Coach',
    subtitle: 'Personalized cutbacks and Google Search swaps toward financial freedom',
  },
  history: {
    title: 'Check-In History',
    subtitle: 'Review, edit, or export your logged weekly snapshots',
  },
  settings: {
    title: 'Data & Privacy',
    subtitle: 'Manage passcode lock, account sync, offline backups, or reset data',
  },
};

let state = null;
let currentView = 'dashboard';
let dashboardRange = '4w';
let ownerFilter = 'all'; // 'all' | 'joint' | member id
let debtFilterKind = 'all'; // 'all' | 'bank' | 'personal' | 'promo'
let debtFilterCategory = 'all';
let debtSort = 'apr';
let checkinWeekStart = getWeekStart(new Date());
let checkinDraft = null;
let expandedCats = new Set();
let wizardSelectedCats = new Set();
let wizardStep = 1;
let parsedCsvResult = null;
let profileDraftMembers = [];
let syncMergeMode = 'merge';
let lastSfTransactions = [];
let checkinMode = 'quick'; // 'quick' | 'detailed'
let welcomeStep = 1;
let welcomeMode = 'family';

const MEMBER_COLORS = ['#1B7A54', '#2F6690', '#A77A12', '#7D638A', '#B84A39', '#2A7B76'];

/* ==================== PERSISTENCE & MIGRATION ==================== */
function normalizeProfile(raw) {
  const mode = raw?.mode === 'solo' ? 'solo' : 'family';
  let members = Array.isArray(raw?.members) && raw.members.length
    ? raw.members.map((m, i) => ({
      id: m.id || `m${i + 1}`,
      name: String(m.name || `Member ${i + 1}`).trim(),
      color: m.color || MEMBER_COLORS[i % MEMBER_COLORS.length],
    }))
    : (mode === 'solo'
      ? [{ id: 'm1', name: 'You', color: '#1B7A54' }]
      : [{ id: 'm1', name: 'You', color: '#1B7A54' }, { id: 'm2', name: 'Wife', color: '#2F6690' }]);
  const householdName = String(raw?.householdName || (mode === 'solo' ? members[0].name : `${members[0].name} & ${members[1]?.name || 'Family'}`)).trim();
  return { mode, householdName, members };
}

function normalizeState(parsed) {
  const profile = normalizeProfile(parsed.profile);
  const defaultOwner = profile.mode === 'family' ? 'joint' : (profile.members[0]?.id || 'm1');
  return {
    version: 3,
    isSampleData: Boolean(parsed.isSampleData),
    updatedAt: parsed.updatedAt || new Date().toISOString(),
    cashOnHand: Number(parsed.cashOnHand) || 0,
    syncCashFromAccounts: parsed.syncCashFromAccounts !== false,
    emergencyGoal: Number(parsed.emergencyGoal) || 10000,
    profile,
    accounts: (Array.isArray(parsed.accounts) ? parsed.accounts : []).map((a) => ({
      ...a,
      ownerId: a.ownerId || defaultOwner,
    })),
    debts: (Array.isArray(parsed.debts) ? parsed.debts : []).map((d) => ({
      ...d,
      debtKind: d.debtKind || getDebtKindInfo(d).id,
      ownerId: d.ownerId || defaultOwner,
    })),
    subscriptions: (Array.isArray(parsed.subscriptions) ? parsed.subscriptions : []).map((s) => ({
      ...s,
      ownerId: s.ownerId || defaultOwner,
      active: s.active !== false,
    })),
    monthlyPlan: {
      expectedIncome: Number(parsed.monthlyPlan?.expectedIncome ?? 0),
      extraDebtBudget: Number(parsed.monthlyPlan?.extraDebtBudget ?? parsed.settings?.extraMonthlyPayment ?? 0),
      categories: parsed.monthlyPlan?.categories || {},
    },
    checkins: Array.isArray(parsed.checkins) ? parsed.checkins : [],
    privacy: {
      pinHash: parsed.privacy?.pinHash || null,
    },
    sync: {
      deviceName: String(parsed.sync?.deviceName || 'My Device'),
      lastSyncedAt: parsed.sync?.lastSyncedAt || null,
      remoteUrl: parsed.sync?.remoteUrl || '',
      remoteAuth: parsed.sync?.remoteAuth || '',
      gdriveUrl: parsed.sync?.gdriveUrl || '',
      gdriveKey: parsed.sync?.gdriveKey || '',
      simplefinAccessUrl: parsed.sync?.simplefinAccessUrl || '',
      simplefinProxyUrl: parsed.sync?.simplefinProxyUrl || '',
      simplefinLastPull: parsed.sync?.simplefinLastPull || null,
    },
    settings: {
      extraMonthlyPayment: Number(parsed.settings?.extraMonthlyPayment ?? 250),
      payoffStrategy: parsed.settings?.payoffStrategy === 'snowball' ? 'snowball' : 'avalanche',
    },
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.debts) && Array.isArray(parsed.checkins)) {
        // Upgrade older v1/v2 sample data automatically so new Family/Joint + Subscriptions showcase smoothly
        if (parsed.isSampleData && (!parsed.version || parsed.version < 3)) {
          const fresh = createSampleState();
          localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
          return fresh;
        }
        const normalized = normalizeState(parsed);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
        return normalized;
      }
    }
  } catch (err) {
    console.warn('Could not load saved state:', err);
  }
  const sample = createSampleState();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sample));
  } catch (err) {
    console.warn('Could not persist state:', err);
  }
  return sample;
}

state = loadState();

function saveState(next = state) {
  state = normalizeState({ ...next, updatedAt: new Date().toISOString() });
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Could not persist state:', err);
  }
}

/* ==================== PRIVACY LOCK (SHA-256) ==================== */
async function hashPasscode(pin) {
  if (window.crypto && window.crypto.subtle) {
    const data = new TextEncoder().encode(`trackcash_salt_${pin}`);
    const digest = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Minimal deterministic fallback for non-secure contexts (still never plaintext)
  let h = 2166136261;
  const s = `trackcash_salt_${pin}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}

function showLockScreen() {
  document.getElementById('unlockPinInput').value = '';
  document.getElementById('unlockError').hidden = true;
  document.getElementById('lockOverlay').hidden = false;
  setTimeout(() => document.getElementById('unlockPinInput').focus(), 50);
}

/* ==================== TOASTS ==================== */
function showToast(msg, isError = false) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast${isError ? ' error' : ''}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 3200);
}

/* ==================== HOUSEHOLD / OWNER HELPERS ==================== */
function getOwnerOptions() {
  if (state.profile.mode === 'solo') {
    const m = state.profile.members[0] || { id: 'm1', name: 'Personal' };
    return [{ id: m.id, label: m.name }];
  }
  return [
    { id: 'joint', label: 'Joint (Shared)' },
    ...state.profile.members.map((m) => ({ id: m.id, label: `${m.name} (Personal)` })),
  ];
}

function getOwnerLabel(ownerId) {
  if (ownerId === 'joint') return 'Joint';
  const m = state.profile.members.find((x) => x.id === ownerId);
  return m ? m.name : 'Personal';
}

function getOwnerPillHtml(ownerId) {
  if (state.profile.mode === 'solo') return '';
  if (ownerId === 'joint') return `<span class="owner-pill joint">Joint</span>`;
  const idx = state.profile.members.findIndex((x) => x.id === ownerId);
  const label = idx >= 0 ? state.profile.members[idx].name : 'Personal';
  return `<span class="owner-pill ${idx % 2 === 1 ? 'personal-alt' : ''}">${escapeHtml(label)}</span>`;
}

function matchesOwnerFilter(item) {
  if (state.profile.mode === 'solo' || ownerFilter === 'all') return true;
  return item.ownerId === ownerFilter;
}

function populateOwnerSelect(selectId, selectedVal) {
  const sel = document.getElementById(selectId);
  if (!sel) return;
  const opts = getOwnerOptions();
  sel.innerHTML = opts.map((o) => `<option value="${escapeHtml(o.id)}">${escapeHtml(o.label)}</option>`).join('');
  sel.value = opts.some((o) => o.id === selectedVal) ? selectedVal : opts[0].id;
}

function updateScopeToolbarVisibility() {
  const showOwner = state.profile.mode === 'family' && ['dashboard', 'accounts', 'debts', 'plans'].includes(currentView);
  const showTime = currentView === 'dashboard';
  document.getElementById('ownerFilterBar').hidden = !showOwner;
  document.getElementById('ownerFilterLabel').hidden = !showOwner;
  document.getElementById('timeframeControl').style.display = showTime ? 'inline-flex' : 'none';
  document.getElementById('scopeToolbar').hidden = !showOwner && !showTime;
}

function renderOwnerFilterBar() {
  const bar = document.getElementById('ownerFilterBar');
  if (!bar) return;
  if (state.profile.mode !== 'family') {
    ownerFilter = 'all';
    updateScopeToolbarVisibility();
    return;
  }
  const buttons = [
    { id: 'all', label: 'All' },
    { id: 'joint', label: 'Joint' },
    ...state.profile.members.map((m) => ({ id: m.id, label: m.name })),
  ];
  bar.innerHTML = buttons.map((b) => `<button class="seg-btn ${ownerFilter === b.id ? 'active' : ''}" data-owner="${escapeHtml(b.id)}" type="button">${escapeHtml(b.label)}</button>`).join('');
  bar.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      ownerFilter = btn.dataset.owner;
      renderOwnerFilterBar();
      if (currentView === 'dashboard') renderDashboard();
      if (currentView === 'accounts') renderAccountsView();
      if (currentView === 'debts') renderDebtsView();
      if (currentView === 'plans') renderPlansView();
    });
  });
  updateScopeToolbarVisibility();
}

function updateSidebarProfilePill() {
  const p = state.profile;
  document.getElementById('sidebarProfileName').textContent = p.householdName;
  document.getElementById('sidebarProfileMode').textContent = p.mode === 'family'
    ? `Family · Joint + ${p.members.length} members`
    : 'Solo Profile';
  const av = document.getElementById('sidebarProfileAvatars');
  av.innerHTML = p.members.slice(0, 3).map((m) => `<span class="avatar-dot" style="background:${m.color}">${escapeHtml((m.name || '?')[0].toUpperCase())}</span>`).join('');
}

/* ==================== CORE CALCULATIONS ==================== */
function getAccountTotals(filtered = false) {
  let liquid = 0;
  let savings = 0;
  let investment = 0;
  let savApyWeighted = 0;
  const list = filtered ? (state.accounts || []).filter(matchesOwnerFilter) : (state.accounts || []);

  list.forEach((a) => {
    const bal = Number(a.balance) || 0;
    const typeInfo = ACCOUNT_TYPES[a.type] || ACCOUNT_TYPES.checking;
    if (typeInfo.liquid) liquid += bal;
    if (a.type === 'savings') {
      savings += bal;
      savApyWeighted += bal * (Number(a.apy) || 0);
    }
    if (a.type === 'investment') investment += bal;
  });

  const avgSavingsApy = savings > 0 ? savApyWeighted / savings : 0;
  return { liquid, savings, investment, avgSavingsApy, count: list.length };
}

function getEffectiveCashOnHand() {
  if (state.syncCashFromAccounts && state.accounts.length > 0) {
    return getAccountTotals(true).liquid;
  }
  return Number(state.cashOnHand) || 0;
}

function adjustPrimaryCheckingBalance(delta) {
  if (!delta) return;
  if (state.syncCashFromAccounts && state.accounts.length > 0) {
    const primary = state.accounts.find((a) => a.type === 'checking') || state.accounts.find((a) => (ACCOUNT_TYPES[a.type] || {}).liquid);
    if (primary) {
      primary.balance = Math.round(((Number(primary.balance) || 0) + delta) * 100) / 100;
      state.cashOnHand = getAccountTotals().liquid;
      return;
    }
  }
  state.cashOnHand = Math.round(((Number(state.cashOnHand) || 0) + delta) * 100) / 100;
}

function getSortedCheckinsDesc() {
  return [...state.checkins].sort((a, b) => b.weekStart.localeCompare(a.weekStart));
}

function getSortedCheckinsAsc() {
  return [...state.checkins].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
}

function computeCheckinTotals(ci) {
  if (!ci) {
    return { income: 0, essentials: 0, lifestyle: 0, savings: 0, debt: 0, spendAndDebt: 0, outflows: 0, leftover: 0, wealthRate: 0, byCategory: {} };
  }
  const income = (ci.income || []).reduce((s, r) => s + (Number(r.amount) || 0), 0);
  let essentials = 0;
  let lifestyle = 0;
  let savings = 0;
  const byCategory = {};

  getAllCategoriesFlat().forEach((cat) => {
    const entry = ci.categories?.[cat.id];
    let val = 0;
    if (entry) {
      if (Array.isArray(entry.items) && entry.items.length > 0) {
        val = entry.items.reduce((s, it) => s + (Number(it.amount) || 0), 0);
      } else {
        val = Number(entry.amount) || 0;
      }
    }
    if (val > 0) byCategory[cat.id] = val;
    if (cat.group === 'essentials') essentials += val;
    else if (cat.group === 'lifestyle') lifestyle += val;
    else if (cat.group === 'savings') savings += val;
  });

  const debt = Object.values(ci.debtPayments || {}).reduce((s, v) => s + (Number(v) || 0), 0);
  const spendAndDebt = essentials + lifestyle + debt;
  const outflows = spendAndDebt + savings;
  const leftover = income - outflows;
  const wealthRate = income > 0 ? ((savings + debt) / income) * 100 : 0;

  return { income, essentials, lifestyle, savings, debt, spendAndDebt, outflows, leftover, wealthRate, byCategory };
}

function getCheckinsForRange(range) {
  const asc = getSortedCheckinsAsc();
  if (!asc.length) return [];
  if (range === 'latest') return asc.slice(-1);
  if (range === '4w') return asc.slice(-4);
  return asc;
}

function aggregateCheckins(list) {
  const agg = { income: 0, essentials: 0, lifestyle: 0, savings: 0, debt: 0, spendAndDebt: 0, outflows: 0, leftover: 0, wealthRate: 0, byCategory: {} };
  list.forEach((ci) => {
    const t = computeCheckinTotals(ci);
    agg.income += t.income;
    agg.essentials += t.essentials;
    agg.lifestyle += t.lifestyle;
    agg.savings += t.savings;
    agg.debt += t.debt;
    agg.spendAndDebt += t.spendAndDebt;
    agg.outflows += t.outflows;
    agg.leftover += t.leftover;
    Object.entries(t.byCategory).forEach(([k, v]) => {
      agg.byCategory[k] = (agg.byCategory[k] || 0) + v;
    });
  });
  agg.wealthRate = agg.income > 0 ? ((agg.savings + agg.debt) / agg.income) * 100 : 0;
  return agg;
}

function computeDebtMetrics(filtered = false) {
  const src = filtered ? state.debts.filter(matchesOwnerFilter) : state.debts;
  const active = src.filter((d) => (Number(d.balance) || 0) > 0);
  const bankDebts = active.filter((d) => getDebtKindInfo(d).id === 'bank');
  const personalDebts = active.filter((d) => getDebtKindInfo(d).id === 'personal');
  const promoDebts = active.filter((d) => getDebtKindInfo(d).id === 'promo');

  const totalBalance = active.reduce((s, d) => s + Number(d.balance), 0);
  const bankBalance = bankDebts.reduce((s, d) => s + Number(d.balance), 0);
  const personalBalance = personalDebts.reduce((s, d) => s + Number(d.balance), 0);
  const promoBalance = promoDebts.reduce((s, d) => s + Number(d.balance), 0);
  const totalMins = active.reduce((s, d) => s + (Number(d.minimum) || 0), 0);
  const monthlyInterest = active.reduce((s, d) => {
    const effApr = getDebtKindInfo(d).id === 'bank' ? (Number(d.apr) || 0) : 0;
    return s + ((Number(d.balance) * effApr) / 100) / 12;
  }, 0);
  const weightedApr = totalBalance > 0
    ? active.reduce((s, d) => s + Number(d.balance) * (getDebtKindInfo(d).id === 'bank' ? (Number(d.apr) || 0) : 0), 0) / totalBalance
    : 0;

  return { active, bankDebts, personalDebts, promoDebts, totalBalance, bankBalance, personalBalance, promoBalance, totalMins, monthlyInterest, weightedApr };
}

function simulatePayoff(debtsInput, extraMonthly = 0, strategy = 'avalanche') {
  const maxMonths = 360;
  let accounts = debtsInput
    .filter((d) => (Number(d.balance) || 0) > 0.01)
    .map((d) => {
      const kind = getDebtKindInfo(d).id;
      return {
        id: d.id,
        name: d.name,
        kind,
        balance: Number(d.balance),
        apr: kind === 'bank' ? (Number(d.apr) || 0) : 0,
        minimum: Math.max(Number(d.minimum) || 0, 0),
        paidOffMonth: null,
      };
    });

  if (!accounts.length) {
    return { months: 0, totalInterest: 0, timeline: [0], order: [], capped: false };
  }

  const totalMinBudget = accounts.reduce((s, a) => s + a.minimum, 0);
  const baseBudget = totalMinBudget + Math.max(0, Number(extraMonthly) || 0);
  const timeline = [accounts.reduce((s, a) => s + a.balance, 0)];
  let totalInterest = 0;
  let months = 0;
  const order = [];

  while (months < maxMonths && accounts.some((a) => a.balance > 0.01)) {
    months += 1;
    accounts.forEach((a) => {
      if (a.balance > 0.01 && a.apr > 0) {
        const interest = (a.balance * (a.apr / 100)) / 12;
        totalInterest += interest;
        a.balance += interest;
      }
    });

    let remainingBudget = baseBudget;
    accounts.forEach((a) => {
      if (a.balance > 0.01) {
        const pay = Math.min(a.balance, a.minimum);
        a.balance -= pay;
        remainingBudget -= pay;
        if (a.balance <= 0.01 && a.paidOffMonth === null) {
          a.balance = 0;
          a.paidOffMonth = months;
          order.push({ id: a.id, name: a.name, apr: a.apr, kind: a.kind, month: months });
        }
      }
    });

    if (remainingBudget > 0.01) {
      const targetList = accounts
        .filter((a) => a.balance > 0.01)
        .sort((a, b) => {
          if (strategy === 'snowball') return a.balance - b.balance || b.apr - a.apr;
          return b.apr - a.apr || a.balance - b.balance;
        });

      for (const target of targetList) {
        if (remainingBudget <= 0.01) break;
        const pay = Math.min(target.balance, remainingBudget);
        target.balance -= pay;
        remainingBudget -= pay;
        if (target.balance <= 0.01 && target.paidOffMonth === null) {
          target.balance = 0;
          target.paidOffMonth = months;
          order.push({ id: target.id, name: target.name, apr: target.apr, kind: target.kind, month: months });
        }
      }
    }

    timeline.push(accounts.reduce((s, a) => s + a.balance, 0));
  }

  return { months, totalInterest, timeline, order, capped: months >= maxMonths && accounts.some((a) => a.balance > 0.01) };
}

function formatMonthsToDate(months, capped = false) {
  if (months <= 0) return 'Debt-Free!';
  if (capped) return '30+ yrs';
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

function computeCheckinStreak() {
  const desc = getSortedCheckinsDesc();
  if (!desc.length) return { streak: 0, lastLabel: 'Log your first week' };
  let streak = 1;
  for (let i = 0; i < desc.length - 1; i++) {
    if (desc[i + 1].weekStart === addDaysISO(desc[i].weekStart, -7)) streak += 1;
    else break;
  }
  return { streak, lastLabel: `Last: ${formatShortWeek(desc[0].weekStart)}` };
}

/* ==================== SAVE & REDUCE RECOMMENDATIONS ENGINE ==================== */
function computeSavingsRecommendations() {
  const list = getSortedCheckinsAsc();
  const weeks = Math.max(1, list.length);
  const agg = aggregateCheckins(list);
  const monthlyFactor = list.length ? 4.33 / weeks : 0;
  const mo = (catId) => (agg.byCategory[catId] || 0) * monthlyFactor;
  const dm = computeDebtMetrics();
  const tips = [];

  // 1. High-APR bank debt replacement
  const highAprCards = dm.bankDebts.filter((d) => (Number(d.apr) || 0) >= 15).sort((a, b) => b.apr - a.apr);
  if (highAprCards.length) {
    const top = highAprCards[0];
    const monthlyInt = ((Number(top.balance) * Number(top.apr)) / 100) / 12;
    tips.push({
      priority: 'high',
      title: `Slash ${Number(top.apr).toFixed(1)}% Interest on ${top.name}`,
      monthlySave: Math.round(monthlyInt * 0.85),
      reason: `You are paying ~${fmtMoney(monthlyInt)}/mo (${fmtMoney(monthlyInt * 12)}/yr) purely in interest to the bank.`,
      swap: `Replace high-APR bank card debt with a 0% APR balance transfer card (12–21 mos) or a lower-rate credit union consolidation loan.`,
      searchLabel: 'Search 0% balance transfer replacements',
      query: 'best 0 APR balance transfer credit cards low fee',
      secondaryLabel: 'Search credit union consolidation',
      secondaryQuery: 'best credit union debt consolidation loans low APR',
    });
  }

  // 2. Low-APY bank account check (HYSA swap)
  const lowYieldSavings = (state.accounts || []).filter((a) => a.type === 'savings' && Number(a.balance) >= 1000 && (Number(a.apy) || 0) < 1.5);
  if (lowYieldSavings.length) {
    const acct = lowYieldSavings.sort((a, b) => b.balance - a.balance)[0];
    const extraYieldMo = Math.round(((Number(acct.balance) * (0.04 - (Number(acct.apy) || 0) / 100)) / 12));
    if (extraYieldMo >= 5) {
      tips.push({
        priority: 'high',
        title: `Move ${acct.institution} Savings to a High-Yield Account`,
        monthlySave: extraYieldMo,
        reason: `Your ${fmtMoney(acct.balance)} balance earns only ${Number(acct.apy || 0).toFixed(2)}% APY. A ~4% FDIC-insured HYSA adds passive cash every month.`,
        swap: `Keep checking for bills, and move emergency/idle cash into a no-fee High-Yield Savings Account.`,
        searchLabel: 'Search top no-fee HYSA accounts',
        query: 'best high yield savings accounts no fees FDIC 2027',
      });
    }
  }

  // 3. Phone bill MVNO swap
  const phoneMo = mo('phone');
  if (phoneMo >= 45) {
    const targetSave = Math.round(Math.max(15, phoneMo - 25));
    tips.push({
      priority: phoneMo >= 75 ? 'high' : 'med',
      title: `Cut Your Phone Bill (~${fmtMoney(phoneMo)}/mo)`,
      monthlySave: targetSave,
      reason: `Major carriers often charge $75–$120/mo per line for coverage you can rent for far less.`,
      swap: `Switch to a prepaid MVNO (Mint Mobile, Visible, US Mobile) using the same major towers for ~$15–$30/mo.`,
      searchLabel: 'Search cheapest MVNO phone plans',
      query: 'best prepaid MVNO unlimited phone plans comparison',
    });
  }

  // 4. Dining & Takeout trim
  const diningMo = mo('dining');
  if (diningMo >= 120) {
    const cut = Math.round(diningMo * 0.3);
    tips.push({
      priority: diningMo >= 300 ? 'high' : 'med',
      title: `Trim Dining & Takeout (~${fmtMoney(diningMo)}/mo)`,
      monthlySave: cut,
      reason: `Cutting just 30% of restaurant, delivery-app, and coffee runs frees up ${fmtMoney(cut)}/mo without eliminating fun meals.`,
      swap: `Replace delivery apps (fees + tips) with 2 quick batch-cooked favorites and homemade cold brew / espresso.`,
      searchLabel: 'Search 15-min budget meal prep swaps',
      query: 'easy cheap 15 minute meal prep ideas replace takeout',
    });
  }

  // 5. Subscriptions rotation
  const subsMo = mo('subscriptions');
  if (subsMo >= 25) {
    const cut = Math.round(subsMo * 0.45);
    tips.push({
      priority: 'med',
      title: `Audit & Rotate Subscriptions (~${fmtMoney(subsMo)}/mo)`,
      monthlySave: cut,
      reason: `Active recurring apps and streaming services average ~${fmtMoney(subsMo)}/mo across your logged weeks.`,
      swap: `Use the “Rotate & Cancel” method: keep 1 streaming service at a time, cancel unused apps, and check free library streaming (Kanopy/Hoopla).`,
      searchLabel: 'Search free streaming alternatives',
      query: 'best free streaming library alternatives cut subscription bills',
    });
  }

  // 6. Groceries store-brand swap
  const grocMo = mo('groceries');
  if (grocMo >= 280) {
    const cut = Math.round(grocMo * 0.18);
    tips.push({
      priority: 'med',
      title: `Swap Groceries to Store Brands (~${fmtMoney(grocMo)}/mo)`,
      monthlySave: cut,
      reason: `Small swaps on a ~${fmtMoney(grocMo)}/mo grocery bill save ~18% immediately with zero sacrifice in nutrition.`,
      swap: `Buy generic/store-brand staples (Aldi, Costco/Kirkland, Trader Joe’s) and use curbside pickup to avoid impulse buys.`,
      searchLabel: 'Search cheapest grocery store swaps',
      query: 'cheapest grocery store brand swaps lower food bill',
    });
  }

  // 7. Insurance annual re-shop
  const insMo = mo('insurance');
  if (insMo >= 80) {
    const cut = Math.round(insMo * 0.18);
    tips.push({
      priority: 'med',
      title: `Re-Shop Insurance Policies (~${fmtMoney(insMo)}/mo)`,
      monthlySave: cut,
      reason: `Staying with the same auto/renters insurer year after year triggers quiet renewal increases (“loyalty penalty”).`,
      swap: `Compare independent quotes once a year and check raising your deductible if your emergency fund covers it.`,
      searchLabel: 'Search auto insurance comparison swaps',
      query: 'compare auto and renters insurance quotes save money',
    });
  }

  // 8. Shopping & Retail cool-off
  const shopMo = mo('shopping');
  if (shopMo >= 120) {
    const cut = Math.round(shopMo * 0.28);
    tips.push({
      priority: 'good',
      title: `Apply a 48-Hour Rule on Shopping (~${fmtMoney(shopMo)}/mo)`,
      monthlySave: cut,
      reason: `Discretionary retail spending is tracking near ${fmtMoney(shopMo)}/mo.`,
      swap: `Wait 48 hours before non-essential purchases and check secondhand/refurbished marketplaces first.`,
      searchLabel: 'Search buy-it-for-life & thrift tips',
      query: 'best refurbished secondhand alternatives stop impulse spending',
    });
  }

  // 9. Utilities / Internet negotiation
  const utilMo = mo('utilities');
  if (utilMo >= 90) {
    const cut = Math.round(Math.min(45, utilMo * 0.16));
    tips.push({
      priority: 'good',
      title: `Lower Internet & Utilities (~${fmtMoney(utilMo)}/mo)`,
      monthlySave: cut,
      reason: `Promo pricing on internet and phone bundles expires silently after 12 months.`,
      swap: `Compare competing 5G home internet plans and call your current ISP asking for retention pricing.`,
      searchLabel: 'Search 5G home internet replacements',
      query: 'cheap 5G home internet alternatives lower monthly bill',
    });
  }

  tips.sort((a, b) => b.monthlySave - a.monthlySave);
  const totalMonthlySave = tips.reduce((s, t) => s + t.monthlySave, 0);
  const annualInterestDrain = dm.monthlyInterest * 12;

  // 10-year compounded value at 8% annual return (monthly compounding)
  const r = 0.08 / 12;
  const n = 120;
  const tenYrValue = totalMonthlySave > 0 ? totalMonthlySave * ((Math.pow(1 + r, n) - 1) / r) : 0;

  return { tips, totalMonthlySave, annualInterestDrain, tenYrValue };
}

/* ==================== NAVIGATION ==================== */
function navigate(view) {
  if (!VIEW_META[view]) return;
  currentView = view;
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${view}`));
  // Map grouped sub-views to their clean 5-tab sidebar parent
  const sidebarGroup = view === 'plans' ? 'accounts' : view === 'history' ? 'checkin' : view;
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === sidebarGroup));
  document.getElementById('pageTitle').textContent = VIEW_META[view].title;
  document.getElementById('pageSubtitle').textContent = VIEW_META[view].subtitle;
  updateScopeToolbarVisibility();

  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarBackdrop').classList.remove('open');

  if (view === 'dashboard') renderDashboard();
  if (view === 'accounts') renderAccountsView();
  if (view === 'checkin') loadCheckinWeek(checkinWeekStart);
  if (view === 'debts') renderDebtsView();
  if (view === 'plans') renderPlansView();
  if (view === 'savings') renderSavingsView();
  if (view === 'history') renderHistoryView();
  if (view === 'settings') renderSettingsView();
  updateSidebarMeta();
}

function updateSidebarMeta() {
  const acctCnt = (state.accounts || []).length;
  const subCnt = (state.subscriptions || []).filter((s) => s.active !== false).length;
  document.getElementById('sidebarAccountCount').textContent = acctCnt;
  document.getElementById('sidebarSubCount').textContent = subCnt;
  const moneyCntEl = document.getElementById('sidebarMoneyCount');
  if (moneyCntEl) moneyCntEl.textContent = acctCnt + subCnt;
  document.getElementById('sidebarDebtCount').textContent = state.debts.filter((d) => Number(d.balance) > 0).length;
  document.getElementById('sidebarTipCount').textContent = computeSavingsRecommendations().tips.length;
  const { streak, lastLabel } = computeCheckinStreak();
  document.getElementById('sidebarStreak').textContent = `${streak} week${streak === 1 ? '' : 's'}`;
  document.getElementById('sidebarLastCheckin').textContent = lastLabel;
  document.getElementById('sampleBanner').hidden = !state.isSampleData;
  document.getElementById('btnSidebarLock').hidden = !state.privacy?.pinHash;
  const privMeta = document.getElementById('sidebarPrivateMeta');
  if (privMeta) {
    privMeta.textContent = state.sync?.lastSyncedAt
      ? `Synced ${new Date(state.sync.lastSyncedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
      : 'Saved on this device';
  }
  updateSidebarProfilePill();
  renderOwnerFilterBar();
}

/* ==================== HOUSEHOLD CFO HELPERS: FRESHNESS & UNIFIED DUES ==================== */
function getFreshnessInfo(item) {
  const iso = item?.lastUpdatedAt || state.updatedAt;
  if (!iso) return { cls: 'fresh', label: 'Current', days: 0 };
  const days = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));
  if (days <= 7) return { cls: 'fresh', label: days === 0 ? 'Updated today' : `${days}d ago`, days };
  if (days <= 14) return { cls: 'aging', label: `${days}d ago`, days };
  return { cls: 'stale', label: `Needs refresh (${days}d)`, days };
}

function getFreshnessDotHtml(item) {
  const f = getFreshnessInfo(item);
  return `<span class="fresh-dot ${f.cls}"><i></i>${escapeHtml(f.label)}</span>`;
}

function getNextDueFromDay(dueDay) {
  if (!dueDay || dueDay < 1 || dueDay > 31) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const y = today.getFullYear();
  const m = today.getMonth();
  const daysInThisMonth = new Date(y, m + 1, 0).getDate();
  let candidate = new Date(y, m, Math.min(dueDay, daysInThisMonth));
  if (candidate < today) {
    const daysInNextMonth = new Date(y, m + 2, 0).getDate();
    candidate = new Date(y, m + 1, Math.min(dueDay, daysInNextMonth));
  }
  return toISODate(candidate);
}

function getUnifiedUpcomingDues(daysAhead = 31, filterByOwner = true) {
  const today0 = new Date();
  today0.setHours(0, 0, 0, 0);
  const items = [];

  const srcSubs = (state.subscriptions || []).filter((b) => b.active !== false);
  const visSubs = filterByOwner ? srcSubs.filter(matchesOwnerFilter) : srcSubs;
  visSubs.forEach((b) => {
    const nextISO = getNextOccurrenceISO(b.nextDate, b.frequency);
    const diffDays = Math.round((parseISODate(nextISO) - today0) / 86400000);
    if (diffDays >= 0 && diffDays <= daysAhead) {
      items.push({
        kind: 'sub',
        id: b.id,
        name: b.name,
        ownerId: b.ownerId,
        accountId: b.accountId || null,
        amount: Number(b.amount) || 0,
        nextISO,
        diffDays,
        freqLabel: (BILL_FREQUENCIES[b.frequency] || BILL_FREQUENCIES.monthly).label,
        gcalUrl: buildGoogleCalendarUrl(b, getOwnerLabel(b.ownerId)),
      });
    }
  });

  const srcDebts = state.debts.filter((d) => Number(d.balance) > 0 && Number(d.minimum) > 0 && d.dueDay);
  const visDebts = filterByOwner ? srcDebts.filter(matchesOwnerFilter) : srcDebts;
  const currentMonthKey = `${today0.getFullYear()}-${pad2(today0.getMonth() + 1)}`;
  visDebts.forEach((d) => {
    if (d.lastPaidMonth === currentMonthKey) return; // already marked paid this cycle
    const nextISO = getNextDueFromDay(Number(d.dueDay));
    if (!nextISO) return;
    const diffDays = Math.round((parseISODate(nextISO) - today0) / 86400000);
    if (diffDays >= 0 && diffDays <= daysAhead) {
      const kd = getDebtKindInfo(d);
      items.push({
        kind: 'debt',
        id: d.id,
        name: `${d.name} (Min)`,
        ownerId: d.ownerId,
        accountId: d.accountId || null,
        amount: Math.min(Number(d.balance), Number(d.minimum)),
        nextISO,
        diffDays,
        freqLabel: `${kd.short} · Monthly`,
        gcalUrl: null,
      });
    }
  });

  return items.sort((a, b) => a.diffDays - b.diffDays);
}

function markDueItemPaid(kind, id) {
  const primaryChk = state.accounts.find((a) => a.type === 'checking') || state.accounts.find((a) => (ACCOUNT_TYPES[a.type] || {}).liquid);
  if (kind === 'sub') {
    const b = state.subscriptions.find((x) => x.id === id);
    if (!b) return;
    const acct = state.accounts.find((a) => a.id === b.accountId) || primaryChk;
    const amt = Number(b.amount) || 0;
    if (acct) {
      acct.balance = Math.round(((Number(acct.balance) || 0) - amt) * 100) / 100;
      acct.lastUpdatedAt = new Date().toISOString();
    } else {
      state.cashOnHand = Math.round(((Number(state.cashOnHand) || 0) - amt) * 100) / 100;
    }
    const freq = BILL_FREQUENCIES[b.frequency] || BILL_FREQUENCIES.monthly;
    const cur = parseISODate(getNextOccurrenceISO(b.nextDate, b.frequency));
    if (freq.daysStep) cur.setDate(cur.getDate() + freq.daysStep);
    else cur.setMonth(cur.getMonth() + (freq.monthsStep || 1));
    b.nextDate = toISODate(cur);
    if (state.syncCashFromAccounts && state.accounts.length) state.cashOnHand = getAccountTotals(false).liquid;
    saveState();
    showToast(`Marked "${b.name}" paid (${fmtMoneyExact(amt)}). Next due: ${formatShortWeek(b.nextDate)}.`);
  } else if (kind === 'debt') {
    const d = state.debts.find((x) => x.id === id);
    if (!d) return;
    const amt = Math.min(Number(d.balance), Number(d.minimum) || 0);
    d.balance = Math.max(0, Math.round((Number(d.balance) - amt) * 100) / 100);
    d.lastUpdatedAt = new Date().toISOString();
    const today = new Date();
    d.lastPaidMonth = `${today.getFullYear()}-${pad2(today.getMonth() + 1)}`;
    const acct = state.accounts.find((a) => a.id === d.accountId) || primaryChk;
    if (acct) {
      acct.balance = Math.round(((Number(acct.balance) || 0) - amt) * 100) / 100;
      acct.lastUpdatedAt = new Date().toISOString();
    } else {
      state.cashOnHand = Math.round(((Number(state.cashOnHand) || 0) - amt) * 100) / 100;
    }
    if (state.syncCashFromAccounts && state.accounts.length) state.cashOnHand = getAccountTotals(false).liquid;
    saveState();
    showToast(`Paid ${fmtMoneyExact(amt)} toward ${d.name}! New bal: ${fmtMoneyExact(d.balance)}.`);
  }
  updateSidebarMeta();
  if (currentView === 'plans') renderPlansView();
  if (currentView === 'accounts') renderAccountsView();
  if (currentView === 'debts') renderDebtsView();
  if (currentView === 'dashboard') renderDashboard();
}

function renderHouseholdMatrix() {
  const card = document.getElementById('householdMatrixCard');
  const tbody = document.getElementById('householdMatrixBody');
  if (!card || !tbody) return;
  if (state.profile.mode !== 'family') {
    card.hidden = true;
    return;
  }
  card.hidden = false;

  const groups = [
    { id: 'joint', label: 'Joint (Shared)', pill: '<span class="owner-pill joint">Joint</span>' },
    ...state.profile.members.map((m, idx) => ({
      id: m.id,
      label: m.name,
      pill: `<span class="owner-pill ${idx % 2 === 1 ? 'personal-alt' : ''}">${escapeHtml(m.name)}</span>`,
    })),
  ];

  const calcRow = (ownerId) => {
    const match = (x) => ownerId === 'all' || x.ownerId === ownerId;
    const accts = (state.accounts || []).filter(match);
    const liquid = accts.filter((a) => (ACCOUNT_TYPES[a.type] || {}).liquid).reduce((s, a) => s + (Number(a.balance) || 0), 0);
    const invest = accts.filter((a) => a.type === 'investment').reduce((s, a) => s + (Number(a.balance) || 0), 0);
    const debts = state.debts.filter((d) => Number(d.balance) > 0 && match(d));
    const bankDebt = debts.filter((d) => getDebtKindInfo(d).id === 'bank').reduce((s, d) => s + Number(d.balance), 0);
    const personalDebt = debts.filter((d) => getDebtKindInfo(d).id !== 'bank').reduce((s, d) => s + Number(d.balance), 0);
    const mins = debts.reduce((s, d) => s + (Number(d.minimum) || 0), 0);
    const bills = (state.subscriptions || []).filter((b) => b.active !== false && match(b)).reduce((s, b) => s + getBillMonthlyAmount(b), 0);
    const netWorth = liquid + invest - (bankDebt + personalDebt);
    return { liquid, invest, bankDebt, personalDebt, bills, mins, netWorth };
  };

  const rowsHtml = groups.map((g) => {
    const r = calcRow(g.id);
    return `
      <tr class="${ownerFilter === g.id ? 'matrix-active-row' : ''}" data-matrix-owner="${escapeHtml(g.id)}">
        <td>${g.pill}</td>
        <td class="num text-green"><strong>${fmtMoney(r.liquid)}</strong></td>
        <td class="num">${fmtMoney(r.invest)}</td>
        <td class="num ${r.bankDebt > 0 ? 'text-red' : ''}">${fmtMoney(r.bankDebt)}</td>
        <td class="num">${fmtMoney(r.personalDebt)}</td>
        <td class="num">${fmtMoney(r.bills)}</td>
        <td class="num">${fmtMoney(r.mins)}</td>
        <td class="num ${r.netWorth >= 0 ? 'text-green' : 'text-red'}"><strong>${fmtMoney(r.netWorth)}</strong></td>
      </tr>`;
  }).join('');

  const tot = calcRow('all');
  tbody.innerHTML = rowsHtml + `
    <tr class="matrix-total-row ${ownerFilter === 'all' ? 'matrix-active-row' : ''}" data-matrix-owner="all">
      <td>Total Household</td>
      <td class="num text-green">${fmtMoney(tot.liquid)}</td>
      <td class="num">${fmtMoney(tot.invest)}</td>
      <td class="num text-red">${fmtMoney(tot.bankDebt)}</td>
      <td class="num">${fmtMoney(tot.personalDebt)}</td>
      <td class="num">${fmtMoney(tot.bills)}</td>
      <td class="num">${fmtMoney(tot.mins)}</td>
      <td class="num ${tot.netWorth >= 0 ? 'text-green' : 'text-red'}">${fmtMoney(tot.netWorth)}</td>
    </tr>`;

  tbody.querySelectorAll('tr').forEach((tr) => {
    tr.addEventListener('click', () => {
      ownerFilter = tr.dataset.matrixOwner;
      renderOwnerFilterBar();
      renderDashboard();
    });
  });
}

function renderAccountCoverageStrip() {
  const el = document.getElementById('accountCoverageStrip');
  if (!el) return;
  const checkings = (state.accounts || []).filter((a) => a.type === 'checking' && matchesOwnerFilter(a));
  if (!checkings.length) { el.innerHTML = ''; return; }
  const dues14 = getUnifiedUpcomingDues(14, false);
  const primaryId = state.accounts.find((a) => a.type === 'checking')?.id;

  el.innerHTML = checkings.map((acct) => {
    const linked = dues14.filter((item) => item.accountId === acct.id || (!item.accountId && acct.id === primaryId));
    const dueTotal = linked.reduce((s, x) => s + x.amount, 0);
    const buffer = (Number(acct.balance) || 0) - dueTotal;
    const isShort = buffer < 0;
    const soonest = linked[0];
    return `
      <div class="cov-card ${isShort ? 'short' : ''}">
        <div>
          <strong>${escapeHtml(acct.name)} ${getOwnerPillHtml(acct.ownerId)}</strong>
          <span>${dueTotal > 0 ? `${fmtMoney(dueTotal)} due in next 14 days (${linked.length} item${linked.length === 1 ? '' : 's'})` : 'No bills due in next 14 days'}</span>
        </div>
        <div style="text-align:right">
          <span class="pill ${isShort ? 'pill-red' : 'pill-green'}">${isShort ? `Short ${fmtMoney(Math.abs(buffer))}` : `Covered +${fmtMoney(buffer)}`}</span>
          ${isShort && soonest ? `<div style="font-size:10.5px;color:var(--red);margin-top:2px">Before ${formatShortWeek(soonest.nextISO)}</div>` : ''}
        </div>
      </div>`;
  }).join('');
}

function openFamilyReportModal() {
  const cashAll = getAccountTotals(false);
  const dmAll = computeDebtMetrics(false);
  const netWorth = cashAll.liquid + cashAll.investment - dmAll.totalBalance;
  const dues30 = getUnifiedUpcomingDues(30, false);
  const duesTotal = dues30.reduce((s, x) => s + x.amount, 0);
  const agg = aggregateCheckins(getCheckinsForRange('4w'));
  const savRec = computeSavingsRecommendations();
  const topTip = savRec.tips[0];
  const todayStr = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

  const owners = state.profile.mode === 'family'
    ? [{ id: 'joint', label: 'Joint (Shared)' }, ...state.profile.members.map((m) => ({ id: m.id, label: m.name }))]
    : [{ id: state.profile.members[0]?.id || 'm1', label: state.profile.householdName }];

  const breakdownRows = owners.map((o) => {
    const ac = (state.accounts || []).filter((a) => a.ownerId === o.id && (ACCOUNT_TYPES[a.type] || {}).liquid).reduce((s, a) => s + (Number(a.balance) || 0), 0);
    const db = state.debts.filter((d) => Number(d.balance) > 0 && d.ownerId === o.id).reduce((s, d) => s + Number(d.balance), 0);
    const bl = (state.subscriptions || []).filter((b) => b.active !== false && b.ownerId === o.id).reduce((s, b) => s + getBillMonthlyAmount(b), 0);
    return `<tr><td><strong>${escapeHtml(o.label)}</strong></td><td class="num text-green">${fmtMoney(ac)}</td><td class="num text-red">${fmtMoney(db)}</td><td class="num">${fmtMoney(bl)}/mo</td><td class="num"><strong>${fmtMoney(ac - db)}</strong></td></tr>`;
  }).join('');

  const topDuesHtml = dues30.slice(0, 6).map((d) => `
    <tr><td>${escapeHtml(d.name)}</td><td>${escapeHtml(getOwnerLabel(d.ownerId))}</td><td>${formatShortWeek(d.nextISO)}</td><td class="num"><strong>${fmtMoneyExact(d.amount)}</strong></td></tr>`).join('');

  document.getElementById('familyReportContent').innerHTML = `
    <div class="report-sheet">
      <div class="report-header">
        <div>
          <h3>${escapeHtml(state.profile.householdName)} — Monthly Family Snapshot</h3>
          <span>Generated privately by TrackCash · ${todayStr}</span>
        </div>
        <span class="pill pill-green">100% Private</span>
      </div>

      <div class="report-kpi-row">
        <div class="report-kpi"><span>Liquid Cash</span><strong class="text-green">${fmtMoney(cashAll.liquid)}</strong></div>
        <div class="report-kpi"><span>Investments</span><strong>${fmtMoney(cashAll.investment)}</strong></div>
        <div class="report-kpi"><span>Total Debt</span><strong class="text-red">${fmtMoney(dmAll.totalBalance)}</strong></div>
        <div class="report-kpi"><span>Net Worth</span><strong class="${netWorth >= 0 ? 'text-green' : 'text-red'}">${fmtMoney(netWorth)}</strong></div>
      </div>

      <div>
        <h4 class="report-section-title">Individual &amp; Joint Breakdown</h4>
        <table class="data-table" style="min-width:100%">
          <thead><tr><th>Owner</th><th class="num">Cash</th><th class="num">Debt</th><th class="num">Bills / Mo</th><th class="num">Net Cash − Debt</th></tr></thead>
          <tbody>${breakdownRows}</tbody>
        </table>
      </div>

      <div class="grid-2col" style="gap:14px">
        <div class="report-kpi">
          <span>Last 4 Weeks Cash Flow</span>
          <strong class="${agg.leftover >= 0 ? 'text-green' : 'text-red'}">${agg.leftover >= 0 ? '+' : ''}${fmtMoney(agg.leftover)}</strong>
          <div class="field-hint mt-12">In: ${fmtMoney(agg.income)} · Out: ${fmtMoney(agg.outflows)} · Money Kept: ${agg.wealthRate.toFixed(1)}%</div>
        </div>
        <div class="report-kpi">
          <span>Next 30 Days Dues Total</span>
          <strong>${fmtMoney(duesTotal)}</strong>
          <div class="field-hint mt-12">${dues30.length} upcoming bills &amp; debt minimums</div>
        </div>
      </div>

      ${topDuesHtml ? `
      <div>
        <h4 class="report-section-title">Next Due Dates</h4>
        <table class="data-table" style="min-width:100%">
          <thead><tr><th>Item</th><th>Owner</th><th>Due Date</th><th class="num">Amount</th></tr></thead>
          <tbody>${topDuesHtml}</tbody>
        </table>
      </div>` : ''}

      ${topTip ? `
      <div class="readonly-banner">
        <span class="pill pill-green">+${fmtMoney(topTip.monthlySave)}/mo</span>
        <span><strong>Biggest Saving Opportunity:</strong> ${escapeHtml(topTip.title)} — ${escapeHtml(topTip.swap)}</span>
      </div>` : ''}
    </div>
  `;
  openModal('familyReportModal');
}

/* ==================== OVERVIEW DASHBOARD ==================== */
function renderDashboard() {
  const rangeCheckins = getCheckinsForRange(dashboardRange);
  const agg = aggregateCheckins(rangeCheckins);
  const dm = computeDebtMetrics(true);
  const sim = simulatePayoff(dm.active, state.settings.extraMonthlyPayment, state.settings.payoffStrategy);
  const cash = getEffectiveCashOnHand();
  const acctTot = getAccountTotals(true);
  const savRec = computeSavingsRecommendations();

  document.getElementById('kpiCashOnHand').textContent = fmtMoney(cash);
  const netPos = cash - dm.totalBalance;
  document.getElementById('kpiCashMeta').textContent = acctTot.count && state.syncCashFromAccounts
    ? `Synced from ${acctTot.count} bank acct${acctTot.count === 1 ? '' : 's'} · Net ${fmtMoney(netPos)}`
    : `Net position: ${fmtMoney(netPos)} (Cash − Debt)`;

  document.getElementById('kpiTotalDebt').textContent = fmtMoney(dm.totalBalance);
  document.getElementById('kpiAprBadge').textContent = `${dm.weightedApr.toFixed(1)}% avg`;
  document.getElementById('kpiDebtMeta').textContent = `Bank ${fmtMoney(dm.bankBalance)} · Personal/0% ${fmtMoney(dm.personalBalance + dm.promoBalance)}`;

  const rangeLabels = { latest: 'Latest Week', '4w': 'Last 4 Weeks', all: `All ${rangeCheckins.length} Weeks` };
  document.getElementById('kpiNetFlowLabel').textContent = `Net Cash (${rangeLabels[dashboardRange]})`;
  document.getElementById('kpiNetFlow').textContent = fmtMoney(agg.leftover);
  const netPill = document.getElementById('kpiNetFlowPill');
  if (agg.leftover >= 0) {
    netPill.textContent = 'Surplus';
    netPill.className = 'pill pill-green';
    document.getElementById('kpiNetFlow').classList.remove('text-red');
  } else {
    netPill.textContent = 'Deficit';
    netPill.className = 'pill pill-red';
    document.getElementById('kpiNetFlow').classList.add('text-red');
  }
  document.getElementById('kpiNetFlowMeta').textContent = `In ${fmtMoney(agg.income)} · Out ${fmtMoney(agg.outflows)}`;

  document.getElementById('kpiWealthRate').textContent = `${agg.wealthRate.toFixed(1)}%`;
  document.getElementById('kpiDebtFreePill').textContent = dm.active.length ? `Free ${formatMonthsToDate(sim.months, sim.capped)}` : 'Debt-Free';
  document.getElementById('kpiWealthMeta').textContent = `${fmtMoney(agg.savings + agg.debt)} saved & paid on debt`;

  renderInsights(agg, dm, rangeCheckins.length, cash);
  renderHouseholdMatrix();

  // Dashboard Save & Reduce teaser
  const teaser = document.getElementById('dashboardSavingsTeaser');
  if (savRec.tips.length) {
    teaser.hidden = false;
    teaser.innerHTML = `
      <div>
        <strong>TrackCash found ~${fmtMoney(savRec.totalMonthlySave)}/mo (${fmtMoney(savRec.totalMonthlySave * 12)}/yr) in potential savings</strong>
        <span>Top move: ${escapeHtml(savRec.tips[0].title)} — plus Google Search swaps to cheaper alternatives.</span>
      </div>
      <button class="btn btn-teaser btn-sm" type="button" onclick="navigate('savings')">See ${savRec.tips.length} Saving Ideas &rarr;</button>
    `;
  } else {
    teaser.hidden = true;
  }

  // Flow Totals & Sankey
  document.getElementById('flowSubtitle').textContent = rangeCheckins.length
    ? `Showing ${rangeCheckins.length} week${rangeCheckins.length === 1 ? '' : 's'} (${formatShortWeek(rangeCheckins[0].weekStart)} – ${formatShortWeek(addDaysISO(rangeCheckins[rangeCheckins.length - 1].weekStart, 6))})`
    : 'Log your first weekly check-in to map your money flow';

  document.getElementById('flowTotals').innerHTML = `
    <div class="flow-stat"><div class="flow-stat-label">Income</div><div class="flow-stat-val text-green">${fmtMoney(agg.income)}</div></div>
    <div class="flow-stat"><div class="flow-stat-label">Spent &amp; Debt</div><div class="flow-stat-val text-red">${fmtMoney(agg.spendAndDebt)}</div></div>
    <div class="flow-stat"><div class="flow-stat-label">Saved</div><div class="flow-stat-val text-green">${fmtMoney(agg.savings)}</div></div>
  `;

  renderCashFlowSankey(document.getElementById('sankeyChart'), agg);

  const legendItems = [
    { label: 'Essentials', val: agg.essentials, color: '#2F6690' },
    { label: 'Debt Payments', val: agg.debt, color: '#B84A39' },
    { label: 'Lifestyle', val: agg.lifestyle, color: '#C98A2C' },
    { label: 'Savings', val: agg.savings, color: '#1B7A54' },
    { label: 'Leftover Cash', val: Math.max(0, agg.leftover), color: '#3FA776' },
  ];
  document.getElementById('flowLegend').innerHTML = legendItems
    .map((it) => {
      const pct = agg.income > 0 ? ((it.val / agg.income) * 100).toFixed(0) : 0;
      return `<span class="lg-item"><i style="background:${it.color}"></i>${it.label}: <strong>${fmtMoney(it.val)}</strong> (${pct}%)</span>`;
    })
    .join('');

  const trendSeries = getSortedCheckinsAsc().slice(-8).map((ci) => {
    const t = computeCheckinTotals(ci);
    return { label: formatShortWeek(ci.weekStart), income: t.income, spendAndDebt: t.spendAndDebt, savings: t.savings, net: t.leftover };
  });
  renderWeeklyTrendChart(document.getElementById('trendChart'), trendSeries);

  const spendItems = Object.entries(agg.byCategory)
    .map(([id, value]) => ({ cat: getCategoryById(id), value }))
    .filter((x) => x.cat.group !== 'savings' && x.value > 0);
  if (agg.debt > 0) spendItems.push({ cat: { id: '_debt', label: 'Debt Payments', color: '#B84A39' }, value: agg.debt });
  spendItems.sort((a, b) => b.value - a.value);
  const totalSpend = spendItems.reduce((s, x) => s + x.value, 0);

  const donutSegs = spendItems.slice(0, 6).map((x) => ({ label: x.cat.label, value: x.value, color: x.cat.color }));
  const otherVal = spendItems.slice(6).reduce((s, x) => s + x.value, 0);
  if (otherVal > 0) donutSegs.push({ label: 'Other categories', value: otherVal, color: '#94A69E' });
  renderDonutChart(document.getElementById('donutChart'), donutSegs, 'TOTAL OUT', fmtCompactMoney(totalSpend));

  const barsEl = document.getElementById('categoryBars');
  barsEl.innerHTML = spendItems.length
    ? spendItems.slice(0, 7).map((item) => {
      const pct = totalSpend > 0 ? (item.value / totalSpend) * 100 : 0;
      return `
        <div class="cat-bar-row">
          <div class="cat-bar-head">
            <span class="cat-bar-name"><i class="cat-dot" style="background:${item.cat.color}"></i>${escapeHtml(item.cat.label)}</span>
            <span class="cat-bar-val">${fmtMoney(item.value)} · ${pct.toFixed(0)}%</span>
          </div>
          <div class="cat-bar-track"><div class="cat-bar-fill" style="width:${pct}%;background:${item.cat.color}"></div></div>
        </div>`;
    }).join('')
    : `<p class="field-hint">No spending recorded for this range.</p>`;

  // Debt Snapshot
  const snapEl = document.getElementById('debtSnapshotList');
  if (!dm.active.length) {
    snapEl.innerHTML = `<div class="empty-state"><strong>No active debts listed</strong><p>Use the Debt Checklist Wizard to list Bank and Personal 0% debts.</p><button class="btn btn-primary btn-sm" type="button" onclick="openWizardModal()">Open Debt Wizard</button></div>`;
  } else {
    const topDebts = [...dm.active].sort((a, b) => (Number(b.apr) || 0) - (Number(a.apr) || 0) || b.balance - a.balance).slice(0, 5);
    snapEl.innerHTML = `<div class="snap-list">${topDebts.map((d) => {
      const kind = getDebtKindInfo(d);
      const effApr = kind.id === 'bank' ? (Number(d.apr) || 0) : 0;
      const moInt = ((Number(d.balance) * effApr) / 100) / 12;
      return `
        <div class="snap-row">
          <div class="snap-row-main">
            <div class="snap-row-title">${escapeHtml(d.name)} <span class="pill ${kind.badge}">${kind.short}</span></div>
            <div class="snap-row-sub">Min ${fmtMoney(d.minimum)}/mo · ${moInt > 0 ? `~${fmtMoney(moInt)}/mo interest` : '$0 interest'}</div>
          </div>
          <div class="snap-row-right">
            <div class="snap-row-amt">${fmtMoney(d.balance)}</div>
            <span class="pill ${effApr >= 15 ? 'pill-red' : effApr === 0 ? 'pill-green' : 'pill-neutral'}">${effApr.toFixed(2)}% APR</span>
          </div>
        </div>`;
    }).join('')}</div>`;
  }

  // Recent Check-Ins Snapshot
  const recEl = document.getElementById('recentCheckinsList');
  const recent = getSortedCheckinsDesc().slice(0, 5);
  recEl.innerHTML = recent.length
    ? `<div class="snap-list">${recent.map((ci) => {
      const t = computeCheckinTotals(ci);
      return `
        <div class="snap-row">
          <div class="snap-row-main">
            <div class="snap-row-title">${formatWeekRange(ci.weekStart)}</div>
            <div class="snap-row-sub">In ${fmtMoney(t.income)} · Spend &amp; Debt ${fmtMoney(t.spendAndDebt)} · Saved ${fmtMoney(t.savings)}</div>
          </div>
          <div class="snap-row-right">
            <div class="snap-row-amt ${t.leftover >= 0 ? 'text-green' : 'text-red'}">${t.leftover >= 0 ? '+' : ''}${fmtMoney(t.leftover)}</div>
            <button class="action-link" type="button" onclick="openCheckinWeek('${ci.weekStart}')">Edit</button>
          </div>
        </div>`;
    }).join('')}</div>`
    : `<div class="empty-state"><strong>No weekly check-ins yet</strong><p>Start your first weekly check-in or import a bank CSV.</p><button class="btn btn-primary btn-sm" type="button" onclick="navigate('checkin')">Start Check-In</button></div>`;
}

function renderInsights(agg, dm, weekCount, cash) {
  const el = document.getElementById('insightsStrip');
  const insights = [];

  const topCat = Object.entries(agg.byCategory)
    .map(([id, val]) => ({ cat: getCategoryById(id), val }))
    .filter((x) => x.cat.group !== 'savings')
    .sort((a, b) => b.val - a.val)[0];

  if (topCat && agg.income > 0) {
    const share = ((topCat.val / agg.income) * 100).toFixed(0);
    insights.push({
      tone: share >= 35 ? 'warn' : 'good',
      glyph: '$',
      title: `Top Spend: ${topCat.cat.label} (${share}% of income)`,
      body: `${fmtMoney(topCat.val)} over the selected ${weekCount} week${weekCount === 1 ? '' : 's'}.`,
    });
  } else {
    insights.push({
      tone: 'good',
      glyph: '✓',
      title: '100% Private Local Tracking',
      body: 'Log weekly income and spending to reveal your biggest cash drivers.',
    });
  }

  const highestBank = [...dm.bankDebts].sort((a, b) => (Number(b.apr) || 0) - (Number(a.apr) || 0))[0];
  if (highestBank && Number(highestBank.apr) > 0) {
    const cost = ((Number(highestBank.balance) * Number(highestBank.apr)) / 100) / 12;
    insights.push({
      tone: Number(highestBank.apr) >= 15 ? 'alert' : 'warn',
      glyph: '%',
      title: `Highest Bank APR: ${highestBank.name}`,
      body: `${Number(highestBank.apr).toFixed(2)}% APR costs ~${fmtMoney(cost)}/mo in interest.`,
    });
  } else {
    insights.push({
      tone: 'good',
      glyph: '★',
      title: dm.personalBalance > 0 ? 'Only 0% Personal Debt Active' : 'Zero Bank Interest Cost',
      body: 'None of your active balances currently charge interest.',
    });
  }

  const goal = Math.max(1, Number(state.emergencyGoal) || 10000);
  const pct = Math.min(100, (cash / goal) * 100);
  insights.push({
    tone: pct >= 75 ? 'good' : pct >= 35 ? 'warn' : 'alert',
    glyph: '↗',
    title: `Cash Buffer: ${pct.toFixed(0)}% of Goal`,
    body: `${fmtMoney(cash)} available toward your ${fmtMoney(goal)} emergency target.`,
  });

  el.innerHTML = insights.map((ins) => `
    <div class="insight-card ${ins.tone === 'warn' ? 'warn' : ins.tone === 'alert' ? 'alert' : ''}">
      <div class="insight-dot" aria-hidden="true">${ins.glyph}</div>
      <div>
        <div class="insight-title">${escapeHtml(ins.title)}</div>
        <div class="insight-body">${escapeHtml(ins.body)}</div>
      </div>
    </div>`).join('');
}

/* ==================== BANK ACCOUNTS VIEW ==================== */
function renderAccountsView() {
  const tot = getAccountTotals(true);
  const visibleAccts = (state.accounts || []).filter(matchesOwnerFilter);
  document.getElementById('acctLiquidTotal').textContent = fmtMoney(tot.liquid);
  document.getElementById('acctSavingsTotal').textContent = fmtMoney(tot.savings);
  document.getElementById('acctAvgApy').textContent = `Avg ${tot.avgSavingsApy.toFixed(2)}% APY earned`;
  document.getElementById('acctInvestTotal').textContent = fmtMoney(tot.investment);
  document.getElementById('acctCountTotal').textContent = tot.count;

  const csvSyncedCount = visibleAccts.filter((a) => a.lastSynced).length;
  const staleCount = visibleAccts.filter((a) => getFreshnessInfo(a).cls === 'stale').length;
  document.getElementById('acctSyncMeta').textContent = `${csvSyncedCount} synced · ${tot.count - csvSyncedCount} manual · Local only`;
  const freshMeta = document.getElementById('accountsFreshnessMeta');
  if (freshMeta) {
    freshMeta.textContent = staleCount > 0
      ? `${staleCount} account${staleCount === 1 ? '' : 's'} need a balance refresh (>14 days old)`
      : 'All visible accounts updated recently · 14-day cash coverage below';
  }
  renderAccountCoverageStrip();

  const grid = document.getElementById('accountsGrid');
  if (!visibleAccts.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><strong>No bank accounts in this view</strong><p>Add Joint or Personal checking, savings, cash, or brokerage accounts (masked last 4 digits only).</p><button class="btn btn-primary btn-sm" type="button" onclick="openAccountModal(null)">+ Add Bank Account</button></div>`;
    return;
  }

  grid.innerHTML = visibleAccts.map((a) => {
    const info = ACCOUNT_TYPES[a.type] || ACCOUNT_TYPES.checking;
    const syncBadge = a.lastSynced ? `<span class="pill pill-green">CSV · ${escapeHtml(a.lastSynced)}</span>` : `<span class="pill ${info.badge}">${escapeHtml(info.label)}</span>`;
    return `
      <div class="acct-card">
        <div class="acct-card-top">
          <div>
            <div class="acct-inst">${escapeHtml(a.institution)} ${getOwnerPillHtml(a.ownerId)}</div>
            <div class="acct-name">${escapeHtml(a.name)}</div>
          </div>
          ${syncBadge}
        </div>
        <div class="acct-balance">${fmtMoneyExact(a.balance)}</div>
        <div class="acct-meta">
          <span class="acct-mask">${a.last4 ? `•••• ${escapeHtml(a.last4)}` : 'Unnumbered'}</span>
          ${getFreshnessDotHtml(a)}
        </div>
        ${a.note ? `<div class="field-hint">${escapeHtml(a.note)}</div>` : ''}
        <div class="acct-actions">
          <button class="btn btn-outline btn-sm" type="button" onclick="openCsvConnectModal('${a.id}')">Connect CSV</button>
          <button class="action-link" type="button" onclick="openAccountModal('${a.id}')">Edit</button>
          <button class="action-link danger" type="button" onclick="deleteAccount('${a.id}')">Delete</button>
        </div>
      </div>`;
  }).join('');
}

function openAccountModal(acctId = null) {
  const form = document.getElementById('accountForm');
  form.reset();
  if (acctId) {
    const a = state.accounts.find((x) => x.id === acctId);
    if (!a) return;
    document.getElementById('accountModalTitle').textContent = 'Edit Bank Account';
    document.getElementById('acctEditId').value = a.id;
    document.getElementById('acctInstitution').value = a.institution;
    document.getElementById('acctNickname').value = a.name;
    document.getElementById('acctType').value = a.type;
    document.getElementById('acctLast4').value = a.last4 || '';
    document.getElementById('acctBalance').value = a.balance;
    document.getElementById('acctApy').value = a.apy ?? 0;
    document.getElementById('acctNote').value = a.note || '';
    populateOwnerSelect('acctOwner', a.ownerId);
  } else {
    document.getElementById('accountModalTitle').textContent = 'Add Bank Account';
    document.getElementById('acctEditId').value = '';
    populateOwnerSelect('acctOwner', ownerFilter !== 'all' ? ownerFilter : (state.profile.mode === 'family' ? 'joint' : state.profile.members[0]?.id));
  }
  openModal('accountModal');
}

function deleteAccount(acctId) {
  const a = state.accounts.find((x) => x.id === acctId);
  if (!a) return;
  if (!confirm(`Remove "${a.institution} — ${a.name}"?`)) return;
  state.accounts = state.accounts.filter((x) => x.id !== acctId);
  saveState();
  renderAccountsView();
  updateSidebarMeta();
  showToast('Account removed.');
}

/* ==================== PRIVATE BANK CSV CONNECT ==================== */
function openCsvConnectModal(preferredAcctId = null) {
  parsedCsvResult = null;
  document.getElementById('csvFileInput').value = '';
  document.getElementById('btnApplyCsvToCheckin').disabled = true;
  document.getElementById('csvPreviewMeta').textContent = 'No file loaded';
  document.getElementById('csvPreviewArea').innerHTML = `<div class="empty-state"><strong>Choose a CSV file to preview</strong><p>Auto-categorizes groceries, dining, gas, utilities, subscriptions, and paychecks locally.</p></div>`;

  const sel = document.getElementById('csvTargetAccount');
  sel.innerHTML = state.accounts.length
    ? state.accounts.map((a) => `<option value="${a.id}">${escapeHtml(a.institution)} — ${escapeHtml(a.name)} ${a.last4 ? `(•••• ${escapeHtml(a.last4)})` : ''}</option>`).join('')
    : `<option value="">Unlinked statement (import to check-in only)</option>`;
  if (preferredAcctId) sel.value = preferredAcctId;
  openModal('csvConnectModal');
}

function parseCsvLine(line) {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function parseAmountVal(raw) {
  if (raw === undefined || raw === null || raw === '') return NaN;
  const cleaned = String(raw).replace(/[$,\s]/g, '').replace(/^\((.*)\)$/, '-$1');
  return Number(cleaned);
}

function autoCategorizeMerchant(desc) {
  const lower = String(desc || '').toLowerCase();
  for (const rule of CSV_MERCHANT_RULES) {
    if (rule.words.some((w) => lower.includes(w))) return rule.cat;
  }
  return 'travel_misc';
}

function parseBankCsvText(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return null;

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const dateIdx = headers.findIndex((h) => h.includes('date'));
  const descIdx = headers.findIndex((h) => h.includes('desc') || h.includes('merchant') || h.includes('name') || h.includes('memo') || h.includes('payee'));
  const amtIdx = headers.findIndex((h) => h === 'amount' || h.includes('amount'));
  const debitIdx = headers.findIndex((h) => h.includes('debit') || h.includes('withdraw') || h.includes('outflow'));
  const creditIdx = headers.findIndex((h) => h.includes('credit') || h.includes('deposit') || h.includes('inflow'));

  const txns = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < 2) continue;
    const desc = cols[descIdx >= 0 ? descIdx : 1] || cols[0] || 'Transaction';
    const date = cols[dateIdx >= 0 ? dateIdx : 0] || '';
    let amt = NaN;
    if (amtIdx >= 0) {
      amt = parseAmountVal(cols[amtIdx]);
    } else if (debitIdx >= 0 || creditIdx >= 0) {
      const dr = debitIdx >= 0 ? parseAmountVal(cols[debitIdx]) : 0;
      const cr = creditIdx >= 0 ? parseAmountVal(cols[creditIdx]) : 0;
      amt = (Number.isFinite(cr) ? Math.abs(cr) : 0) - (Number.isFinite(dr) ? Math.abs(dr) : 0);
    }
    if (!Number.isFinite(amt) || amt === 0) continue;
    const isIncome = amt > 0;
    txns.push({
      date,
      desc,
      amount: Math.abs(amt),
      signed: amt,
      type: isIncome ? 'income' : 'expense',
      category: isIncome ? 'income' : autoCategorizeMerchant(desc),
    });
  }
  return txns;
}

function handleCsvUpload(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const txns = parseBankCsvText(String(reader.result || ''));
    if (!txns || !txns.length) {
      document.getElementById('csvPreviewArea').innerHTML = `<div class="empty-state"><strong>Could not parse transactions</strong><p>Make sure the CSV has headers like Date, Description, Amount (or Debit/Credit).</p></div>`;
      document.getElementById('btnApplyCsvToCheckin').disabled = true;
      return;
    }
    parsedCsvResult = txns;
    const totalIn = txns.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const totalOut = txns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

    document.getElementById('csvPreviewMeta').textContent = `${txns.length} transactions ready`;
    document.getElementById('btnApplyCsvToCheckin').disabled = false;

    const rowsHtml = txns.slice(0, 25).map((t) => `
      <tr>
        <td>${escapeHtml(t.date || '—')}</td>
        <td>${escapeHtml(t.desc)}</td>
        <td><span class="pill ${t.type === 'income' ? 'pill-green' : 'pill-neutral'}">${t.type === 'income' ? 'Income' : escapeHtml(getCategoryById(t.category).label)}</span></td>
        <td class="num ${t.type === 'income' ? 'text-green' : 'text-red'}"><strong>${t.type === 'income' ? '+' : '-'}${fmtMoneyExact(t.amount)}</strong></td>
      </tr>`).join('');

    document.getElementById('csvPreviewArea').innerHTML = `
      <div class="csv-summary-bar">
        <span>Inflows: <strong class="text-green">+${fmtMoneyExact(totalIn)}</strong></span>
        <span>Outflows: <strong class="text-red">-${fmtMoneyExact(totalOut)}</strong></span>
        <span>Net: <strong>${fmtMoneyExact(totalIn - totalOut)}</strong></span>
      </div>
      <div class="table-wrap" style="max-height:260px;overflow:auto">
        <table class="data-table" style="min-width:520px">
          <thead><tr><th>Date</th><th>Description</th><th>Auto Category</th><th class="num">Amount</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      ${txns.length > 25 ? `<p class="field-hint mt-12">Showing first 25 of ${txns.length} rows. All ${txns.length} rows will be imported.</p>` : ''}
    `;
  };
  reader.readAsText(file);
}

function applyCsvToWeeklyCheckin() {
  if (!parsedCsvResult || !parsedCsvResult.length) return;
  const acctId = document.getElementById('csvTargetAccount').value;
  if (acctId) {
    const acct = state.accounts.find((a) => a.id === acctId);
    if (acct) {
      const today = new Date();
      acct.lastSynced = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      acct.status = 'CSV Connected';
    }
  }
  saveState();

  closeModal('csvConnectModal');
  navigate('checkin');

  // Populate draft with parsed transactions
  if (!checkinDraft) checkinDraft = createEmptyDraft(checkinWeekStart);
  const incRows = parsedCsvResult.filter((t) => t.type === 'income');
  if (incRows.length) {
    checkinDraft.income = checkinDraft.income.filter((r) => (Number(r.amount) || 0) > 0);
    incRows.forEach((t) => {
      checkinDraft.income.push({ id: makeId('inc'), source: t.desc.slice(0, 40), amount: Number(t.amount.toFixed(2)), note: `CSV ${t.date}`.trim() });
    });
  }
  parsedCsvResult.filter((t) => t.type === 'expense').forEach((t) => {
    if (!checkinDraft.categories[t.category]) checkinDraft.categories[t.category] = { amount: '', items: [] };
    checkinDraft.categories[t.category].items.push({ desc: t.desc.slice(0, 45), amount: Number(t.amount.toFixed(2)) });
    expandedCats.add(t.category);
  });

  renderCheckinIncomeRows();
  renderCheckinCategoryGroup('essentials', 'ciEssentialsRows');
  renderCheckinDebtRows();
  renderCheckinCategoryGroup('lifestyle', 'ciLifestyleRows');
  renderCheckinCategoryGroup('savings', 'ciSavingsRows');
  updateCheckinSummary();
  showToast(`Loaded ${parsedCsvResult.length} bank transactions into Weekly Check-In!`);
}

/* ==================== WEEKLY CHECK-IN ==================== */
function createEmptyDraft(weekStart) {
  return {
    weekStart,
    income: [{ id: makeId('inc'), source: 'Primary Paycheck', amount: '', note: '' }],
    categories: {},
    debtPayments: {},
    notes: '',
  };
}

function openCheckinWeek(weekStart) {
  checkinWeekStart = weekStart;
  navigate('checkin');
}

function loadCheckinWeek(weekStart) {
  checkinWeekStart = getWeekStart(weekStart);
  const existing = state.checkins.find((c) => c.weekStart === checkinWeekStart);
  if (existing) {
    checkinDraft = JSON.parse(JSON.stringify(existing));
    document.getElementById('checkinSavedStatus').textContent = 'Editing saved week';
    document.getElementById('checkinSavedStatus').className = 'pill pill-blue';
  } else {
    checkinDraft = createEmptyDraft(checkinWeekStart);
    document.getElementById('checkinSavedStatus').textContent = 'New check-in';
    document.getElementById('checkinSavedStatus').className = 'pill pill-green';
  }

  expandedCats = new Set();
  Object.entries(checkinDraft.categories || {}).forEach(([catId, val]) => {
    if (Array.isArray(val.items) && val.items.length > 0) expandedCats.add(catId);
  });

  document.getElementById('checkinWeekLabel').textContent = `Week of ${formatWeekRange(checkinWeekStart)}`;
  document.getElementById('checkinDateInput').value = checkinWeekStart;
  document.getElementById('ciNotes').value = checkinDraft.notes || '';
  document.getElementById('ciSyncDebtBalance').checked = !existing;

  renderCheckinIncomeRows();
  renderCheckinCategoryGroup('essentials', 'ciEssentialsRows');
  renderCheckinDebtRows();
  renderCheckinCategoryGroup('lifestyle', 'ciLifestyleRows');
  renderCheckinCategoryGroup('savings', 'ciSavingsRows');
  updateCheckinSummary();
  setCheckinMode(existing ? 'detailed' : 'quick');
  syncQuickInputsFromDraft();
}

function setCheckinMode(mode) {
  checkinMode = mode === 'detailed' ? 'detailed' : 'quick';
  document.querySelectorAll('#checkinModeToggle .seg-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.cimode === checkinMode);
  });
  document.getElementById('checkinQuickPanel').hidden = checkinMode !== 'quick';
  document.getElementById('checkinDetailedPanel').hidden = checkinMode !== 'detailed';
  if (checkinMode === 'quick') syncQuickInputsFromDraft();
}

function getBillsDueInWeek(weekStartISO) {
  const weekEndISO = addDaysISO(weekStartISO, 6);
  const dueExact = (state.subscriptions || []).filter((b) => {
    if (b.active === false) return false;
    const nextISO = getNextOccurrenceISO(b.nextDate, b.frequency);
    return nextISO >= weekStartISO && nextISO <= weekEndISO;
  });
  if (dueExact.length) {
    return { total: dueExact.reduce((s, b) => s + (Number(b.amount) || 0), 0), count: dueExact.length, label: `${dueExact.length} bill${dueExact.length === 1 ? '' : 's'} due this week` };
  }
  const avgWeekly = (state.subscriptions || []).filter((b) => b.active !== false).reduce((s, b) => s + getBillMonthlyAmount(b), 0) / 4.33;
  return { total: Math.round(avgWeekly * 100) / 100, count: 0, label: 'weekly share of active bills' };
}

function syncQuickInputsFromDraft() {
  const t = computeCheckinTotals(checkinDraft);
  document.getElementById('qciIncome').value = t.income > 0 ? t.income : '';
  document.getElementById('qciEssentials').value = t.essentials > 0 ? t.essentials : '';
  document.getElementById('qciLifestyle').value = t.lifestyle > 0 ? t.lifestyle : '';
  document.getElementById('qciSaved').value = (t.savings + t.debt) > 0 ? (t.savings + t.debt) : '';
  const due = getBillsDueInWeek(checkinWeekStart);
  const hint = document.getElementById('qciBillsHint');
  const fillBtn = document.getElementById('btnQuickFillBills');
  if (hint) hint.textContent = due.total > 0 ? `Est. ${fmtMoney(due.total)} (${due.label})` : 'Rent, groceries, utilities, gas';
  if (fillBtn) {
    fillBtn.textContent = due.total > 0 ? `Fill Due Bills (${fmtMoney(due.total)})` : 'Fill Due Bills';
    fillBtn.disabled = due.total <= 0;
  }
  updateQuickSummary();
}

function updateQuickSummary() {
  const inc = Number(document.getElementById('qciIncome').value) || 0;
  const ess = Number(document.getElementById('qciEssentials').value) || 0;
  const life = Number(document.getElementById('qciLifestyle').value) || 0;
  const sav = Number(document.getElementById('qciSaved').value) || 0;
  const left = inc - (ess + life + sav);
  document.getElementById('qciLeftover').textContent = fmtMoneyExact(left);
  document.getElementById('qciResultBox').classList.toggle('negative', left < 0);
}

function saveQuickCheckin() {
  const inc = Number(document.getElementById('qciIncome').value) || 0;
  const ess = Number(document.getElementById('qciEssentials').value) || 0;
  const life = Number(document.getElementById('qciLifestyle').value) || 0;
  const sav = Number(document.getElementById('qciSaved').value) || 0;

  if (inc === 0 && ess === 0 && life === 0 && sav === 0) {
    return showToast('Enter at least one amount before saving.', true);
  }
  checkinDraft = {
    weekStart: checkinWeekStart,
    income: inc > 0 ? [{ id: makeId('inc'), source: 'Weekly Income', amount: inc, note: 'Quick Check-In' }] : [],
    categories: {
      ...(ess > 0 ? { housing: { amount: ess, items: [] } } : {}),
      ...(life > 0 ? { dining: { amount: life, items: [] } } : {}),
      ...(sav > 0 ? { emergency_fund: { amount: sav, items: [] } } : {}),
    },
    debtPayments: {},
    notes: 'Quick 30-second check-in',
  };
  document.getElementById('ciNotes').value = 'Quick 30-second check-in';
  saveCurrentCheckin();
}

function renderCheckinIncomeRows() {
  const container = document.getElementById('ciIncomeRows');
  if (!checkinDraft.income.length) checkinDraft.income.push({ id: makeId('inc'), source: 'Primary Paycheck', amount: '', note: '' });
  container.innerHTML = checkinDraft.income.map((row, idx) => `
    <div class="income-row" data-idx="${idx}">
      <input type="text" class="input inc-source" value="${escapeHtml(row.source)}" placeholder="Income source (e.g., Paycheck)" />
      <div class="input-prefix-wrap">
        <span>$</span>
        <input type="number" class="input inc-amount" min="0" step="0.01" value="${row.amount !== '' && row.amount !== undefined ? row.amount : ''}" placeholder="0.00" />
      </div>
      <input type="text" class="input inc-note" value="${escapeHtml(row.note || '')}" placeholder="Note (optional)" />
      <button class="row-del-btn inc-del" type="button" title="Remove row">&times;</button>
    </div>`).join('');

  container.querySelectorAll('.income-row').forEach((el) => {
    const idx = Number(el.dataset.idx);
    el.querySelector('.inc-source').addEventListener('input', (e) => { checkinDraft.income[idx].source = e.target.value; });
    el.querySelector('.inc-note').addEventListener('input', (e) => { checkinDraft.income[idx].note = e.target.value; });
    el.querySelector('.inc-amount').addEventListener('input', (e) => {
      checkinDraft.income[idx].amount = e.target.value === '' ? '' : Number(e.target.value);
      updateCheckinSummary();
    });
    el.querySelector('.inc-del').addEventListener('click', () => {
      checkinDraft.income.splice(idx, 1);
      renderCheckinIncomeRows();
      updateCheckinSummary();
    });
  });
}

function renderCheckinCategoryGroup(groupKey, containerId) {
  const container = document.getElementById(containerId);
  const cats = EXPENSE_GROUPS[groupKey];
  container.innerHTML = cats.map((cat) => {
    const entry = checkinDraft.categories[cat.id] || { amount: '', items: [] };
    const isExpanded = expandedCats.has(cat.id);
    const hasItems = Array.isArray(entry.items) && entry.items.length > 0;
    const computedVal = hasItems ? entry.items.reduce((s, it) => s + (Number(it.amount) || 0), 0) : (entry.amount ?? '');

    const subitemsHtml = isExpanded ? `
      <div class="cat-items-list">
        ${(entry.items || []).map((it, ii) => `
          <div class="cat-subitem" data-item-idx="${ii}">
            <input type="text" class="input input-sm sub-desc" value="${escapeHtml(it.desc || '')}" placeholder="Item description" />
            <input type="number" class="input input-sm sub-amt" min="0" step="0.01" value="${it.amount !== '' && it.amount !== undefined ? it.amount : ''}" placeholder="0.00" />
            <button class="row-del-btn sub-del" type="button" title="Delete item">&times;</button>
          </div>`).join('')}
        <button class="btn btn-ghost btn-sm add-subitem-btn" type="button">+ Add itemized purchase</button>
      </div>` : '';

    return `
      <div class="cat-entry" data-cat-id="${cat.id}">
        <div class="cat-entry-main">
          <div class="cat-entry-info">
            <div class="cat-badge-dot" style="background:${cat.color}">${cat.icon}</div>
            <div>
              <div class="cat-entry-name">${escapeHtml(cat.label)}</div>
              <div class="cat-entry-hint">${escapeHtml(cat.hint)}</div>
            </div>
          </div>
          <div class="input-prefix-wrap">
            <span>$</span>
            <input type="number" class="input cat-amt-input" min="0" step="0.01" value="${computedVal !== '' && computedVal !== 0 ? Number(computedVal) : ''}" placeholder="0.00" ${hasItems ? 'readonly title="Auto-summed from itemized entries"' : ''} />
          </div>
          <button class="item-toggle-btn" type="button">${isExpanded ? 'Hide items' : '+ item'}</button>
        </div>
        ${subitemsHtml}
      </div>`;
  }).join('');

  container.querySelectorAll('.cat-entry').forEach((el) => {
    const catId = el.dataset.catId;
    const ensureEntry = () => {
      if (!checkinDraft.categories[catId]) checkinDraft.categories[catId] = { amount: '', items: [] };
      return checkinDraft.categories[catId];
    };
    const amtInput = el.querySelector('.cat-amt-input');
    amtInput.addEventListener('input', (e) => {
      ensureEntry().amount = e.target.value === '' ? '' : Number(e.target.value);
      updateCheckinSummary();
    });
    el.querySelector('.item-toggle-btn').addEventListener('click', () => {
      const ent = ensureEntry();
      if (expandedCats.has(catId)) expandedCats.delete(catId);
      else {
        expandedCats.add(catId);
        if (!ent.items.length) { ent.items.push({ desc: '', amount: ent.amount || '' }); ent.amount = ''; }
      }
      renderCheckinCategoryGroup(groupKey, containerId);
      updateCheckinSummary();
    });
    el.querySelectorAll('.cat-subitem').forEach((subEl) => {
      const ii = Number(subEl.dataset.itemIdx);
      subEl.querySelector('.sub-desc').addEventListener('input', (e) => { ensureEntry().items[ii].desc = e.target.value; });
      subEl.querySelector('.sub-amt').addEventListener('input', (e) => {
        const ent = ensureEntry();
        ent.items[ii].amount = e.target.value === '' ? '' : Number(e.target.value);
        const sum = ent.items.reduce((s, x) => s + (Number(x.amount) || 0), 0);
        amtInput.value = sum > 0 ? Number(sum.toFixed(2)) : '';
        updateCheckinSummary();
      });
      subEl.querySelector('.sub-del').addEventListener('click', () => {
        ensureEntry().items.splice(ii, 1);
        renderCheckinCategoryGroup(groupKey, containerId);
        updateCheckinSummary();
      });
    });
    const addBtn = el.querySelector('.add-subitem-btn');
    if (addBtn) addBtn.addEventListener('click', () => { ensureEntry().items.push({ desc: '', amount: '' }); renderCheckinCategoryGroup(groupKey, containerId); });
  });
}

function renderCheckinDebtRows() {
  const container = document.getElementById('ciDebtRows');
  const syncWrap = document.getElementById('ciSyncDebtWrap');
  const debts = state.debts.filter((d) => Number(d.balance) > 0 || (checkinDraft.debtPayments?.[d.id] > 0));
  if (!debts.length) {
    container.innerHTML = `<div class="empty-state"><strong>No debts added yet</strong><p>Add Bank or Personal (0% no-interest) debts to track payments.</p><button class="btn btn-outline btn-sm" type="button" onclick="openWizardModal()">Add All Debts</button></div>`;
    syncWrap.style.display = 'none';
    return;
  }
  syncWrap.style.display = 'flex';
  container.innerHTML = debts.map((d) => {
    const kind = getDebtKindInfo(d);
    const val = checkinDraft.debtPayments?.[d.id] ?? '';
    return `
      <div class="debt-checkin-row" data-debt-id="${d.id}">
        <div>
          <div class="cat-entry-name">${escapeHtml(d.name)} <span class="pill ${kind.badge}">${kind.short}</span></div>
          <div class="cat-entry-hint">${kind.id === 'bank' ? `${Number(d.apr).toFixed(2)}% APR` : '0% no interest'} · Min ${fmtMoney(d.minimum)}/mo</div>
        </div>
        <div class="debt-checkin-bal">Bal: ${fmtMoney(d.balance)}</div>
        <div class="input-prefix-wrap">
          <span>$</span>
          <input type="number" class="input debt-pay-input" min="0" step="0.01" value="${val !== '' && val !== 0 ? val : ''}" placeholder="0.00" />
        </div>
      </div>`;
  }).join('');

  container.querySelectorAll('.debt-checkin-row').forEach((el) => {
    const did = el.dataset.debtId;
    el.querySelector('.debt-pay-input').addEventListener('input', (e) => {
      if (!checkinDraft.debtPayments) checkinDraft.debtPayments = {};
      checkinDraft.debtPayments[did] = e.target.value === '' ? 0 : Number(e.target.value);
      updateCheckinSummary();
    });
  });
}

function updateCheckinSummary() {
  const t = computeCheckinTotals(checkinDraft);
  document.getElementById('ciIncomeTotal').textContent = fmtMoneyExact(t.income);
  document.getElementById('ciEssentialsTotal').textContent = fmtMoneyExact(t.essentials);
  document.getElementById('ciDebtTotal').textContent = fmtMoneyExact(t.debt);
  document.getElementById('ciLifestyleTotal').textContent = fmtMoneyExact(t.lifestyle);
  document.getElementById('ciSavingsTotal').textContent = fmtMoneyExact(t.savings);

  document.getElementById('sumIncome').textContent = fmtMoneyExact(t.income);
  document.getElementById('sumEssentials').textContent = fmtMoneyExact(t.essentials);
  document.getElementById('sumDebt').textContent = fmtMoneyExact(t.debt);
  document.getElementById('sumLifestyle').textContent = fmtMoneyExact(t.lifestyle);
  document.getElementById('sumSavings').textContent = fmtMoneyExact(t.savings);
  document.getElementById('sumOutflows').textContent = fmtMoneyExact(t.outflows);
  document.getElementById('sumWealthRate').textContent = `${t.wealthRate.toFixed(1)}%`;

  document.getElementById('ciNetCash').textContent = fmtMoneyExact(t.leftover);
  const netBox = document.getElementById('ciNetBox');
  const badge = document.getElementById('ciSummaryBadge');
  netBox.classList.toggle('negative', t.leftover < 0);
  if (t.income === 0 && t.outflows === 0) { badge.textContent = 'Ready'; badge.className = 'pill pill-neutral'; }
  else if (t.leftover >= 0) { badge.textContent = 'Positive Flow'; badge.className = 'pill pill-green'; }
  else { badge.textContent = 'Over Income'; badge.className = 'pill pill-red'; }

  const prevWeeks = getSortedCheckinsDesc().filter((c) => c.weekStart < checkinWeekStart);
  if (prevWeeks.length) {
    const diff = t.leftover - computeCheckinTotals(prevWeeks[0]).leftover;
    document.getElementById('ciNetDelta').textContent = `${diff >= 0 ? '+' : ''}${fmtMoney(diff)} vs prior logged week`;
  } else {
    document.getElementById('ciNetDelta').textContent = 'Income minus all outflows';
  }

  const denom = Math.max(t.income, t.outflows, 1);
  const segs = [
    { val: t.savings, color: '#1B7A54' },
    { val: t.essentials, color: '#2F6690' },
    { val: t.debt, color: '#B84A39' },
    { val: t.lifestyle, color: '#C98A2C' },
  ];
  document.getElementById('ciAllocBar').innerHTML = segs.map((s) => `<div class="alloc-seg" style="width:${(s.val / denom) * 100}%;background:${s.color}"></div>`).join('');
}

function saveCurrentCheckin() {
  checkinDraft.notes = document.getElementById('ciNotes').value.trim();
  const cleanIncome = checkinDraft.income
    .filter((r) => (Number(r.amount) || 0) > 0)
    .map((r) => ({ id: r.id || makeId('inc'), source: r.source.trim() || 'Income', amount: Number(r.amount), note: (r.note || '').trim() }));

  const cleanCats = {};
  Object.entries(checkinDraft.categories || {}).forEach(([cid, entry]) => {
    const items = (entry.items || []).filter((it) => (Number(it.amount) || 0) > 0).map((it) => ({ desc: (it.desc || '').trim() || 'Item', amount: Number(it.amount) }));
    if (items.length > 0) cleanCats[cid] = { amount: items.reduce((s, it) => s + it.amount, 0), items };
    else if ((Number(entry.amount) || 0) > 0) cleanCats[cid] = { amount: Number(entry.amount), items: [] };
  });

  const cleanDebts = {};
  Object.entries(checkinDraft.debtPayments || {}).forEach(([did, amt]) => { if ((Number(amt) || 0) > 0) cleanDebts[did] = Number(amt); });

  const existingIdx = state.checkins.findIndex((c) => c.weekStart === checkinWeekStart);
  const oldCheckin = existingIdx >= 0 ? state.checkins[existingIdx] : null;
  const newRecord = { weekStart: checkinWeekStart, income: cleanIncome, categories: cleanCats, debtPayments: cleanDebts, notes: checkinDraft.notes };

  const cashDeltaFn = (ci) => { const t = computeCheckinTotals(ci); return t.income - (t.essentials + t.lifestyle + t.debt); };
  adjustPrimaryCheckingBalance(cashDeltaFn(newRecord) - (oldCheckin ? cashDeltaFn(oldCheckin) : 0));

  if (document.getElementById('ciSyncDebtBalance').checked) {
    const allDebtIds = new Set([...Object.keys(oldCheckin?.debtPayments || {}), ...Object.keys(newRecord.debtPayments || {})]);
    allDebtIds.forEach((did) => {
      const d = state.debts.find((x) => x.id === did);
      if (!d) return;
      const delta = Number(newRecord.debtPayments?.[did] || 0) - Number(oldCheckin?.debtPayments?.[did] || 0);
      if (delta !== 0) d.balance = Math.max(0, Math.round((Number(d.balance) - delta) * 100) / 100);
    });
  }

  if (existingIdx >= 0) state.checkins[existingIdx] = newRecord;
  else state.checkins.push(newRecord);
  saveState();
  showToast(`Saved check-in for week of ${formatShortWeek(checkinWeekStart)}!`);
  navigate('dashboard');
}

function copyLastWeekIntoDraft() {
  const prev = getSortedCheckinsDesc().find((c) => c.weekStart !== checkinWeekStart);
  if (!prev) return showToast('No previous check-in found to copy.', true);
  checkinDraft = JSON.parse(JSON.stringify(prev));
  checkinDraft.weekStart = checkinWeekStart;
  checkinDraft.notes = '';
  renderCheckinIncomeRows();
  renderCheckinCategoryGroup('essentials', 'ciEssentialsRows');
  renderCheckinDebtRows();
  renderCheckinCategoryGroup('lifestyle', 'ciLifestyleRows');
  renderCheckinCategoryGroup('savings', 'ciSavingsRows');
  updateCheckinSummary();
  showToast(`Copied numbers from week of ${formatShortWeek(prev.weekStart)}.`);
}

/* ==================== DEBTS & PAYOFF VIEW ==================== */
function renderDebtsView() {
  const dm = computeDebtMetrics(true);
  const extra = Number(state.settings.extraMonthlyPayment) || 0;
  const strategy = state.settings.payoffStrategy;
  const baseSim = simulatePayoff(dm.active, 0, strategy);
  const stratSim = simulatePayoff(dm.active, extra, strategy);
  const interestSaved = Math.max(0, baseSim.totalInterest - stratSim.totalInterest);

  document.getElementById('debtTotalBalance').textContent = fmtMoney(dm.totalBalance);
  document.getElementById('debtActiveCountMeta').textContent = `${dm.active.length} active account${dm.active.length === 1 ? '' : 's'} · Min ${fmtMoney(dm.totalMins)}/mo`;
  document.getElementById('debtBankBalance').textContent = fmtMoney(dm.bankBalance);
  document.getElementById('debtBankMeta').textContent = `${dm.bankDebts.length} bank/lender · Weighted ${dm.weightedApr.toFixed(1)}% APR`;
  document.getElementById('debtPersonalBalance').textContent = fmtMoney(dm.personalBalance + dm.promoBalance);
  document.getElementById('debtPersonalMeta').textContent = `${dm.personalDebts.length} personal (0%) · ${dm.promoDebts.length} promo (0%)`;
  document.getElementById('debtMonthlyInterest').textContent = `${fmtMoney(dm.monthlyInterest)}/mo`;
  document.getElementById('debtFreeDateMeta').textContent = dm.active.length ? `Debt-free: ${formatMonthsToDate(stratSim.months, stratSim.capped)}` : 'Debt-Free!';

  document.querySelectorAll('#debtKindFilter .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.kind === debtFilterKind));

  const kindFiltered = state.debts.filter(matchesOwnerFilter).filter((d) => debtFilterKind === 'all' || getDebtKindInfo(d).id === debtFilterKind);
  const usedCats = new Set(kindFiltered.map((d) => d.category));
  const filterWrap = document.getElementById('debtCategoryFilters');
  filterWrap.innerHTML = [
    `<button class="chip ${debtFilterCategory === 'all' ? 'active' : ''}" data-cat="all" type="button">All Categories (${kindFiltered.length})</button>`,
    ...DEBT_CATEGORIES.filter((c) => usedCats.has(c.id)).map((c) => `<button class="chip ${debtFilterCategory === c.id ? 'active' : ''}" data-cat="${c.id}" type="button">${escapeHtml(c.label)} (${kindFiltered.filter((d) => d.category === c.id).length})</button>`),
  ].join('');
  filterWrap.querySelectorAll('.chip').forEach((ch) => ch.addEventListener('click', () => { debtFilterCategory = ch.dataset.cat; renderDebtsView(); }));

  let rows = kindFiltered.filter((d) => debtFilterCategory === 'all' || d.category === debtFilterCategory);
  rows = [...rows].sort((a, b) => {
    const aApr = getDebtKindInfo(a).id === 'bank' ? (Number(a.apr) || 0) : 0;
    const bApr = getDebtKindInfo(b).id === 'bank' ? (Number(b.apr) || 0) : 0;
    if (debtSort === 'apr') return bApr - aApr || b.balance - a.balance;
    if (debtSort === 'balance-desc') return Number(b.balance) - Number(a.balance);
    if (debtSort === 'balance-asc') return Number(a.balance) - Number(b.balance);
    if (debtSort === 'minimum') return (Number(b.minimum) || 0) - (Number(a.minimum) || 0);
    if (debtSort === 'due') return (Number(a.dueDay) || 99) - (Number(b.dueDay) || 99);
    return 0;
  });

  const tbody = document.getElementById('debtsTableBody');
  tbody.innerHTML = rows.length ? rows.map((d) => {
    const cat = getDebtCategory(d.category);
    const kind = getDebtKindInfo(d);
    const bal = Number(d.balance) || 0;
    const effApr = kind.id === 'bank' ? (Number(d.apr) || 0) : 0;
    const orig = Math.max(Number(d.originalBalance) || 0, bal, 1);
    const paidPct = bal <= 0 ? 100 : Math.max(0, Math.min(100, ((orig - bal) / orig) * 100));
    const moInt = ((bal * effApr) / 100) / 12;
    return `
      <tr>
        <td class="debt-name-cell">
          <strong>${escapeHtml(d.name)} ${getOwnerPillHtml(d.ownerId)} ${bal <= 0 ? '<span class="pill pill-green">Paid Off</span>' : ''}</strong>
          <span>${escapeHtml(cat.label)}${d.dueDay ? ` · Due Day ${d.dueDay}` : ''}${d.note ? ` · ${escapeHtml(d.note)}` : ''} ${getFreshnessDotHtml(d)}</span>
        </td>
        <td><span class="pill ${kind.badge}">${kind.short}</span></td>
        <td class="num"><strong>${fmtMoneyExact(bal)}</strong></td>
        <td class="num"><span class="pill ${effApr >= 15 ? 'pill-red' : effApr === 0 ? 'pill-green' : 'pill-neutral'}">${effApr.toFixed(2)}%</span></td>
        <td class="num">${fmtMoney(d.minimum)}</td>
        <td class="num text-muted">${fmtMoneyExact(moInt)}</td>
        <td>
          <div class="progress-mini">
            <div class="progress-track"><div class="progress-fill" style="width:${paidPct.toFixed(0)}%"></div></div>
            <div class="progress-pct">${paidPct.toFixed(0)}% paid</div>
          </div>
        </td>
        <td class="actions-col">
          ${bal > 0 ? `<button class="action-link" type="button" onclick="openPaymentModal('${d.id}')">Pay</button>` : ''}
          <button class="action-link" type="button" onclick="openDebtModal('${d.id}')">Edit</button>
          <button class="action-link danger" type="button" onclick="deleteDebt('${d.id}')">Delete</button>
        </td>
      </tr>`;
  }).join('') : `<tr><td colspan="8"><div class="empty-state"><strong>No debts match this filter</strong><p>Switch tabs above or add a Bank or Personal (0% interest) debt.</p><button class="btn btn-primary btn-sm" type="button" onclick="openDebtModal(null)">+ Add Debt</button></div></td></tr>`;

  document.getElementById('extraPaymentInput').value = extra;
  document.getElementById('extraPaymentRange').value = Math.min(2000, extra);
  document.querySelectorAll('#strategyToggle .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.strategy === strategy));

  document.getElementById('simStats').innerHTML = `
    <div class="sim-stat-box"><span>Time to Debt-Free</span><strong>${stratSim.capped ? '30+ yrs' : `${stratSim.months} mos`}</strong></div>
    <div class="sim-stat-box"><span>Months Shaved Off</span><strong class="text-green">${Math.max(0, baseSim.months - stratSim.months)} mos</strong></div>
    <div class="sim-stat-box"><span>Total Bank Interest</span><strong>${fmtMoney(stratSim.totalInterest)}</strong></div>
    <div class="sim-stat-box"><span>Interest Saved</span><strong class="text-green">${fmtMoney(interestSaved)}</strong></div>
  `;

  document.getElementById('payoffOrderList').innerHTML = stratSim.order.length
    ? stratSim.order.map((item) => `<li><strong>${escapeHtml(item.name)}</strong> <span>(${item.kind === 'bank' ? `${Number(item.apr).toFixed(2)}% APR` : '0% no interest'} · Month ${item.month})</span></li>`).join('')
    : `<li class="text-muted">Add debts with balances to see payoff sequence.</li>`;

  renderPayoffCurve(document.getElementById('payoffChart'), baseSim.timeline, stratSim.timeline);
}

/* ==================== BILLS, SUBSCRIPTIONS, GCAL & MONTHLY PREDICTOR ==================== */
function renderPlansView() {
  const activeSubs = (state.subscriptions || []).filter((s) => s.active !== false).filter(matchesOwnerFilter);
  const allVisibleSubs = (state.subscriptions || []).filter(matchesOwnerFilter);

  const fixedMonthly = activeSubs.reduce((s, b) => s + getBillMonthlyAmount(b), 0);
  const jointFixed = activeSubs.filter((b) => b.ownerId === 'joint').reduce((s, b) => s + getBillMonthlyAmount(b), 0);
  const personalFixed = Math.max(0, fixedMonthly - jointFixed);

  const dm = computeDebtMetrics(true);
  const extraDebt = Number(state.monthlyPlan?.extraDebtBudget ?? state.settings.extraMonthlyPayment) || 0;
  const plannedDebt = dm.totalMins + (dm.active.length ? extraDebt : 0);

  const planCats = state.monthlyPlan?.categories || {};
  const variablePlan = DEFAULT_PLAN_CATEGORIES.reduce((s, cid) => s + (Number(planCats[cid]) || 0), 0);

  const expectedIncome = Number(state.monthlyPlan?.expectedIncome) || 0;
  const predictedSpend = fixedMonthly + plannedDebt + variablePlan;
  const predictedLeftover = expectedIncome - predictedSpend;

  document.getElementById('planPredSpend').textContent = fmtMoney(predictedSpend);
  document.getElementById('planPredSpendMeta').textContent = `Fixed ${fmtMoney(fixedMonthly)} + Debt ${fmtMoney(plannedDebt)} + Plan ${fmtMoney(variablePlan)}`;
  document.getElementById('planFixedTotal').textContent = `${fmtMoney(fixedMonthly)}/mo`;
  document.getElementById('planFixedMeta').textContent = state.profile.mode === 'family'
    ? `Joint ${fmtMoney(jointFixed)} · Personal ${fmtMoney(personalFixed)}`
    : `${activeSubs.length} active recurring bill${activeSubs.length === 1 ? '' : 's'}`;
  document.getElementById('planDebtTotal').textContent = `${fmtMoney(plannedDebt)}/mo`;
  document.getElementById('planDebtMeta').textContent = `Mins ${fmtMoney(dm.totalMins)} + Extra ${fmtMoney(dm.active.length ? extraDebt : 0)}`;
  const leftEl = document.getElementById('planNetLeftover');
  leftEl.textContent = `${predictedLeftover >= 0 ? '+' : ''}${fmtMoney(predictedLeftover)}/mo`;
  leftEl.classList.toggle('text-green', predictedLeftover >= 0);
  leftEl.classList.toggle('text-red', predictedLeftover < 0);
  document.getElementById('planIncomeMeta').textContent = `From ${fmtMoney(expectedIncome)}/mo expected income`;

  // 6-Month Forecast Chart
  const startCash = getEffectiveCashOnHand();
  const now = new Date();
  const forecastMonths = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i + 1, 1);
    return {
      shortLabel: d.toLocaleDateString('en-US', { month: 'short' }),
      label: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      income: expectedIncome,
      fixed: fixedMonthly,
      debt: plannedDebt,
      variable: variablePlan,
      net: predictedLeftover,
      projectedCash: Math.round(startCash + predictedLeftover * (i + 1)),
    };
  });
  renderMonthlyForecastChart(document.getElementById('forecastChart'), forecastMonths);

  // Unified 30-Day Due Dates (Subscriptions + Credit Card / Loan Minimums)
  const upcoming = getUnifiedUpcomingDues(31, true);
  const upEl = document.getElementById('upcomingBillsList');
  upEl.innerHTML = upcoming.length
    ? `<div class="upcoming-list">${upcoming.map((b) => {
      const dueTxt = b.diffDays === 0 ? 'Due today' : b.diffDays === 1 ? 'Due tomorrow' : `In ${b.diffDays} days`;
      const pillCls = b.diffDays <= 3 ? 'pill-red' : b.diffDays <= 10 ? 'pill-gold' : 'pill-green';
      const kindBadge = b.kind === 'debt' ? '<span class="pill pill-red">Debt Min</span>' : '';
      return `
        <div class="upcoming-row">
          <div>
            <strong>${escapeHtml(b.name)} ${getOwnerPillHtml(b.ownerId)} ${kindBadge}</strong>
            <span>${formatShortWeek(b.nextISO)} · ${escapeHtml(b.freqLabel)}</span>
          </div>
          <div class="upcoming-right">
            <strong class="num">${fmtMoneyExact(b.amount)}</strong>
            <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;justify-content:flex-end">
              <span class="pill ${pillCls}">${dueTxt}</span>
              <button class="mark-paid-btn" type="button" onclick="markDueItemPaid('${b.kind}','${b.id}')">Mark Paid</button>
              ${b.gcalUrl ? `<a class="gcal-btn" href="${b.gcalUrl}" target="_blank" rel="noopener noreferrer" title="Add recurring reminder to Google Calendar">+ GCal</a>` : ''}
            </div>
          </div>
        </div>`;
    }).join('')}</div>`
    : `<div class="empty-state"><strong>No bills or debt minimums due in the next 30 days</strong><p>Add subscriptions or set Due Days on your debts to see everything together.</p></div>`;

  // Subscriptions Table
  const tbody = document.getElementById('subsTableBody');
  tbody.innerHTML = allVisibleSubs.length
    ? [...allVisibleSubs]
      .sort((a, b) => (a.active === b.active ? getNextOccurrenceISO(a.nextDate, a.frequency).localeCompare(getNextOccurrenceISO(b.nextDate, b.frequency)) : (a.active ? -1 : 1)))
      .map((b) => {
        const freq = BILL_FREQUENCIES[b.frequency] || BILL_FREQUENCIES.monthly;
        const cat = getCategoryById(b.category);
        const nextISO = getNextOccurrenceISO(b.nextDate, b.frequency);
        const acct = state.accounts.find((x) => x.id === b.accountId);
        return `
          <tr style="${b.active ? '' : 'opacity:0.55'}">
            <td class="debt-name-cell">
              <strong>${escapeHtml(b.name)}</strong>
              <span>${escapeHtml(cat.label)}${acct ? ` · via ${escapeHtml(acct.name)}` : ''}${b.note ? ` · ${escapeHtml(b.note)}` : ''}</span>
            </td>
            <td>${getOwnerPillHtml(b.ownerId) || '<span class="pill pill-neutral">Personal</span>'}</td>
            <td>${escapeHtml(freq.label)}</td>
            <td class="num"><strong>${fmtMoneyExact(b.amount)}</strong></td>
            <td class="num text-muted">${fmtMoneyExact(getBillMonthlyAmount(b))}</td>
            <td>${formatShortWeek(nextISO)}</td>
            <td><button class="pill ${b.active ? 'pill-green' : 'pill-neutral'}" style="border:none;cursor:pointer" type="button" onclick="toggleSubActive('${b.id}')">${b.active ? 'Active' : 'Paused'}</button></td>
            <td class="actions-col">
              <a class="gcal-btn" href="${buildGoogleCalendarUrl(b, getOwnerLabel(b.ownerId))}" target="_blank" rel="noopener noreferrer" title="Add recurring reminder to Google Calendar">+ GCal</a>
              <button class="action-link" type="button" onclick="openSubModal('${b.id}')">Edit</button>
              <button class="action-link danger" type="button" onclick="deleteSub('${b.id}')">Delete</button>
            </td>
          </tr>`;
      }).join('')
    : `<tr><td colspan="8"><div class="empty-state"><strong>No subscriptions or recurring bills yet</strong><p>Add Netflix, Spotify, Rent, Phone, Insurance — then export straight to Google Calendar.</p><button class="btn btn-primary btn-sm" type="button" onclick="openSubModal(null)">+ Add Subscription</button></div></td></tr>`;

  // Monthly Spending Plan Targets editor
  document.getElementById('planExpectedIncome').value = expectedIncome;
  document.getElementById('planExtraDebt').value = extraDebt;

  const list = getSortedCheckinsAsc();
  const agg = aggregateCheckins(list);
  const monthlyFactor = list.length ? 4.33 / list.length : 0;

  document.getElementById('planCategoriesGrid').innerHTML = DEFAULT_PLAN_CATEGORIES.map((cid) => {
    const cat = getCategoryById(cid);
    const target = Number(planCats[cid]) || 0;
    const actualMo = Math.round((agg.byCategory[cid] || 0) * monthlyFactor);
    const pct = target > 0 ? Math.min(100, (actualMo / target) * 100) : 0;
    const over = target > 0 && actualMo > target;
    return `
      <div class="plan-cat-card">
        <div class="plan-cat-head">
          <strong>${escapeHtml(cat.label)}</strong>
          <span class="plan-cat-actual ${over ? 'text-red' : ''}">Actual avg: ${fmtMoney(actualMo)}/mo</span>
        </div>
        <div class="input-prefix-wrap">
          <span>$</span>
          <input type="number" class="input input-sm plan-cat-input" data-cat="${cid}" min="0" step="10" value="${target}" />
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%;background:${over ? '#B84A39' : cat.color}"></div></div>
      </div>`;
  }).join('');
}

function openSubModal(subId = null) {
  const form = document.getElementById('subForm');
  form.reset();
  const catSel = document.getElementById('subCategory');
  catSel.innerHTML = [...EXPENSE_GROUPS.essentials, ...EXPENSE_GROUPS.lifestyle]
    .map((c) => `<option value="${c.id}">${escapeHtml(c.label)}</option>`).join('');
  const acctSel = document.getElementById('subAccount');
  acctSel.innerHTML = `<option value="">Not linked</option>` + state.accounts.map((a) => `<option value="${a.id}">${escapeHtml(a.institution)} — ${escapeHtml(a.name)}</option>`).join('');

  if (subId) {
    const b = state.subscriptions.find((x) => x.id === subId);
    if (!b) return;
    document.getElementById('subModalTitle').textContent = 'Edit Subscription / Bill';
    document.getElementById('subEditId').value = b.id;
    document.getElementById('subName').value = b.name;
    document.getElementById('subCategory').value = b.category || 'subscriptions';
    document.getElementById('subAmount').value = b.amount;
    document.getElementById('subFrequency').value = b.frequency || 'monthly';
    document.getElementById('subNextDate').value = getNextOccurrenceISO(b.nextDate, b.frequency);
    document.getElementById('subAccount').value = b.accountId || '';
    document.getElementById('subNote').value = b.note || '';
    document.getElementById('subActive').checked = b.active !== false;
    populateOwnerSelect('subOwner', b.ownerId);
  } else {
    document.getElementById('subModalTitle').textContent = 'Add Subscription / Recurring Bill';
    document.getElementById('subEditId').value = '';
    document.getElementById('subCategory').value = 'subscriptions';
    document.getElementById('subNextDate').value = toISODate(new Date());
    document.getElementById('subActive').checked = true;
    populateOwnerSelect('subOwner', ownerFilter !== 'all' ? ownerFilter : (state.profile.mode === 'family' ? 'joint' : state.profile.members[0]?.id));
  }
  openModal('subModal');
}

function toggleSubActive(subId) {
  const b = state.subscriptions.find((x) => x.id === subId);
  if (!b) return;
  b.active = !b.active;
  saveState();
  renderPlansView();
  updateSidebarMeta();
  showToast(b.active ? `Resumed ${b.name}` : `Paused ${b.name} (excluded from forecast)`);
}

function deleteSub(subId) {
  const b = state.subscriptions.find((x) => x.id === subId);
  if (!b || !confirm(`Remove "${b.name}" from subscriptions?`)) return;
  state.subscriptions = state.subscriptions.filter((x) => x.id !== subId);
  saveState();
  renderPlansView();
  updateSidebarMeta();
  showToast(`Removed ${b.name}.`);
}

function exportAllSubscriptionsIcs() {
  const active = (state.subscriptions || []).filter((s) => s.active !== false);
  if (!active.length) return showToast('Add at least one active subscription first.', true);
  const ics = buildIcsCalendar(active, getOwnerLabel);
  downloadFile('trackcash-subscriptions.ics', ics, 'text/calendar;charset=utf-8');
  showToast(`Downloaded ${active.length} bills! Import into Google Calendar Settings → Import.`);
}

function autoFillPlanFromActuals() {
  const list = getSortedCheckinsAsc();
  if (!list.length) return showToast('Log at least one weekly check-in first.', true);
  const agg = aggregateCheckins(list);
  const factor = 4.33 / list.length;
  state.monthlyPlan.expectedIncome = Math.round(agg.income * factor / 50) * 50;
  DEFAULT_PLAN_CATEGORIES.forEach((cid) => {
    state.monthlyPlan.categories[cid] = Math.round(((agg.byCategory[cid] || 0) * factor) / 10) * 10;
  });
  saveState();
  renderPlansView();
  showToast('Filled plan targets from your real check-in averages!');
}

/* ==================== PROFILE & HOUSEHOLD MODAL ==================== */
function openProfileModal() {
  const p = state.profile;
  document.getElementById('profileModeInput').value = p.mode;
  document.getElementById('profileHouseholdName').value = p.householdName;
  profileDraftMembers = JSON.parse(JSON.stringify(p.members));
  updateProfileModeUI(p.mode);
  renderProfileMembersEditor();
  openModal('profileModal');
}

function updateProfileModeUI(mode) {
  document.getElementById('profileModeInput').value = mode;
  document.querySelectorAll('#profileModePicker .kind-opt').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  document.getElementById('familyMembersSection').hidden = mode !== 'family';
}

function renderProfileMembersEditor() {
  const el = document.getElementById('profileMembersList');
  el.innerHTML = profileDraftMembers.map((m, i) => `
    <div class="member-editor-row" data-idx="${i}">
      <div class="member-color-dot" style="background:${m.color}">${escapeHtml((m.name || '?')[0].toUpperCase())}</div>
      <input type="text" class="input input-sm mem-name-input" value="${escapeHtml(m.name)}" placeholder="Member name (e.g., Wife, Husband)" />
      <button class="row-del-btn mem-del-btn" type="button" title="Remove member" ${profileDraftMembers.length <= 2 ? 'disabled style="opacity:0.35;cursor:not-allowed"' : ''}>&times;</button>
    </div>`).join('');

  el.querySelectorAll('.member-editor-row').forEach((row) => {
    const idx = Number(row.dataset.idx);
    row.querySelector('.mem-name-input').addEventListener('input', (e) => {
      profileDraftMembers[idx].name = e.target.value;
      row.querySelector('.member-color-dot').textContent = (e.target.value || '?')[0].toUpperCase();
    });
    const delBtn = row.querySelector('.mem-del-btn');
    if (delBtn && profileDraftMembers.length > 2) {
      delBtn.addEventListener('click', () => {
        profileDraftMembers.splice(idx, 1);
        renderProfileMembersEditor();
      });
    }
  });
}

/* ==================== SAVE & REDUCE VIEW ==================== */
function renderSavingsView() {
  const { tips, totalMonthlySave, annualInterestDrain, tenYrValue } = computeSavingsRecommendations();
  document.getElementById('savEstMonthly').textContent = `${fmtMoney(totalMonthlySave)}/mo`;
  document.getElementById('savEstYearly').textContent = `${fmtMoney(totalMonthlySave * 12)}/year potential cash freed up`;
  document.getElementById('savInterestDrain').textContent = `${fmtMoney(annualInterestDrain)}/yr`;
  document.getElementById('savTenYrValue').textContent = fmtMoney(tenYrValue);
  document.getElementById('savOppCount').textContent = tips.length;

  const tipsEl = document.getElementById('personalizedTipsGrid');
  tipsEl.innerHTML = tips.length ? tips.map((t) => `
    <article class="tip-card ${t.priority}">
      <div class="tip-top">
        <div class="tip-title">${escapeHtml(t.title)}</div>
        <div class="tip-save">+${fmtMoney(t.monthlySave)}/mo</div>
      </div>
      <p class="tip-body">${escapeHtml(t.reason)}</p>
      <div class="tip-swap-box"><strong>Replacement idea:</strong> ${escapeHtml(t.swap)}</div>
      <div class="tip-actions">
        <a class="gsearch-btn" href="${googleSearchUrl(t.query)}" target="_blank" rel="noopener noreferrer">Google: ${escapeHtml(t.searchLabel)} &#8599;</a>
        ${t.secondaryLabel ? `<a class="gsearch-btn" href="${googleSearchUrl(t.secondaryQuery)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t.secondaryLabel)} &#8599;</a>` : ''}
      </div>
    </article>`).join('')
    : `<div class="empty-state" style="grid-column:1/-1"><strong>Log a few weekly check-ins to unlock tailored cutbacks</strong><p>Meanwhile, browse the Financial Freedom Swap Library below.</p></div>`;

  document.getElementById('swapLibraryGrid').innerHTML = SWAP_LIBRARY.map((sw) => `
    <article class="swap-lib-card">
      <strong>${escapeHtml(sw.title)}</strong>
      <p>${escapeHtml(sw.desc)}</p>
      <div class="swap-lib-est">${escapeHtml(sw.est)}</div>
      <a class="gsearch-btn" href="${googleSearchUrl(sw.query)}" target="_blank" rel="noopener noreferrer">Search replacements on Google &#8599;</a>
    </article>`).join('');
}

/* ==================== HISTORY VIEW ==================== */
function renderHistoryView() {
  const tbody = document.getElementById('historyTableBody');
  const list = getSortedCheckinsDesc();
  tbody.innerHTML = list.length ? list.map((ci) => {
    const t = computeCheckinTotals(ci);
    return `
      <tr>
        <td><strong>${formatWeekRange(ci.weekStart)}</strong></td>
        <td class="num text-green">${fmtMoney(t.income)}</td>
        <td class="num">${fmtMoney(t.essentials)}</td>
        <td class="num text-red">${fmtMoney(t.debt)}</td>
        <td class="num">${fmtMoney(t.lifestyle)}</td>
        <td class="num text-green">${fmtMoney(t.savings)}</td>
        <td class="num"><strong class="${t.leftover >= 0 ? 'text-green' : 'text-red'}">${t.leftover >= 0 ? '+' : ''}${fmtMoney(t.leftover)}</strong></td>
        <td class="text-muted" style="max-width:200px;white-space:normal">${escapeHtml(ci.notes || '—')}</td>
        <td class="actions-col">
          <button class="action-link" type="button" onclick="openCheckinWeek('${ci.weekStart}')">Edit</button>
          <button class="action-link danger" type="button" onclick="deleteCheckin('${ci.weekStart}')">Delete</button>
        </td>
      </tr>`;
  }).join('') : `<tr><td colspan="9"><div class="empty-state"><strong>No weekly check-ins logged yet</strong><p>Complete your first weekly check-in to build your cash history.</p></div></td></tr>`;
}

function deleteCheckin(weekStart) {
  if (!confirm(`Delete check-in for week of ${formatWeekRange(weekStart)}?`)) return;
  state.checkins = state.checkins.filter((c) => c.weekStart !== weekStart);
  saveState();
  showToast('Check-in deleted.');
  renderHistoryView();
  updateSidebarMeta();
}

/* ==================== SETTINGS & PRIVACY VIEW ==================== */
function renderSettingsView() {
  const hasPin = Boolean(state.privacy?.pinHash);
  document.getElementById('pinStatusText').textContent = hasPin ? 'Passcode lock is ON. Click Lock App in the sidebar anytime.' : 'No passcode set. Add one to lock balances on this screen.';
  document.getElementById('btnSetPin').textContent = hasPin ? 'Change Passcode' : 'Set Passcode';
  document.getElementById('btnRemovePin').hidden = !hasPin;
  document.getElementById('settingSyncCashFromAccounts').checked = state.syncCashFromAccounts !== false;
  document.getElementById('settingCashBalance').value = state.cashOnHand;
  document.getElementById('settingEmergencyGoal').value = state.emergencyGoal;
  const sm = document.getElementById('settingsSyncMeta');
  if (sm) {
    sm.textContent = state.sync?.lastSyncedAt
      ? `Last synced ${new Date(state.sync.lastSyncedAt).toLocaleString()} · Device: ${state.sync.deviceName}`
      : 'AES-256-GCM encrypted file, copy/paste code, or your own WebDAV/cloud URL.';
  }
}

/* ==================== E2E ENCRYPTED SYNC (PHONE & OTHER PC) ==================== */
function bytesToBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64) {
  const bin = atob(b64.trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveAesKey(passphrase, saltBytes) {
  const enc = new TextEncoder();
  const keyMat = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations: 250000, hash: 'SHA-256' },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

function getSyncableStateSnapshot() {
  // Never bundle device-specific SimpleFIN access token or WebDAV auth header inside sync blobs
  const clone = JSON.parse(JSON.stringify(state));
  delete clone.sync;
  delete clone.privacy;
  return clone;
}

async function encryptSyncEnvelope(passphrase) {
  if (!passphrase || passphrase.length < 4) throw new Error('Enter a sync passphrase (at least 4 characters).');
  if (!window.crypto?.subtle) throw new Error('Web Crypto API is unavailable in this context (use HTTPS or localhost).');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify(getSyncableStateSnapshot()));
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
  return {
    format: 'trackcash-e2ee-v1',
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: 250000,
    updatedAt: state.updatedAt,
    deviceName: state.sync.deviceName,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
  };
}

async function decryptSyncEnvelope(envelope, passphrase) {
  if (!passphrase || passphrase.length < 4) throw new Error('Enter the sync passphrase used to encrypt this data.');
  if (!envelope || envelope.format !== 'trackcash-e2ee-v1') throw new Error('Not a valid TrackCash encrypted sync bundle.');
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const cipherBytes = base64ToBytes(envelope.ciphertext);
  const key = await deriveAesKey(passphrase, salt);
  let plainBuf;
  try {
    plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherBytes);
  } catch {
    throw new Error('Decryption failed — wrong passphrase or corrupted sync file.');
  }
  return JSON.parse(new TextDecoder().decode(plainBuf));
}

function mergeById(localArr, remoteArr, incomingIsNewer) {
  const map = new Map();
  (localArr || []).forEach((item) => map.set(item.id, item));
  (remoteArr || []).forEach((item) => {
    if (!map.has(item.id) || incomingIsNewer) map.set(item.id, item);
  });
  return Array.from(map.values());
}

function applyIncomingSyncState(incomingRaw, mode = 'merge') {
  const localSync = { ...state.sync, lastSyncedAt: new Date().toISOString() };
  const localPrivacy = { ...state.privacy };
  const incoming = normalizeState({ ...incomingRaw, sync: localSync, privacy: localPrivacy });

  if (mode === 'replace') {
    incoming.sync = localSync;
    incoming.privacy = localPrivacy;
    saveState(incoming);
    return;
  }

  // Smart Merge
  const incomingIsNewer = new Date(incomingRaw.updatedAt || 0) >= new Date(state.updatedAt || 0);
  const mergedMembers = mergeById(state.profile.members, incoming.profile.members, incomingIsNewer);
  const mergedCheckinMap = new Map();
  state.checkins.forEach((c) => mergedCheckinMap.set(c.weekStart, c));
  incoming.checkins.forEach((c) => {
    if (!mergedCheckinMap.has(c.weekStart) || incomingIsNewer) mergedCheckinMap.set(c.weekStart, c);
  });

  const merged = {
    ...(incomingIsNewer ? incoming : state),
    isSampleData: false,
    profile: {
      mode: (incoming.profile.mode === 'family' || state.profile.mode === 'family') ? 'family' : 'solo',
      householdName: incomingIsNewer ? incoming.profile.householdName : state.profile.householdName,
      members: mergedMembers,
    },
    accounts: mergeById(state.accounts, incoming.accounts, incomingIsNewer),
    debts: mergeById(state.debts, incoming.debts, incomingIsNewer),
    subscriptions: mergeById(state.subscriptions, incoming.subscriptions, incomingIsNewer),
    checkins: Array.from(mergedCheckinMap.values()),
    sync: localSync,
    privacy: localPrivacy,
  };
  if (merged.syncCashFromAccounts && merged.accounts.length > 0) {
    const liquid = merged.accounts
      .filter((a) => (ACCOUNT_TYPES[a.type] || {}).liquid)
      .reduce((s, a) => s + (Number(a.balance) || 0), 0);
    merged.cashOnHand = liquid;
  }
  saveState(merged);
}

function detectFriendlyDeviceName() {
  const ua = navigator.userAgent || '';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android Phone';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows PC';
  return 'My Device';
}

function openSyncModal() {
  if (!state.sync.deviceName || state.sync.deviceName === 'My Device') {
    state.sync.deviceName = detectFriendlyDeviceName();
  }
  document.getElementById('syncDeviceName').value = state.sync.deviceName;
  document.getElementById('syncRemoteUrl').value = state.sync.remoteUrl || '';
  document.getElementById('syncRemoteAuth').value = state.sync.remoteAuth || '';
  document.getElementById('gdSyncUrl').value = state.sync.gdriveUrl || '';
  document.getElementById('gdSyncKey').value = state.sync.gdriveKey || '';
  document.getElementById('syncErrorMsg').hidden = true;
  document.getElementById('syncCodeDrawer').hidden = true;
  document.getElementById('syncDeviceSummary').textContent = `This device: ${state.sync.deviceName}`;
  document.getElementById('syncStatusNote').textContent = state.sync.lastSyncedAt
    ? `Last updated ${new Date(state.sync.lastSyncedAt).toLocaleString()} · Everything stays private`
    : 'Not synced yet · Use the same password on your phone & PC';
  openModal('syncModal');
}

function setSyncError(msg) {
  const el = document.getElementById('syncErrorMsg');
  if (!msg) { el.hidden = true; el.textContent = ''; return; }
  el.hidden = false;
  el.textContent = msg;
}

/* ==================== DIRECT READ-ONLY BANK CONNECT (SIMPLEFIN) ==================== */
function openDirectBankModal() {
  document.getElementById('sfErrorMsg').hidden = true;
  document.getElementById('gdBankUrl').value = state.sync.gdriveUrl || '';
  document.getElementById('gdBankKey').value = state.sync.gdriveKey || '';
  document.getElementById('sfProxyUrl').value = state.sync.simplefinProxyUrl || '';
  document.getElementById('sfProxyUrlConnected').value = state.sync.simplefinProxyUrl || '';
  const connected = Boolean(state.sync.simplefinAccessUrl);
  document.getElementById('directBankSetupSection').hidden = connected;
  document.getElementById('directBankConnectedSection').hidden = !connected;
  document.getElementById('sfLastPullText').textContent = state.sync.simplefinLastPull
    ? `Last pulled: ${new Date(state.sync.simplefinLastPull).toLocaleString()}`
    : 'Ready to pull balances & transactions';
  openModal('directBankModal');
}

/* ==================== GOOGLE DRIVE SERVER + STATEMENT PARSER ==================== */
let lastGdBankPayload = null;

function parseStatementEmailLocally(rawText) {
  const combined = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!combined) return { accounts: [], debts: [], transactions: [] };

  const bankPairs = [
    ['chase', 'Chase'], ['bank of america', 'Bank of America'], ['bofa', 'Bank of America'],
    ['capital one', 'Capital One'], ['citi', 'Citi'], ['american express', 'American Express'],
    ['amex', 'American Express'], ['discover', 'Discover'], ['wells fargo', 'Wells Fargo'],
    ['ally', 'Ally Bank'], ['sofi', 'SoFi'], ['us bank', 'U.S. Bank'],
    ['navy federal', 'Navy Federal'], ['pnc', 'PNC'], ['td bank', 'TD Bank'],
    ['fidelity', 'Fidelity'], ['affirm', 'Affirm'], ['klarna', 'Klarna'],
    ['sallie mae', 'Sallie Mae'], ['nelnet', 'Nelnet'], ['apple card', 'Apple Card'],
  ];
  const low = combined.toLowerCase();
  const bankMatch = bankPairs.find(([k]) => low.includes(k));
  const bank = bankMatch ? bankMatch[1] : 'Bank';
  const last4Match = combined.match(/(?:ending\s*(?:in)?|account|card|\*{2,4}|x{2,4})\s*([0-9]{4})\b/i);
  const last4 = last4Match ? last4Match[1] : '';

  const getAmt = (re) => {
    const m = combined.match(re);
    if (!m) return null;
    const v = Number(m[1].replace(/,/g, ''));
    return Number.isFinite(v) ? v : null;
  };

  const bal = getAmt(/(?:new|current|statement|total|outstanding|loan|available)\s*balance[^$]{0,30}\$\s*([0-9,]+\.[0-9]{2}|[0-9,]+)/i);
  const min = getAmt(/minimum\s*(?:payment|amount)?\s*(?:due)?[^$]{0,30}\$\s*([0-9,]+\.[0-9]{2}|[0-9,]+)/i);
  const dueM = combined.match(/(?:payment\s*due|due\s*date|due\s*on|pay\s*by)[^A-Za-z0-9]{0,18}((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+[0-9]{1,2}(?:,?\s*[0-9]{4})?|[0-9]{1,2}\/[0-9]{1,2}(?:\/[0-9]{2,4})?)/i);
  const dueDate = dueM ? dueM[1].trim() : '';
  let dueDay = null;
  if (dueDate) {
    const slash = dueDate.match(/[0-9]{1,2}\/([0-9]{1,2})/);
    const word = dueDate.match(/[A-Za-z]+\.?\s+([0-9]{1,2})/);
    if (slash) dueDay = Math.min(31, Math.max(1, Number(slash[1])));
    else if (word) dueDay = Math.min(31, Math.max(1, Number(word[1])));
  }

  const todayISO = toISODate(new Date());
  const accounts = [];
  const debts = [];
  const isCheckingOrSav = /checking|savings|available balance/i.test(combined) && !/minimum\s*payment|credit\s*card|auto\s*loan|student\s*loan/i.test(combined);

  if (isCheckingOrSav && bal !== null) {
    accounts.push({
      institution: bank,
      name: /saving/i.test(combined) ? `${bank} Savings` : `${bank} Checking`,
      type: /saving/i.test(combined) ? 'savings' : 'checking',
      last4,
      balance: bal,
      updatedAt: todayISO,
    });
  } else if (bal !== null || min !== null || dueDate) {
    const cat = /auto loan|car loan|vehicle/i.test(combined) ? 'auto_loan'
      : /student loan/i.test(combined) ? 'student_loan'
        : /mortgage/i.test(combined) ? 'mortgage'
          : /affirm|klarna|afterpay/i.test(combined) ? 'bnpl'
            : /medical|dental/i.test(combined) ? 'medical'
              : /personal loan/i.test(combined) ? 'personal_loan' : 'credit_card';
    const label = cat === 'auto_loan' ? 'Auto Loan' : cat === 'student_loan' ? 'Student Loan' : cat === 'mortgage' ? 'Mortgage' : cat === 'bnpl' ? 'BNPL Plan' : 'Credit Card';
    debts.push({
      institution: bank,
      name: `${bank} ${label}${last4 ? ` ••${last4}` : ''}`,
      category: cat,
      debtKind: /0%\s*(?:apr|promo)|bnpl|affirm|klarna|medical|dental/i.test(combined) ? 'promo' : 'bank',
      last4,
      balance: bal || 0,
      minimum: min || 0,
      dueDay,
      dueDate,
      updatedAt: todayISO,
    });
  }
  return { accounts, debts, transactions: [] };
}

function renderGdBankPreview(payload) {
  lastGdBankPayload = payload;
  const accts = payload.accounts || [];
  const debts = payload.debts || [];
  const txns = payload.transactions || [];
  const totalCount = accts.length + debts.length + txns.length;

  const area = document.getElementById('gdBankPreviewArea');
  if (!totalCount) {
    area.innerHTML = `<div class="empty-state"><strong>No bank balances or card statements detected</strong><p>Make sure statement/payment-due email alerts are turned on in your bank app, or try pasting a statement email above.</p></div>`;
    return;
  }

  let html = `<div class="csv-summary-bar">
    <span>Bank Accounts: <strong>${accts.length}</strong></span>
    <span>Cards &amp; Debts: <strong>${debts.length}</strong></span>
    <span>Transactions: <strong>${txns.length}</strong></span>
  </div>`;

  if (accts.length) {
    html += `<div class="preview-section-title">Bank Accounts Found</div><div class="table-wrap"><table class="data-table" style="min-width:440px"><thead><tr><th>Account</th><th>Type</th><th class="num">Balance</th></tr></thead><tbody>`;
    html += accts.map((a) => `<tr><td><strong>${escapeHtml(a.name)}</strong> ${a.last4 ? `••${escapeHtml(a.last4)}` : ''}</td><td>${escapeHtml(a.type)}</td><td class="num text-green"><strong>${fmtMoneyExact(a.balance)}</strong></td></tr>`).join('');
    html += `</tbody></table></div>`;
  }

  if (debts.length) {
    html += `<div class="preview-section-title">Credit Cards &amp; Debts (Balance, Minimum &amp; Due Date)</div><div class="table-wrap"><table class="data-table" style="min-width:480px"><thead><tr><th>Account / Debt</th><th class="num">Balance</th><th class="num">Minimum</th><th>Due Date</th></tr></thead><tbody>`;
    html += debts.map((d) => `<tr><td><strong>${escapeHtml(d.name)}</strong></td><td class="num text-red"><strong>${fmtMoneyExact(d.balance)}</strong></td><td class="num">${fmtMoneyExact(d.minimum)}</td><td>${escapeHtml(d.dueDate || (d.dueDay ? `Day ${d.dueDay}` : '—'))}</td></tr>`).join('');
    html += `</tbody></table></div>`;
  }

  if (txns.length) {
    html += `<div class="preview-section-title">Recent Transactions (${txns.length})</div><div class="table-wrap" style="max-height:170px;overflow:auto"><table class="data-table" style="min-width:440px"><thead><tr><th>Date</th><th>Description</th><th class="num">Amount</th></tr></thead><tbody>`;
    html += txns.slice(0, 15).map((t) => `<tr><td>${escapeHtml(t.date)}</td><td>${escapeHtml(t.desc)}</td><td class="num ${t.type === 'income' ? 'text-green' : 'text-red'}">${t.type === 'income' ? '+' : '-'}${fmtMoneyExact(t.amount)}</td></tr>`).join('');
    html += `</tbody></table></div>`;
  }

  html += `<button class="btn btn-primary mt-12" id="btnApplyGdBankData" type="button">Apply All to TrackCash (${totalCount} items)</button>`;
  area.innerHTML = html;

  document.getElementById('btnApplyGdBankData').addEventListener('click', applyGdBankPayload);
}

function applyGdBankPayload() {
  if (!lastGdBankPayload) return;
  const todayLabel = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const defaultOwner = state.profile.mode === 'family' ? 'joint' : (state.profile.members[0]?.id || 'm1');
  let acctsUpdated = 0;
  let debtsUpdated = 0;

  (lastGdBankPayload.accounts || []).forEach((ra) => {
    const existing = state.accounts.find((a) =>
      (ra.last4 && a.last4 === ra.last4 && a.institution.toLowerCase().includes((ra.institution || '').toLowerCase())) ||
      a.name.toLowerCase() === String(ra.name || '').toLowerCase()
    );
    if (existing) {
      existing.balance = Number(ra.balance) || existing.balance;
      existing.lastSynced = todayLabel;
      existing.status = 'Google Drive Sync';
    } else {
      state.accounts.push({
        id: makeId('acct'),
        institution: ra.institution || 'Bank',
        name: ra.name || 'Account',
        type: ra.type || 'checking',
        ownerId: defaultOwner,
        last4: ra.last4 || '',
        balance: Number(ra.balance) || 0,
        apy: 0,
        status: 'Google Drive Sync',
        lastSynced: todayLabel,
        note: 'Pulled via free Google Drive server',
      });
    }
    acctsUpdated += 1;
  });

  (lastGdBankPayload.debts || []).forEach((rd) => {
    const existing = state.debts.find((d) =>
      (rd.last4 && d.name.includes(rd.last4)) ||
      d.name.toLowerCase() === String(rd.name || '').toLowerCase()
    );
    if (existing) {
      if (Number(rd.balance) > 0) existing.balance = Number(rd.balance);
      if (Number(rd.minimum) > 0) existing.minimum = Number(rd.minimum);
      if (rd.dueDay) existing.dueDay = Number(rd.dueDay);
    } else {
      state.debts.push({
        id: makeId('debt'),
        debtKind: rd.debtKind || 'bank',
        ownerId: defaultOwner,
        name: rd.name || 'Credit Card',
        category: rd.category || 'credit_card',
        balance: Number(rd.balance) || 0,
        originalBalance: Number(rd.balance) || 0,
        apr: rd.debtKind === 'bank' ? 21.99 : 0,
        minimum: Number(rd.minimum) || 0,
        dueDay: rd.dueDay ? Number(rd.dueDay) : null,
        note: rd.dueDate ? `Next due: ${rd.dueDate}` : 'Pulled via bank statement email',
      });
    }
    debtsUpdated += 1;
  });

  if (state.syncCashFromAccounts && state.accounts.length > 0) {
    state.cashOnHand = getAccountTotals(false).liquid;
  }
  saveState();
  updateSidebarMeta();

  const txns = (lastGdBankPayload.transactions || []).map((t) => ({
    date: t.date,
    desc: t.desc,
    amount: Math.abs(Number(t.amount) || 0),
    signed: t.type === 'income' ? Math.abs(Number(t.amount) || 0) : -Math.abs(Number(t.amount) || 0),
    type: t.type === 'income' ? 'income' : 'expense',
    category: t.type === 'income' ? 'income' : autoCategorizeMerchant(t.desc),
  })).filter((t) => t.amount > 0);

  closeModal('directBankModal');
  if (txns.length) {
    parsedCsvResult = txns;
    applyCsvToWeeklyCheckin();
  } else if (debtsUpdated > 0) {
    navigate('debts');
  } else {
    navigate('accounts');
  }
  showToast(`Imported ${acctsUpdated} account(s), ${debtsUpdated} card/debt(s), and ${txns.length} transaction(s)!`);
}

async function copyGdriveScriptToClipboard() {
  try {
    const res = await fetch('./integrations/google-drive-server.gs');
    if (!res.ok) throw new Error('Could not read script file');
    const txt = await res.text();
    await navigator.clipboard.writeText(txt);
    showToast('Copied Google Apps Script! Paste it into script.google.com.');
  } catch {
    showToast('Open integrations/google-drive-server.gs in your project folder to copy it.');
  }
}

function setSfError(msg) {
  const el = document.getElementById('sfErrorMsg');
  if (!msg) { el.hidden = true; el.textContent = ''; return; }
  el.hidden = false;
  el.textContent = msg;
}

async function sfRequest(targetUrl, method, authHeader, proxyUrl) {
  // Enforce strictly GET (read-only) except for one-time SimpleFIN /claim token exchange
  if (method !== 'GET' && !(method === 'POST' && targetUrl.includes('/claim/'))) {
    throw new Error('Blocked non-read-only request. TrackCash only allows GET reads.');
  }
  const cleanProxy = (proxyUrl || '').trim().replace(/\/+$/, '');
  const headers = {};
  if (authHeader) headers.Authorization = authHeader;

  if (cleanProxy) {
    headers['X-Target-Url'] = targetUrl;
    const res = await fetch(cleanProxy, { method, headers });
    if (!res.ok) throw new Error(`Relay returned HTTP ${res.status}: ${await res.text()}`);
    return res.text();
  }
  const res = await fetch(targetUrl, { method, headers });
  if (!res.ok) throw new Error(`Bank bridge returned HTTP ${res.status}: ${await res.text()}`);
  return res.text();
}

async function claimSimpleFinToken() {
  setSfError('');
  const rawToken = document.getElementById('sfSetupToken').value.trim();
  const proxyUrl = document.getElementById('sfProxyUrl').value.trim();
  if (!rawToken) return setSfError('Paste your SimpleFIN Setup Token first.');

  let claimUrl = '';
  try {
    claimUrl = atob(rawToken);
    if (!claimUrl.startsWith('https://')) throw new Error('Invalid URL scheme');
  } catch {
    return setSfError('That does not look like a valid Base64 SimpleFIN Setup Token.');
  }

  try {
    const accessUrl = (await sfRequest(claimUrl, 'POST', null, proxyUrl)).trim();
    if (!accessUrl.startsWith('https://')) throw new Error('Unexpected response from SimpleFIN.');
    state.sync.simplefinAccessUrl = accessUrl;
    state.sync.simplefinProxyUrl = proxyUrl;
    saveState();
    document.getElementById('sfSetupToken').value = '';
    openDirectBankModal();
    showToast('Read-only bank connection established!');
  } catch (err) {
    setSfError(`${err.message} (If your browser blocked CORS, run scripts/simplefin-proxy.ps1 and enter http://127.0.0.1:8788 above.)`);
  }
}

async function pullSimpleFinReadOnly() {
  setSfError('');
  const rawAccess = state.sync.simplefinAccessUrl;
  if (!rawAccess) return;
  const proxyUrl = document.getElementById('sfProxyUrlConnected').value.trim();
  state.sync.simplefinProxyUrl = proxyUrl;
  const days = Number(document.getElementById('sfSyncDays').value) || 30;
  const startUnix = Math.floor((Date.now() - days * 86400000) / 1000);

  let parsed;
  try {
    parsed = new URL(rawAccess);
  } catch {
    return setSfError('Stored Access URL is invalid. Disconnect and reconnect.');
  }
  const authHeader = parsed.username
    ? `Basic ${btoa(`${decodeURIComponent(parsed.username)}:${decodeURIComponent(parsed.password)}`)}`
    : null;
  const cleanBase = `${parsed.protocol}//${parsed.host}${parsed.pathname.replace(/\/+$/, '')}`;
  const accountsEndpoint = `${cleanBase}/accounts?start-date=${startUnix}`;

  try {
    const text = await sfRequest(accountsEndpoint, 'GET', authHeader, proxyUrl);
    const data = JSON.parse(text);
    const remoteAccts = Array.isArray(data.accounts) ? data.accounts : [];
    const todayLabel = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    let txns = [];

    remoteAccts.forEach((ra) => {
      const bal = Number(ra.balance ?? ra['available-balance'] ?? 0);
      const inst = ra.org?.name || ra.org?.domain || 'Connected Bank';
      const extId = `sf_${ra.id}`;
      const existing = state.accounts.find((a) => a.externalId === extId || a.id === extId);
      const guessType = /saving|hysa/i.test(ra.name) ? 'savings'
        : /credit|card/i.test(ra.name) ? 'credit'
          : /invest|broker|401|ira/i.test(ra.name) ? 'investment' : 'checking';

      if (existing) {
        existing.balance = bal;
        existing.lastSynced = todayLabel;
        existing.status = 'Read-Only Sync';
      } else {
        state.accounts.push({
          id: makeId('acct'),
          externalId: extId,
          institution: inst,
          name: ra.name || 'Account',
          type: guessType,
          ownerId: state.profile.mode === 'family' ? 'joint' : (state.profile.members[0]?.id || 'm1'),
          last4: String(ra.id || '').slice(-4).replace(/[^0-9]/g, ''),
          balance: bal,
          apy: 0,
          status: 'Read-Only Sync',
          lastSynced: todayLabel,
          note: 'Synced read-only via SimpleFIN (GET only)',
        });
      }

      (ra.transactions || []).forEach((tx) => {
        const amt = Number(tx.amount) || 0;
        if (amt === 0) return;
        const dt = tx.posted ? new Date(tx.posted * 1000) : new Date();
        txns.push({
          date: toISODate(dt),
          desc: tx.description || tx.payee || 'Bank transaction',
          amount: Math.abs(amt),
          signed: amt,
          type: amt > 0 ? 'income' : 'expense',
          category: amt > 0 ? 'income' : autoCategorizeMerchant(tx.description || tx.payee || ''),
        });
      });
    });

    if (state.syncCashFromAccounts) state.cashOnHand = getAccountTotals(false).liquid;
    state.sync.simplefinLastPull = new Date().toISOString();
    saveState();
    lastSfTransactions = txns;

    document.getElementById('sfLastPullText').textContent = `Last pulled: ${new Date().toLocaleString()}`;
    document.getElementById('sfSyncResultArea').innerHTML = `
      <div class="csv-summary-bar">
        <span>Accounts updated: <strong>${remoteAccts.length}</strong></span>
        <span>Transactions grabbed: <strong>${txns.length}</strong></span>
      </div>
      ${txns.length ? `<button class="btn btn-primary btn-sm" type="button" id="btnLoadSfToCheckin">Load ${txns.length} Transactions into Weekly Check-In</button>` : '<p class="field-hint">Balances updated. No transactions returned for this date range.</p>'}
    `;
    const loadBtn = document.getElementById('btnLoadSfToCheckin');
    if (loadBtn) {
      loadBtn.addEventListener('click', () => {
        parsedCsvResult = lastSfTransactions;
        closeModal('directBankModal');
        applyCsvToWeeklyCheckin();
      });
    }
    renderAccountsView();
    updateSidebarMeta();
    showToast(`Read-only sync complete: ${remoteAccts.length} accounts, ${txns.length} transactions!`);
  } catch (err) {
    setSfError(`${err.message} (If CORS blocked the direct browser request, run scripts/simplefin-proxy.ps1 and enter http://127.0.0.1:8788.)`);
  }
}

/* ==================== MODALS: DEBT CRUD, KIND PICKER & WIZARD ==================== */
function openModal(id) { const el = document.getElementById(id); if (el) el.hidden = false; }
function closeModal(id) { const el = document.getElementById(id); if (el) el.hidden = true; }

function setDebtKindUI(kind) {
  document.getElementById('debtKindInput').value = kind;
  document.querySelectorAll('#debtKindPicker .kind-opt').forEach((b) => b.classList.toggle('active', b.dataset.kind === kind));
  const aprInput = document.getElementById('debtApr');
  const aprHint = document.getElementById('debtAprHint');
  if (kind === 'personal') {
    aprInput.value = 0;
    aprInput.readOnly = true;
    aprHint.textContent = 'Locked at 0.00% APR for interest-free personal debts.';
  } else if (kind === 'promo') {
    aprInput.value = 0;
    aprInput.readOnly = true;
    aprHint.textContent = '0.00% promotional financing / interest-free payment plan.';
  } else {
    aprInput.readOnly = false;
    aprHint.textContent = 'Annual percentage rate charged by the bank or lender.';
  }
}

function populateDebtCategorySelect() {
  document.getElementById('debtCategory').innerHTML = DEBT_CATEGORIES.map((c) => `<option value="${c.id}">${escapeHtml(c.label)}</option>`).join('');
}

function openDebtModal(debtId = null) {
  populateDebtCategorySelect();
  const debtAcctSel = document.getElementById('debtAccount');
  if (debtAcctSel) {
    debtAcctSel.innerHTML = `<option value="">Primary Checking (default)</option>` +
      state.accounts.filter((a) => (ACCOUNT_TYPES[a.type] || {}).liquid).map((a) => `<option value="${a.id}">${escapeHtml(a.institution)} — ${escapeHtml(a.name)}</option>`).join('');
  }
  document.getElementById('debtForm').reset();
  if (debtId) {
    const d = state.debts.find((x) => x.id === debtId);
    if (!d) return;
    const kind = getDebtKindInfo(d).id;
    document.getElementById('debtModalTitle').textContent = 'Edit Debt Account';
    document.getElementById('debtEditId').value = d.id;
    document.getElementById('debtName').value = d.name;
    document.getElementById('debtCategory').value = d.category;
    document.getElementById('debtBalance').value = d.balance;
    document.getElementById('debtOriginalBalance').value = d.originalBalance || '';
    document.getElementById('debtMinimum').value = d.minimum ?? 0;
    document.getElementById('debtDueDay').value = d.dueDay || '';
    if (debtAcctSel) debtAcctSel.value = d.accountId || '';
    document.getElementById('debtNote').value = d.note || '';
    populateOwnerSelect('debtOwner', d.ownerId);
    setDebtKindUI(kind);
    if (kind === 'bank') document.getElementById('debtApr').value = d.apr ?? 0;
  } else {
    document.getElementById('debtModalTitle').textContent = 'Add Debt Account';
    document.getElementById('debtEditId').value = '';
    populateOwnerSelect('debtOwner', ownerFilter !== 'all' ? ownerFilter : (state.profile.mode === 'family' ? 'joint' : state.profile.members[0]?.id));
    setDebtKindUI('bank');
  }
  openModal('debtModal');
}

function deleteDebt(debtId) {
  const d = state.debts.find((x) => x.id === debtId);
  if (!d || !confirm(`Remove "${d.name}" from your debt list?`)) return;
  state.debts = state.debts.filter((x) => x.id !== debtId);
  saveState();
  showToast(`Removed ${d.name}.`);
  renderDebtsView();
  updateSidebarMeta();
}

function openPaymentModal(debtId) {
  const d = state.debts.find((x) => x.id === debtId);
  if (!d) return;
  document.getElementById('paymentDebtId').value = d.id;
  document.getElementById('paymentModalSub').textContent = `${d.name} · Current balance: ${fmtMoneyExact(d.balance)}`;
  document.getElementById('paymentAmount').value = d.minimum > 0 ? Math.min(d.minimum, d.balance) : '';
  document.getElementById('paymentDeductCash').checked = true;
  openModal('paymentModal');
}

function openWizardModal() {
  wizardStep = 1;
  wizardSelectedCats = new Set();
  renderWizard();
  openModal('wizardModal');
}

function renderWizard() {
  const s1 = document.getElementById('wizardStep1');
  const s2 = document.getElementById('wizardStep2');
  const btnBack = document.getElementById('btnWizardBack');
  const btnNext = document.getElementById('btnWizardNext');
  const btnSave = document.getElementById('btnWizardSave');
  const prog = document.getElementById('wizardProgressText');

  if (wizardStep === 1) {
    s1.hidden = false; s2.hidden = true;
    btnBack.hidden = true; btnNext.hidden = false; btnSave.hidden = true;
    prog.textContent = wizardSelectedCats.size ? `${wizardSelectedCats.size} debt type${wizardSelectedCats.size === 1 ? '' : 's'} selected` : 'Check every debt type you have';

    const listEl = document.getElementById('wizardChecklist');
    listEl.innerHTML = DEBT_CATEGORIES.map((cat) => {
      const checked = wizardSelectedCats.has(cat.id);
      const k = DEBT_KINDS[cat.defaultKind];
      return `
        <label class="wiz-check-card ${checked ? 'selected' : ''}" data-cat="${cat.id}">
          <input type="checkbox" ${checked ? 'checked' : ''} />
          <div>
            <div class="wiz-check-title">${escapeHtml(cat.label)} <span class="pill ${k.badge}">${k.short}</span></div>
            <div class="wiz-check-ex">${escapeHtml(cat.examples)}</div>
          </div>
        </label>`;
    }).join('');
    listEl.querySelectorAll('.wiz-check-card').forEach((card) => {
      card.querySelector('input').addEventListener('change', (e) => {
        if (e.target.checked) wizardSelectedCats.add(card.dataset.cat);
        else wizardSelectedCats.delete(card.dataset.cat);
        card.classList.toggle('selected', e.target.checked);
        prog.textContent = wizardSelectedCats.size ? `${wizardSelectedCats.size} debt type${wizardSelectedCats.size === 1 ? '' : 's'} selected` : 'Check every debt type you have';
      });
    });
  } else {
    s1.hidden = true; s2.hidden = false;
    btnBack.hidden = false; btnNext.hidden = true; btnSave.hidden = false;
    prog.textContent = `Step 2 of 2 · Enter details for ${wizardSelectedCats.size} account${wizardSelectedCats.size === 1 ? '' : 's'}`;

    const detEl = document.getElementById('wizardDetailsList');
    detEl.innerHTML = [...wizardSelectedCats].map((cid) => {
      const cat = getDebtCategory(cid);
      return `
        <div class="wiz-detail-card" data-cat="${cid}">
          <div class="wiz-detail-head">${escapeHtml(cat.label)}</div>
          <div class="wiz-detail-grid">
            <input type="text" class="input wd-name" placeholder="Name / person" value="${escapeHtml(cat.label)}" />
            <input type="number" class="input wd-bal" min="0" step="0.01" placeholder="Balance ($)" />
            <select class="input wd-kind">
              <option value="bank" ${cat.defaultKind === 'bank' ? 'selected' : ''}>Bank (APR)</option>
              <option value="personal" ${cat.defaultKind === 'personal' ? 'selected' : ''}>Personal (0%)</option>
              <option value="promo" ${cat.defaultKind === 'promo' ? 'selected' : ''}>0% Promo</option>
            </select>
            <input type="number" class="input wd-apr" min="0" max="150" step="0.01" value="${cat.defaultKind === 'bank' ? cat.defaultApr : 0}" placeholder="APR %" ${cat.defaultKind !== 'bank' ? 'readonly' : ''} />
            <input type="number" class="input wd-min" min="0" step="0.01" placeholder="Min / mo ($)" />
          </div>
        </div>`;
    }).join('');

    detEl.querySelectorAll('.wiz-detail-card').forEach((card) => {
      const kindSel = card.querySelector('.wd-kind');
      const aprEl = card.querySelector('.wd-apr');
      kindSel.addEventListener('change', () => {
        if (kindSel.value === 'bank') { aprEl.readOnly = false; }
        else { aprEl.value = 0; aprEl.readOnly = true; }
      });
    });
  }
}

/* ==================== EXPORTS & IMPORTS ==================== */
function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function csvCell(val) {
  return `"${String(val ?? '').replaceAll('"', '""')}"`;
}

function exportHistoryCsv() {
  const header = ['Week Start', 'Week End', 'Income', 'Essentials', 'Debt Payments', 'Lifestyle', 'Savings', 'Net Leftover', 'Notes'];
  const rows = getSortedCheckinsAsc().map((ci) => {
    const t = computeCheckinTotals(ci);
    return [ci.weekStart, addDaysISO(ci.weekStart, 6), t.income.toFixed(2), t.essentials.toFixed(2), t.debt.toFixed(2), t.lifestyle.toFixed(2), t.savings.toFixed(2), t.leftover.toFixed(2), ci.notes || ''].map(csvCell).join(',');
  });
  downloadFile('trackcash-weekly-checkins.csv', [header.join(','), ...rows].join('\n'), 'text/csv');
  showToast('Exported weekly check-ins CSV.');
}

function exportDebtsCsv() {
  const header = ['Name', 'Debt Type', 'Category', 'Balance', 'Original Balance', 'APR %', 'Monthly Minimum', 'Due Day', 'Note'];
  const rows = state.debts.map((d) => [d.name, getDebtKindInfo(d).label, getDebtCategory(d.category).label, d.balance, d.originalBalance || '', getDebtKindInfo(d).id === 'bank' ? d.apr : 0, d.minimum, d.dueDay || '', d.note || ''].map(csvCell).join(','));
  downloadFile('trackcash-debts.csv', [header.join(','), ...rows].join('\n'), 'text/csv');
  showToast('Exported debts CSV.');
}

function openWelcomeModal() {
  welcomeStep = 1;
  welcomeMode = state.profile?.mode || 'family';
  document.getElementById('welcomeName1').value = state.profile?.members?.[0]?.name || 'You';
  document.getElementById('welcomeName2').value = state.profile?.members?.[1]?.name || 'Wife';
  document.getElementById('welcomeCash').value = '';
  document.getElementById('welcomeDebt').value = '';
  document.getElementById('welcomeInc').value = '';
  document.getElementById('welcomeSpent').value = '';
  document.getElementById('welcomeSaved').value = '';
  renderWelcomeStep();
  openModal('welcomeModal');
}

function renderWelcomeStep() {
  document.getElementById('welcomeStep1').hidden = welcomeStep !== 1;
  document.getElementById('welcomeStep2').hidden = welcomeStep !== 2;
  document.getElementById('welcomeStep3').hidden = welcomeStep !== 3;
  document.getElementById('btnWelcomeBack').hidden = welcomeStep === 1;
  document.getElementById('btnWelcomeNext').hidden = welcomeStep === 3;
  document.getElementById('btnWelcomeFinish').hidden = welcomeStep !== 3;
  document.querySelectorAll('#welcomeDots .wiz-dot').forEach((d, i) => d.classList.toggle('active', i < welcomeStep));
  document.querySelectorAll('#welcomeModePicker .kind-opt').forEach((b) => b.classList.toggle('active', b.dataset.wmode === welcomeMode));
  document.getElementById('welcomeName2Wrap').hidden = welcomeMode !== 'family';
}

function finishWelcomeSetup() {
  const n1 = document.getElementById('welcomeName1').value.trim() || 'You';
  const n2 = document.getElementById('welcomeName2').value.trim() || 'Partner';
  const cash = Math.max(0, Number(document.getElementById('welcomeCash').value) || 0);
  const debt = Math.max(0, Number(document.getElementById('welcomeDebt').value) || 0);
  const inc = Math.max(0, Number(document.getElementById('welcomeInc').value) || 0);
  const spent = Math.max(0, Number(document.getElementById('welcomeSpent').value) || 0);
  const saved = Math.max(0, Number(document.getElementById('welcomeSaved').value) || 0);

  const members = welcomeMode === 'family'
    ? [{ id: 'm1', name: n1, color: '#1B7A54' }, { id: 'm2', name: n2, color: '#2F6690' }]
    : [{ id: 'm1', name: n1, color: '#1B7A54' }];

  const accounts = cash > 0 ? [{
    id: makeId('acct'),
    institution: 'Primary Bank',
    name: welcomeMode === 'family' ? 'Joint Checking' : 'My Checking',
    type: 'checking',
    ownerId: welcomeMode === 'family' ? 'joint' : 'm1',
    last4: '',
    balance: cash,
    apy: 0,
    status: 'Manual',
    lastSynced: null,
    note: 'Added during Quick Setup',
  }] : [];

  const debts = debt > 0 ? [{
    id: makeId('debt'),
    debtKind: 'bank',
    ownerId: welcomeMode === 'family' ? 'joint' : 'm1',
    name: 'Total Debt (edit to break down)',
    category: 'credit_card',
    balance: debt,
    originalBalance: debt,
    apr: 0,
    minimum: Math.round(debt * 0.03),
    dueDay: null,
    note: 'Added during Quick Setup',
  }] : [];

  const checkins = (inc > 0 || spent > 0 || saved > 0) ? [{
    weekStart: getWeekStart(new Date()),
    income: inc > 0 ? [{ id: makeId('inc'), source: 'Weekly Income', amount: inc, note: 'Quick Setup' }] : [],
    categories: {
      ...(spent > 0 ? { groceries: { amount: spent, items: [] } } : {}),
      ...(saved > 0 ? { emergency_fund: { amount: saved, items: [] } } : {}),
    },
    debtPayments: {},
    notes: 'First week added via Quick Setup',
  }] : [];

  saveState({
    version: 3,
    isSampleData: false,
    cashOnHand: cash,
    syncCashFromAccounts: true,
    emergencyGoal: 10000,
    profile: { mode: welcomeMode, householdName: welcomeMode === 'family' ? `${n1} & ${n2}` : n1, members },
    accounts,
    debts,
    subscriptions: [],
    monthlyPlan: { expectedIncome: inc > 0 ? Math.round(inc * 4.33) : 0, extraDebtBudget: 0, categories: {} },
    checkins,
    privacy: state.privacy,
    sync: state.sync,
    settings: { extraMonthlyPayment: 0, payoffStrategy: 'avalanche' },
  });
  closeModal('welcomeModal');
  updateSidebarMeta();
  navigate('dashboard');
  showToast('Welcome to TrackCash! You are all set.');
}

function startFreshMode() {
  if (!confirm('Clear sample data and run the 60-second setup? You can load sample data again anytime in Settings.')) return;
  saveState({
    version: 3,
    isSampleData: false,
    cashOnHand: 0,
    syncCashFromAccounts: true,
    emergencyGoal: 10000,
    profile: state.profile,
    accounts: [],
    debts: [],
    subscriptions: [],
    monthlyPlan: { expectedIncome: 0, extraDebtBudget: 0, categories: {} },
    checkins: [],
    privacy: state.privacy,
    sync: state.sync,
    settings: { extraMonthlyPayment: 0, payoffStrategy: 'avalanche' },
  });
  updateSidebarMeta();
  navigate('dashboard');
  openWelcomeModal();
}

/* ==================== EVENT WIRING ==================== */
function bindEvents() {
  document.querySelectorAll('.nav-item').forEach((btn) => btn.addEventListener('click', () => navigate(btn.dataset.view)));
  document.querySelectorAll('[data-goto]').forEach((btn) => btn.addEventListener('click', () => navigate(btn.dataset.goto)));
  document.getElementById('btnQuickCheckin').addEventListener('click', () => openCheckinWeek(getWeekStart(new Date())));
  document.getElementById('btnOpenWizardSidebar').addEventListener('click', openWizardModal);
  document.getElementById('btnTopWizard').addEventListener('click', openWizardModal);
  document.getElementById('btnDebtWizard').addEventListener('click', openWizardModal);
  document.getElementById('btnAddDebt').addEventListener('click', () => openDebtModal(null));
  document.getElementById('btnStartFreshBanner').addEventListener('click', startFreshMode);
  document.getElementById('btnEditCashBalance').addEventListener('click', () => navigate('accounts'));

  // Bank Accounts & CSV Connect
  document.getElementById('btnAddAccount').addEventListener('click', () => openAccountModal(null));
  document.getElementById('btnAddAcctFromMethod').addEventListener('click', () => openAccountModal(null));
  document.getElementById('btnOpenCsvModalGlobal').addEventListener('click', () => openCsvConnectModal(null));
  document.getElementById('btnCsvFromMethod').addEventListener('click', () => openCsvConnectModal(null));
  document.getElementById('btnImportCsvCheckin').addEventListener('click', () => openCsvConnectModal(null));
  document.getElementById('btnOpenDirectBank').addEventListener('click', openDirectBankModal);
  document.getElementById('btnDirectFromMethod').addEventListener('click', openDirectBankModal);

  // Free Google Drive & Bank Email Tabs / Actions
  document.querySelectorAll('#bankConnectTabBar .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#bankConnectTabBar .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.getElementById('bcPane-gdrive').hidden = btn.dataset.bctab !== 'gdrive';
      document.getElementById('bcPane-simplefin').hidden = btn.dataset.bctab !== 'simplefin';
      setSfError('');
    });
  });
  document.getElementById('btnShowGdriveGuide').addEventListener('click', () => openModal('gdriveGuideModal'));
  document.getElementById('btnOpenGdriveGuideFromSync').addEventListener('click', () => openModal('gdriveGuideModal'));
  document.getElementById('btnCopyGdriveScript').addEventListener('click', copyGdriveScriptToClipboard);
  document.getElementById('btnCopyGdriveScriptModal').addEventListener('click', copyGdriveScriptToClipboard);
  document.getElementById('btnParsePastedEmail').addEventListener('click', () => {
    setSfError('');
    const txt = document.getElementById('pasteEmailInput').value.trim();
    if (!txt) return setSfError('Paste a bank or credit card statement email first.');
    renderGdBankPreview(parseStatementEmailLocally(txt));
  });
  document.getElementById('btnGdPullBank').addEventListener('click', async () => {
    setSfError('');
    const url = document.getElementById('gdBankUrl').value.trim();
    const key = document.getElementById('gdBankKey').value.trim();
    if (!url || !key) return setSfError('Enter your Google Drive Web App URL and Secret Key first (or expand "Paste a bank statement email" below to try it now).');
    state.sync.gdriveUrl = url;
    state.sync.gdriveKey = key;
    saveState();
    try {
      const sep = url.includes('?') ? '&' : '?';
      const res = await fetch(`${url}${sep}action=pull_bank_data&key=${encodeURIComponent(key)}`);
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Google Drive script returned an error.');
      renderGdBankPreview(data);
      showToast('Pulled latest bank accounts, cards, due dates & spending!');
    } catch (err) {
      setSfError(`Could not reach Google Drive script: ${err.message}`);
    }
  });
  document.getElementById('btnGdPushSync').addEventListener('click', async () => {
    setSyncError('');
    const url = document.getElementById('gdSyncUrl').value.trim();
    const key = document.getElementById('gdSyncKey').value.trim();
    const pw = document.getElementById('syncPassphrase').value;
    if (!url || !key) return setSyncError('Enter your Google Drive Web App URL and Secret Key.');
    if (!pw || pw.length < 4) { document.getElementById('syncPassphrase').focus(); return setSyncError('First enter a Sync Password in Step 1.'); }
    try {
      const env = await encryptSyncEnvelope(pw);
      state.sync.gdriveUrl = url;
      state.sync.gdriveKey = key;
      // Use text/plain to avoid Google Apps Script CORS OPTIONS preflight
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'push_sync', key, envelope: env }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Save failed');
      state.sync.lastSyncedAt = new Date().toISOString();
      saveState();
      updateSidebarMeta();
      document.getElementById('syncStatusNote').textContent = `Saved privately to Google Drive · ${new Date().toLocaleString()}`;
      showToast('Saved encrypted snapshot to your Google Drive!');
    } catch (err) { setSyncError(`Google Drive save failed: ${err.message}`); }
  });
  document.getElementById('btnGdPullSync').addEventListener('click', async () => {
    setSyncError('');
    const url = document.getElementById('gdSyncUrl').value.trim();
    const key = document.getElementById('gdSyncKey').value.trim();
    const pw = document.getElementById('syncPassphrase').value;
    if (!url || !key) return setSyncError('Enter your Google Drive Web App URL and Secret Key.');
    if (!pw || pw.length < 4) { document.getElementById('syncPassphrase').focus(); return setSyncError('First enter your Sync Password in Step 1.'); }
    try {
      const sep = url.includes('?') ? '&' : '?';
      const res = await fetch(`${url}${sep}action=pull_sync&key=${encodeURIComponent(key)}`);
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'No sync snapshot found yet.');
      const decrypted = await decryptSyncEnvelope(data.envelope, pw);
      state.sync.gdriveUrl = url;
      state.sync.gdriveKey = key;
      applyIncomingSyncState(decrypted, syncMergeMode);
      updateSidebarMeta();
      document.getElementById('syncStatusNote').textContent = `Synced from Google Drive · ${new Date().toLocaleString()}`;
      navigate(currentView);
      showToast('Synced latest data from your Google Drive!');
    } catch (err) { setSyncError(`Google Drive sync failed: ${err.message}`); }
  });
  document.getElementById('btnSfConnect').addEventListener('click', claimSimpleFinToken);
  document.getElementById('btnSfSaveAccessDirectly').addEventListener('click', () => {
    const w = document.getElementById('sfManualAccessWrap');
    w.hidden = !w.hidden;
  });
  document.getElementById('btnSfApplyAccessUrl').addEventListener('click', () => {
    const u = document.getElementById('sfAccessUrlInput').value.trim();
    if (!u.startsWith('https://')) return setSfError('Access URL must start with https://');
    state.sync.simplefinAccessUrl = u;
    state.sync.simplefinProxyUrl = document.getElementById('sfProxyUrl').value.trim();
    saveState();
    document.getElementById('sfAccessUrlInput').value = '';
    openDirectBankModal();
    showToast('Read-only Access URL saved locally!');
  });
  document.getElementById('btnSfSyncNow').addEventListener('click', pullSimpleFinReadOnly);
  document.getElementById('btnSfDisconnect').addEventListener('click', () => {
    if (!confirm('Disconnect SimpleFIN read-only access from this device?')) return;
    state.sync.simplefinAccessUrl = '';
    state.sync.simplefinLastPull = null;
    saveState();
    openDirectBankModal();
    showToast('Disconnected read-only bank access.');
  });

  // Phone & Other PC Sync Hub (Simple, Friendly UX)
  document.getElementById('btnOpenSyncSidebar').addEventListener('click', openSyncModal);
  document.getElementById('btnOpenSyncSettings').addEventListener('click', openSyncModal);
  document.getElementById('btnOpenSettingsSidebar').addEventListener('click', () => navigate('settings'));
  document.getElementById('btnOpenWelcomeGuide').addEventListener('click', openWelcomeModal);
  document.getElementById('btnOpenFamilyReport').addEventListener('click', openFamilyReportModal);
  document.getElementById('btnMatrixReport').addEventListener('click', openFamilyReportModal);
  document.getElementById('btnPrintFamilyReport').addEventListener('click', () => window.print());

  // Welcome 60-second setup wizard
  document.querySelectorAll('#welcomeModePicker .kind-opt').forEach((btn) => {
    btn.addEventListener('click', () => { welcomeMode = btn.dataset.wmode; renderWelcomeStep(); });
  });
  document.getElementById('btnWelcomeNext').addEventListener('click', () => { if (welcomeStep < 3) { welcomeStep += 1; renderWelcomeStep(); } });
  document.getElementById('btnWelcomeBack').addEventListener('click', () => { if (welcomeStep > 1) { welcomeStep -= 1; renderWelcomeStep(); } });
  document.getElementById('btnWelcomeFinish').addEventListener('click', finishWelcomeSetup);

  // Weekly Check-In Quick Mode vs Detailed Mode
  document.querySelectorAll('#checkinModeToggle .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => setCheckinMode(btn.dataset.cimode));
  });
  document.getElementById('btnSwitchToDetailed').addEventListener('click', () => setCheckinMode('detailed'));
  ['qciIncome', 'qciEssentials', 'qciLifestyle', 'qciSaved'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updateQuickSummary);
  });
  document.getElementById('btnQuickFillBills').addEventListener('click', () => {
    const due = getBillsDueInWeek(checkinWeekStart);
    if (due.total > 0) {
      document.getElementById('qciEssentials').value = due.total.toFixed(2);
      updateQuickSummary();
      showToast(`Filled ${fmtMoney(due.total)} (${due.label}).`);
    }
  });
  document.getElementById('btnSaveQuickCheckin').addEventListener('click', saveQuickCheckin);
  document.getElementById('btnToggleSyncPw').addEventListener('click', () => {
    const pw = document.getElementById('syncPassphrase');
    const isPw = pw.type === 'password';
    pw.type = isPw ? 'text' : 'password';
    document.getElementById('btnToggleSyncPw').textContent = isPw ? 'Hide' : 'Show';
  });
  document.querySelectorAll('#syncMergeModePicker .kind-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncMergeMode = btn.dataset.merge;
      document.querySelectorAll('#syncMergeModePicker .kind-opt').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });
  document.getElementById('syncDeviceName').addEventListener('change', (e) => {
    state.sync.deviceName = e.target.value.trim() || detectFriendlyDeviceName();
    document.getElementById('syncDeviceSummary').textContent = `This device: ${state.sync.deviceName}`;
    saveState();
  });
  document.getElementById('btnExportEncryptedSync').addEventListener('click', async () => {
    setSyncError('');
    try {
      const pw = document.getElementById('syncPassphrase').value;
      if (!pw || pw.length < 4) {
        document.getElementById('syncPassphrase').focus();
        throw new Error('First type a Sync Password in Step 1 (at least 4 characters).');
      }
      const env = await encryptSyncEnvelope(pw);
      state.sync.lastSyncedAt = new Date().toISOString();
      saveState();
      downloadFile('TrackCash-Sync.tcsync', JSON.stringify(env), 'application/json');
      document.getElementById('syncStatusNote').textContent = `Saved sync file · ${new Date().toLocaleString()}`;
      showToast('Saved TrackCash-Sync.tcsync! Put it in iCloud, Drive, or email it to yourself.');
    } catch (err) { setSyncError(err.message); }
  });
  document.getElementById('importEncryptedSyncInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSyncError('');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const pw = document.getElementById('syncPassphrase').value;
        if (!pw || pw.length < 4) {
          document.getElementById('syncPassphrase').focus();
          throw new Error('Enter the same Sync Password in Step 1 to open this file.');
        }
        const env = JSON.parse(String(reader.result || '{}'));
        const decrypted = await decryptSyncEnvelope(env, pw);
        applyIncomingSyncState(decrypted, syncMergeMode);
        document.getElementById('syncStatusNote').textContent = `Updated from "${env.deviceName || 'other device'}" · ${new Date().toLocaleString()}`;
        navigate(currentView);
        showToast('Your devices are now synced!');
      } catch (err) { setSyncError(err.message); }
    };
    reader.readAsText(file);
    e.target.value = '';
  });
  document.getElementById('btnQuickShareCode').addEventListener('click', async () => {
    setSyncError('');
    try {
      const pw = document.getElementById('syncPassphrase').value;
      if (!pw || pw.length < 4) {
        document.getElementById('syncPassphrase').focus();
        throw new Error('First type a Sync Password in Step 1 (at least 4 characters).');
      }
      const env = await encryptSyncEnvelope(pw);
      const code = `TC1:${bytesToBase64(new TextEncoder().encode(JSON.stringify(env)))}`;
      const drawer = document.getElementById('syncCodeDrawer');
      drawer.hidden = false;
      document.getElementById('syncCodeLabel').textContent = 'Your Locked Sync Code (Send to your phone or PC)';
      document.getElementById('syncCodeBox').value = code;
      document.getElementById('btnApplySyncCode').hidden = true;
      document.getElementById('btnCopySyncCode').hidden = false;

      // Use native mobile Share Sheet when available (AirDrop, Messages, WhatsApp, Notes)
      if (navigator.share) {
        try {
          await navigator.share({ title: 'TrackCash Sync Code', text: code });
          showToast('Shared locked sync code!');
          return;
        } catch {
          // User canceled share sheet — fall through to copy
        }
      }
      try {
        await navigator.clipboard.writeText(code);
        showToast('Locked sync code copied! Paste it into Notes or Messages to your phone.');
      } catch {
        document.getElementById('syncCodeBox').select();
        showToast('Code ready — press Copy to send it to your other device.');
      }
    } catch (err) { setSyncError(err.message); }
  });
  document.getElementById('btnTogglePasteBox').addEventListener('click', () => {
    setSyncError('');
    const drawer = document.getElementById('syncCodeDrawer');
    drawer.hidden = false;
    document.getElementById('syncCodeLabel').textContent = 'Paste Your Shared Sync Code';
    document.getElementById('syncCodeBox').value = '';
    document.getElementById('syncCodeBox').focus();
    document.getElementById('btnCopySyncCode').hidden = true;
    document.getElementById('btnApplySyncCode').hidden = false;
  });
  document.getElementById('btnCopySyncCode').addEventListener('click', async () => {
    const val = document.getElementById('syncCodeBox').value.trim();
    if (!val) return setSyncError('Nothing to copy yet.');
    try { await navigator.clipboard.writeText(val); showToast('Copied! Send it to your other device.'); }
    catch { document.getElementById('syncCodeBox').select(); showToast('Select & copy the highlighted code.'); }
  });
  document.getElementById('btnApplySyncCode').addEventListener('click', async () => {
    setSyncError('');
    try {
      const pw = document.getElementById('syncPassphrase').value;
      if (!pw || pw.length < 4) {
        document.getElementById('syncPassphrase').focus();
        throw new Error('Enter the same Sync Password in Step 1 first.');
      }
      const raw = document.getElementById('syncCodeBox').value.trim();
      if (!raw.startsWith('TC1:')) throw new Error('Please paste the full sync code starting with TC1:');
      const env = JSON.parse(new TextDecoder().decode(base64ToBytes(raw.slice(4))));
      const decrypted = await decryptSyncEnvelope(env, pw);
      applyIncomingSyncState(decrypted, syncMergeMode);
      document.getElementById('syncStatusNote').textContent = `Updated from "${env.deviceName || 'other device'}" · ${new Date().toLocaleString()}`;
      document.getElementById('syncCodeDrawer').hidden = true;
      navigate(currentView);
      showToast('This device is now synced!');
    } catch (err) { setSyncError(err.message); }
  });
  document.getElementById('btnPushRemoteSync').addEventListener('click', async () => {
    setSyncError('');
    const url = document.getElementById('syncRemoteUrl').value.trim();
    const auth = document.getElementById('syncRemoteAuth').value.trim();
    if (!url) return setSyncError('Enter your cloud / WebDAV link first.');
    try {
      const env = await encryptSyncEnvelope(document.getElementById('syncPassphrase').value);
      state.sync.remoteUrl = url;
      state.sync.remoteAuth = auth;
      const headers = { 'Content-Type': 'application/json' };
      if (auth) headers.Authorization = auth;
      const res = await fetch(url, { method: 'PUT', headers, body: JSON.stringify(env) });
      if (!res.ok) throw new Error(`Server returned HTTP ${res.status}`);
      state.sync.lastSyncedAt = new Date().toISOString();
      saveState();
      document.getElementById('syncStatusNote').textContent = `Uploaded to cloud link · ${new Date().toLocaleString()}`;
      showToast('Uploaded securely!');
    } catch (err) { setSyncError(`Upload failed: ${err.message}`); }
  });
  document.getElementById('btnPullRemoteSync').addEventListener('click', async () => {
    setSyncError('');
    const url = document.getElementById('syncRemoteUrl').value.trim();
    const auth = document.getElementById('syncRemoteAuth').value.trim();
    if (!url) return setSyncError('Enter your cloud / WebDAV link first.');
    try {
      const headers = {};
      if (auth) headers.Authorization = auth;
      const res = await fetch(url, { method: 'GET', headers });
      if (!res.ok) throw new Error(`Server returned HTTP ${res.status}`);
      const env = await res.json();
      const decrypted = await decryptSyncEnvelope(env, document.getElementById('syncPassphrase').value);
      state.sync.remoteUrl = url;
      state.sync.remoteAuth = auth;
      applyIncomingSyncState(decrypted, syncMergeMode);
      document.getElementById('syncStatusNote').textContent = `Updated from cloud link · ${new Date().toLocaleString()}`;
      navigate(currentView);
      showToast('Downloaded & synced!');
    } catch (err) { setSyncError(`Download failed: ${err.message}`); }
  });
  document.getElementById('csvFileInput').addEventListener('change', (e) => { if (e.target.files?.[0]) handleCsvUpload(e.target.files[0]); });
  document.getElementById('btnApplyCsvToCheckin').addEventListener('click', applyCsvToWeeklyCheckin);

  document.getElementById('accountForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const editId = document.getElementById('acctEditId').value;
    const existing = editId ? state.accounts.find((x) => x.id === editId) : null;
    const record = {
      id: editId || makeId('acct'),
      institution: document.getElementById('acctInstitution').value.trim(),
      name: document.getElementById('acctNickname').value.trim(),
      type: document.getElementById('acctType').value,
      ownerId: document.getElementById('acctOwner').value || 'joint',
      last4: document.getElementById('acctLast4').value.replace(/\D/g, '').slice(0, 4),
      balance: Number(document.getElementById('acctBalance').value) || 0,
      apy: Number(document.getElementById('acctApy').value) || 0,
      status: existing?.status || 'Manual',
      lastSynced: existing?.lastSynced || null,
      lastUpdatedAt: new Date().toISOString(),
      note: document.getElementById('acctNote').value.trim(),
    };
    if (editId) {
      const idx = state.accounts.findIndex((x) => x.id === editId);
      if (idx >= 0) state.accounts[idx] = record;
    } else {
      state.accounts.push(record);
    }
    if (state.syncCashFromAccounts) state.cashOnHand = getAccountTotals().liquid;
    saveState();
    closeModal('accountModal');
    renderAccountsView();
    updateSidebarMeta();
    showToast(editId ? 'Bank account updated.' : 'Bank account added!');
  });

  // Profile & Household Modal
  document.getElementById('btnOpenProfile').addEventListener('click', openProfileModal);
  document.querySelectorAll('#profileModePicker .kind-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      updateProfileModeUI(btn.dataset.mode);
      if (btn.dataset.mode === 'family' && profileDraftMembers.length < 2) {
        profileDraftMembers.push({ id: makeId('m'), name: 'Wife', color: MEMBER_COLORS[profileDraftMembers.length % MEMBER_COLORS.length] });
        renderProfileMembersEditor();
      }
    });
  });
  document.getElementById('btnAddHouseholdMember').addEventListener('click', () => {
    profileDraftMembers.push({ id: makeId('m'), name: `Member ${profileDraftMembers.length + 1}`, color: MEMBER_COLORS[profileDraftMembers.length % MEMBER_COLORS.length] });
    renderProfileMembersEditor();
  });
  document.getElementById('profileForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const mode = document.getElementById('profileModeInput').value;
    const householdName = document.getElementById('profileHouseholdName').value.trim() || 'My Household';
    // Preserve ALL member IDs even when switching to Solo so toggling back to Family never loses ownership links
    const members = profileDraftMembers.length
      ? profileDraftMembers.map((m, i) => ({ ...m, name: m.name.trim() || `Member ${i + 1}` }))
      : [{ id: 'm1', name: householdName, color: '#1B7A54' }];
    state.profile = { mode, householdName, members };
    if (mode === 'solo') ownerFilter = 'all';
    saveState();
    closeModal('profileModal');
    updateSidebarMeta();
    navigate(currentView);
    showToast(`Profile updated (${mode === 'family' ? 'Family' : 'Solo'} mode)!`);
  });

  // Bills, Subscriptions & Forecast Plan
  document.getElementById('btnAddSub').addEventListener('click', () => openSubModal(null));
  document.getElementById('btnExportIcs').addEventListener('click', exportAllSubscriptionsIcs);
  document.getElementById('btnExportIcsTop').addEventListener('click', exportAllSubscriptionsIcs);
  document.getElementById('btnAutoFillPlan').addEventListener('click', autoFillPlanFromActuals);
  document.getElementById('btnSavePlan').addEventListener('click', () => {
    state.monthlyPlan.expectedIncome = Math.max(0, Number(document.getElementById('planExpectedIncome').value) || 0);
    state.monthlyPlan.extraDebtBudget = Math.max(0, Number(document.getElementById('planExtraDebt').value) || 0);
    state.settings.extraMonthlyPayment = state.monthlyPlan.extraDebtBudget;
    document.querySelectorAll('.plan-cat-input').forEach((inp) => {
      state.monthlyPlan.categories[inp.dataset.cat] = Math.max(0, Number(inp.value) || 0);
    });
    saveState();
    renderPlansView();
    showToast('Monthly forecast & spending plan saved!');
  });
  document.getElementById('subForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const editId = document.getElementById('subEditId').value;
    const record = {
      id: editId || makeId('sub'),
      name: document.getElementById('subName').value.trim(),
      category: document.getElementById('subCategory').value,
      ownerId: document.getElementById('subOwner').value || 'joint',
      amount: Number(document.getElementById('subAmount').value) || 0,
      frequency: document.getElementById('subFrequency').value,
      nextDate: document.getElementById('subNextDate').value,
      accountId: document.getElementById('subAccount').value || null,
      note: document.getElementById('subNote').value.trim(),
      active: document.getElementById('subActive').checked,
    };
    if (editId) {
      const idx = state.subscriptions.findIndex((x) => x.id === editId);
      if (idx >= 0) state.subscriptions[idx] = record;
    } else state.subscriptions.push(record);
    saveState();
    closeModal('subModal');
    renderPlansView();
    updateSidebarMeta();
    showToast(editId ? 'Subscription updated.' : 'Subscription added!');
  });

  // Mobile drawer
  document.getElementById('mobileMenuBtn').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
    document.getElementById('sidebarBackdrop').classList.toggle('open');
  });
  document.getElementById('sidebarBackdrop').addEventListener('click', () => {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarBackdrop').classList.remove('open');
  });

  // Timeframe toggle
  document.querySelectorAll('#timeframeControl .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      dashboardRange = btn.dataset.range;
      document.querySelectorAll('#timeframeControl .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      renderDashboard();
    });
  });

  // Weekly Check-In controls
  document.getElementById('btnPrevWeek').addEventListener('click', () => loadCheckinWeek(addDaysISO(checkinWeekStart, -7)));
  document.getElementById('btnNextWeek').addEventListener('click', () => loadCheckinWeek(addDaysISO(checkinWeekStart, 7)));
  document.getElementById('btnJumpCurrentWeek').addEventListener('click', () => loadCheckinWeek(getWeekStart(new Date())));
  document.getElementById('checkinDateInput').addEventListener('change', (e) => { if (e.target.value) loadCheckinWeek(e.target.value); });
  document.getElementById('btnCopyLastWeek').addEventListener('click', copyLastWeekIntoDraft);
  document.getElementById('btnAddIncomeRow').addEventListener('click', () => { checkinDraft.income.push({ id: makeId('inc'), source: '', amount: '', note: '' }); renderCheckinIncomeRows(); });
  document.querySelectorAll('[data-income-preset]').forEach((chip) => {
    chip.addEventListener('click', () => { checkinDraft.income.push({ id: makeId('inc'), source: chip.dataset.incomePreset, amount: '', note: '' }); renderCheckinIncomeRows(); });
  });
  document.getElementById('btnSaveCheckin').addEventListener('click', saveCurrentCheckin);
  document.getElementById('btnClearCheckinForm').addEventListener('click', () => {
    checkinDraft = createEmptyDraft(checkinWeekStart);
    document.getElementById('ciNotes').value = '';
    renderCheckinIncomeRows();
    renderCheckinCategoryGroup('essentials', 'ciEssentialsRows');
    renderCheckinDebtRows();
    renderCheckinCategoryGroup('lifestyle', 'ciLifestyleRows');
    renderCheckinCategoryGroup('savings', 'ciSavingsRows');
    updateCheckinSummary();
  });

  // Debt Kind filter tabs, picker, sort & simulator
  document.querySelectorAll('#debtKindFilter .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      debtFilterKind = btn.dataset.kind;
      debtFilterCategory = 'all';
      renderDebtsView();
    });
  });
  document.querySelectorAll('#debtKindPicker .kind-opt').forEach((btn) => {
    btn.addEventListener('click', () => setDebtKindUI(btn.dataset.kind));
  });
  document.getElementById('debtSortSelect').addEventListener('change', (e) => { debtSort = e.target.value; renderDebtsView(); });
  document.querySelectorAll('#strategyToggle .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => { state.settings.payoffStrategy = btn.dataset.strategy; saveState(); renderDebtsView(); });
  });
  const syncExtra = (val) => { state.settings.extraMonthlyPayment = Math.max(0, Number(val) || 0); saveState(); renderDebtsView(); };
  document.getElementById('extraPaymentRange').addEventListener('input', (e) => syncExtra(e.target.value));
  document.getElementById('extraPaymentInput').addEventListener('change', (e) => syncExtra(e.target.value));

  document.getElementById('debtForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const editId = document.getElementById('debtEditId').value;
    const debtKind = document.getElementById('debtKindInput').value;
    const balance = Number(document.getElementById('debtBalance').value) || 0;
    const origRaw = document.getElementById('debtOriginalBalance').value;
    const record = {
      id: editId || makeId('debt'),
      debtKind,
      ownerId: document.getElementById('debtOwner').value || 'joint',
      name: document.getElementById('debtName').value.trim(),
      category: document.getElementById('debtCategory').value,
      balance,
      originalBalance: origRaw !== '' ? Number(origRaw) : balance,
      apr: debtKind === 'bank' ? (Number(document.getElementById('debtApr').value) || 0) : 0,
      minimum: Number(document.getElementById('debtMinimum').value) || 0,
      dueDay: document.getElementById('debtDueDay').value ? Number(document.getElementById('debtDueDay').value) : null,
      accountId: document.getElementById('debtAccount')?.value || null,
      lastUpdatedAt: new Date().toISOString(),
      note: document.getElementById('debtNote').value.trim(),
    };
    if (editId) {
      const idx = state.debts.findIndex((d) => d.id === editId);
      if (idx >= 0) state.debts[idx] = record;
    } else state.debts.push(record);
    saveState();
    closeModal('debtModal');
    renderDebtsView();
    updateSidebarMeta();
    showToast(editId ? 'Debt updated.' : 'Debt added!');
  });

  document.getElementById('paymentForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const did = document.getElementById('paymentDebtId').value;
    const amt = Number(document.getElementById('paymentAmount').value) || 0;
    const d = state.debts.find((x) => x.id === did);
    if (!d || amt <= 0) return;
    const actual = Math.min(amt, Number(d.balance));
    d.balance = Math.max(0, Math.round((Number(d.balance) - actual) * 100) / 100);
    if (document.getElementById('paymentDeductCash').checked) adjustPrimaryCheckingBalance(-actual);
    saveState();
    closeModal('paymentModal');
    renderDebtsView();
    updateSidebarMeta();
    showToast(`Applied ${fmtMoneyExact(actual)} payment to ${d.name}.`);
  });

  // Wizard controls
  document.getElementById('btnWizardNext').addEventListener('click', () => {
    if (!wizardSelectedCats.size) return showToast('Select at least one debt category.', true);
    wizardStep = 2;
    renderWizard();
  });
  document.getElementById('btnWizardBack').addEventListener('click', () => { wizardStep = 1; renderWizard(); });
  document.getElementById('btnWizardSave').addEventListener('click', () => {
    let added = 0;
    document.querySelectorAll('#wizardDetailsList .wiz-detail-card').forEach((card) => {
      const cat = card.dataset.cat;
      const debtKind = card.querySelector('.wd-kind').value;
      const name = card.querySelector('.wd-name').value.trim() || getDebtCategory(cat).label;
      const balance = Number(card.querySelector('.wd-bal').value) || 0;
      const apr = debtKind === 'bank' ? (Number(card.querySelector('.wd-apr').value) || 0) : 0;
      const minimum = Number(card.querySelector('.wd-min').value) || 0;
      if (balance > 0) {
        state.debts.push({ id: makeId('debt'), debtKind, name, category: cat, balance, originalBalance: balance, apr, minimum, dueDay: null, note: '' });
        added += 1;
      }
    });
    if (!added) return showToast('Enter a balance greater than $0 for at least one debt.', true);
    saveState();
    closeModal('wizardModal');
    updateSidebarMeta();
    showToast(`Added ${added} debt account${added === 1 ? '' : 's'}!`);
    navigate('debts');
  });

  // Modals close / escape
  document.querySelectorAll('[data-close-modal]').forEach((btn) => btn.addEventListener('click', () => closeModal(btn.dataset.closeModal)));
  document.querySelectorAll('.modal-overlay').forEach((ov) => ov.addEventListener('click', (e) => { if (e.target === ov) ov.hidden = true; }));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') document.querySelectorAll('.modal-overlay:not([hidden])').forEach((m) => { m.hidden = true; });
  });

  // Privacy Passcode Lock
  document.getElementById('btnSidebarLock').addEventListener('click', showLockScreen);
  document.getElementById('btnSetPin').addEventListener('click', () => {
    document.getElementById('pinForm').reset();
    openModal('pinModal');
  });
  document.getElementById('btnRemovePin').addEventListener('click', () => {
    if (!confirm('Remove local passcode lock?')) return;
    state.privacy.pinHash = null;
    saveState();
    renderSettingsView();
    updateSidebarMeta();
    showToast('Passcode lock removed.');
  });
  document.getElementById('pinForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const p1 = document.getElementById('newPinInput').value;
    const p2 = document.getElementById('confirmPinInput').value;
    if (p1 !== p2) return showToast('Passcodes do not match.', true);
    state.privacy.pinHash = await hashPasscode(p1);
    saveState();
    closeModal('pinModal');
    renderSettingsView();
    updateSidebarMeta();
    showToast('Privacy passcode enabled!');
  });
  document.getElementById('unlockForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const entered = document.getElementById('unlockPinInput').value;
    const hash = await hashPasscode(entered);
    if (hash === state.privacy.pinHash) {
      document.getElementById('lockOverlay').hidden = true;
      document.getElementById('unlockError').hidden = true;
    } else {
      document.getElementById('unlockError').hidden = false;
      document.getElementById('unlockPinInput').select();
    }
  });

  // Settings & backups
  document.getElementById('btnSaveSettings').addEventListener('click', () => {
    state.syncCashFromAccounts = document.getElementById('settingSyncCashFromAccounts').checked;
    state.cashOnHand = Number(document.getElementById('settingCashBalance').value) || 0;
    state.emergencyGoal = Number(document.getElementById('settingEmergencyGoal').value) || 10000;
    saveState();
    showToast('Preferences saved privately.');
  });
  document.getElementById('btnExportJson').addEventListener('click', () => {
    downloadFile('trackcash-backup.json', JSON.stringify(state, null, 2), 'application/json');
    showToast('Backup JSON downloaded.');
  });
  document.getElementById('importJsonInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!Array.isArray(parsed.debts) || !Array.isArray(parsed.checkins)) throw new Error('Invalid format');
        saveState(parsed);
        showToast('Backup imported successfully!');
        navigate('dashboard');
      } catch {
        showToast('Invalid JSON backup file.', true);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });
  document.getElementById('btnExportCsvHistory').addEventListener('click', exportHistoryCsv);
  document.getElementById('btnExportDebtsCsv').addEventListener('click', exportDebtsCsv);
  document.getElementById('btnLoadSampleData').addEventListener('click', () => {
    saveState(createSampleState());
    showToast('Sample data loaded.');
    navigate('dashboard');
  });
  document.getElementById('btnClearAllData').addEventListener('click', startFreshMode);
}

/* ==================== BOOT ==================== */
document.addEventListener('DOMContentLoaded', () => {
  bindEvents();
  updateSidebarMeta();
  renderDashboard();
  if (state.privacy?.pinHash) showLockScreen();
});
