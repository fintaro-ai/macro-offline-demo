// Cash-flow data model: pure functions, no DOM, no wall-clock time.
// All dates are ISO strings 'YYYY-MM-DD'; every date calculation runs in UTC so
// results never depend on the machine's time zone. Money is summed in integer
// cents and converted back to euros, so balances carry no floating-point drift.

export const CATEGORIES = Object.freeze([
  Object.freeze({ id: 'kunden', label: 'Kundenprojekte', kind: 'income' }),
  Object.freeze({ id: 'abos', label: 'Wartung & Retainer', kind: 'income' }),
  Object.freeze({ id: 'foerderung', label: 'Förderungen & Sonstiges', kind: 'income' }),
  Object.freeze({ id: 'personal', label: 'Freelancer & Personal', kind: 'expense' }),
  Object.freeze({ id: 'steuer', label: 'Steuern & Abgaben', kind: 'expense' }),
  Object.freeze({ id: 'sv', label: 'SVS & Versicherungen', kind: 'expense' }),
  Object.freeze({ id: 'ki', label: 'KI & Software-Abos', kind: 'expense' }),
  Object.freeze({ id: 'infra', label: 'Hosting & Server', kind: 'expense' }),
  Object.freeze({ id: 'buero', label: 'Büro & Sonstiges', kind: 'expense' }),
]);

export const SCENARIOS = Object.freeze({
  base: Object.freeze({ id: 'base', label: 'Basis', incomeFactor: 1, expenseFactor: 1 }),
  conservative: Object.freeze({ id: 'conservative', label: 'Vorsichtig', incomeFactor: 0.6, expenseFactor: 1.1 }),
  optimistic: Object.freeze({ id: 'optimistic', label: 'Optimistisch', incomeFactor: 1.25, expenseFactor: 1 }),
});

export const RESERVE_EUR = 5000;

const DAY_MS = 86400000;
const MONTHS_SHORT = ['Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const LEVEL_RANK = { critical: 0, warning: 1, info: 2 };
const LARGE_OUTFLOW_EUR = 1000;

// ---------- internal helpers ----------

// Euros -> integer cents, rounding half away from zero (the small epsilon absorbs
// binary artefacts such as 1.005 * 100 = 100.49999…).
function toCents(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  const c = Math.round(Math.abs(v) * 100 + 1e-6);
  return c === 0 ? 0 : Math.sign(v) * c;
}

function fromCents(c) {
  return c === 0 ? 0 : c / 100;
}

function isoToMs(iso) {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  const d = Number(iso.slice(8, 10));
  return Date.UTC(y, m - 1, d);
}

function msToIso(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

// 'YYYY-MM' shifted by n months.
function shiftMonth(ym, n) {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7)) - 1 + n;
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return `${String(yy).padStart(4, '0')}-${String(mm + 1).padStart(2, '0')}`;
}

function txList(ds) {
  return ds && Array.isArray(ds.transactions) ? ds.transactions : [];
}

function todayOf(ds) {
  return ds.meta.today;
}

function openingDateOf(ds) {
  return ds.meta.openingDate || '0000-01-01';
}

function scenarioOf(id) {
  return Object.prototype.hasOwnProperty.call(SCENARIOS, id) ? SCENARIOS[id] : SCENARIOS.base;
}

// Planned amount after the scenario factor (income = positive amounts).
function scaledCents(amount, scenario) {
  const factor = amount >= 0 ? scenario.incomeFactor : scenario.expenseFactor;
  return toCents(amount * factor);
}

// ---------- dates ----------

export function addDays(iso, n) {
  return msToIso(isoToMs(iso) + Math.round(n) * DAY_MS);
}

export function daysBetween(a, b) {
  return Math.round((isoToMs(b) - isoToMs(a)) / DAY_MS);
}

export function monthKey(iso) {
  return String(iso).slice(0, 7);
}

// ---------- formatting (de-AT) ----------

const EUR_FORMAT = new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR' });

// '18.000,00 €' with U+00A0 before the euro sign. de-AT's Intl pattern puts the
// sign in front ('€ 18.000,00'); the contract wants it behind the number, so the
// numeric parts from Intl are reassembled in that order.
export function formatEUR(n) {
  const value = fromCents(toCents(n));
  let out = '';
  for (const part of EUR_FORMAT.formatToParts(value)) {
    if (part.type === 'minusSign') out += '-';
    else if (part.type === 'integer' || part.type === 'fraction') out += part.value;
    else if (part.type === 'group') out += '.';
    else if (part.type === 'decimal') out += ',';
  }
  return `${out}\u00A0€`;
}

export function formatDate(iso) {
  const s = String(iso);
  return `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)}`;
}

export function formatMonth(ym) {
  const s = String(ym);
  const m = Number(s.slice(5, 7));
  return `${MONTHS_SHORT[m - 1]} ${s.slice(2, 4)}`;
}

// ---------- balances ----------

export function balanceAt(ds, iso) {
  const from = openingDateOf(ds);
  let cents = toCents(ds.meta.openingBalance || 0);
  for (const tx of txList(ds)) {
    if (tx.status === 'booked' && tx.date >= from && tx.date <= iso) cents += toCents(tx.amount);
  }
  return fromCents(cents);
}

export function balanceSeries(ds) {
  const today = todayOf(ds);
  let from = ds.meta.openingDate;
  if (!from) {
    // Without an opening date the series starts at the first booking.
    for (const tx of txList(ds)) if (tx.status === 'booked' && (!from || tx.date < from)) from = tx.date;
  }
  if (!from || from > today) return [{ date: today, balance: balanceAt(ds, today) }];
  const byDate = new Map();
  for (const tx of txList(ds)) {
    if (tx.status !== 'booked' || tx.date < from || tx.date > today) continue;
    byDate.set(tx.date, (byDate.get(tx.date) || 0) + toCents(tx.amount));
  }
  const points = [];
  let cents = toCents(ds.meta.openingBalance || 0);
  for (let d = from; d <= today; d = addDays(d, 1)) {
    cents += byDate.get(d) || 0;
    points.push({ date: d, balance: fromCents(cents) });
  }
  return points;
}

export function forecastSeries(ds, scenarioId = 'base') {
  const scenario = scenarioOf(scenarioId);
  const today = todayOf(ds);
  const byDate = new Map();
  let horizon = today;
  for (const tx of txList(ds)) {
    if (tx.status !== 'planned' || tx.date <= today) continue;
    byDate.set(tx.date, (byDate.get(tx.date) || 0) + scaledCents(tx.amount, scenario));
    if (tx.date > horizon) horizon = tx.date;
  }
  let cents = toCents(balanceAt(ds, today));
  const points = [{ date: today, balance: fromCents(cents) }];
  for (let d = addDays(today, 1); d <= horizon; d = addDays(d, 1)) {
    cents += byDate.get(d) || 0;
    points.push({ date: d, balance: fromCents(cents) });
  }
  return points;
}

// ---------- aggregates ----------

// Booked income/expense per calendar month for the last N months up to and
// including today's month. Income = positive amounts, expense = negative
// amounts as a positive number. Months without bookings are returned as zeros.
export function monthlyTotals(ds, { months = 12 } = {}) {
  const today = todayOf(ds);
  const count = Math.max(0, Math.floor(months));
  const endYm = monthKey(today);
  const keys = [];
  for (let i = count - 1; i >= 0; i--) keys.push(shiftMonth(endYm, -i));
  const sums = new Map(keys.map((k) => [k, { inc: 0, exp: 0 }]));
  for (const tx of txList(ds)) {
    if (tx.status !== 'booked' || tx.date > today) continue;
    const bucket = sums.get(monthKey(tx.date));
    if (!bucket) continue;
    const c = toCents(tx.amount);
    if (c >= 0) bucket.inc += c;
    else bucket.exp -= c;
  }
  return keys.map((k) => {
    const { inc, exp } = sums.get(k);
    return { month: k, label: formatMonth(k), income: fromCents(inc), expense: fromCents(exp), net: fromCents(inc - exp) };
  });
}

// Totals per category of the given kind within [from, to] (both inclusive).
// Defaults: the last 90 days up to today, i.e. today−89 … today.
export function categoryBreakdown(ds, { from, to, kind = 'expense' } = {}) {
  const today = todayOf(ds);
  const end = to || today;
  const start = from || addDays(today, -89);
  const cats = CATEGORIES.filter((c) => c.kind === kind);
  const sums = new Map(cats.map((c) => [c.id, 0]));
  for (const tx of txList(ds)) {
    if (tx.date < start || tx.date > end || !sums.has(tx.category)) continue;
    sums.set(tx.category, sums.get(tx.category) + toCents(tx.amount));
  }
  const sign = kind === 'expense' ? -1 : 1;
  return cats
    .map((c, order) => ({ id: c.id, label: c.label, cents: sign * sums.get(c.id), order }))
    .filter((r) => r.cents > 0)
    .sort((a, b) => b.cents - a.cents || a.order - b.order)
    .map((r) => ({ id: r.id, label: r.label, total: fromCents(r.cents) }));
}

// The full calendar months behind burn3m / avgNet3m: the 3 months before
// today's month, minus any month before the month of meta.openingDate. Those
// months hold no data; counting them as zero-spend months would understate
// the burn and overstate the runway of a short import.
// -> [{month, label, income, expense, net}] (0–3 entries, ascending)
export function kpiMonths(ds) {
  let start = ds.meta.openingDate;
  if (!start) {
    for (const tx of txList(ds)) if (tx.status === 'booked' && (!start || tx.date < start)) start = tx.date;
  }
  const startKey = monthKey(start || todayOf(ds));
  return monthlyTotals(ds, { months: 4 }).slice(0, 3).filter((m) => m.month >= startKey);
}

// Key figures for the stat tiles.
// - net30: booked net of the last 30 days (today−29 … today)
// - burn3m / avgNet3m: averages over kpiMonths(ds), i.e. up to 3 full calendar
//   months before today's month that lie inside the data (0 when there is none)
// - runwayMonths: balance / −avgNet3m when avgNet3m < 0 (1 decimal), otherwise
//   null (also when there is no full month of data to base it on)
// - upcomingIn30 / upcomingOut30: planned in/out (unscaled) with today < date <= today+30
export function kpis(ds) {
  const today = todayOf(ds);
  const balance = balanceAt(ds, today);
  const from30 = addDays(today, -29);
  const to30 = addDays(today, 30);
  let net30 = 0;
  let in30 = 0;
  let out30 = 0;
  for (const tx of txList(ds)) {
    const c = toCents(tx.amount);
    if (tx.status === 'booked' && tx.date >= from30 && tx.date <= today) net30 += c;
    if (tx.status === 'planned' && tx.date > today && tx.date <= to30) {
      if (c >= 0) in30 += c;
      else out30 -= c;
    }
  }
  const full = kpiMonths(ds);
  const n = full.length;
  const expCents = full.reduce((s, m) => s + toCents(m.expense), 0);
  const netCents = full.reduce((s, m) => s + toCents(m.net), 0);
  const burn3m = n ? fromCents(Math.round(expCents / n)) : 0;
  const avgNet3m = n ? fromCents(Math.round(netCents / n)) : 0;
  const runwayMonths = n && avgNet3m < 0 ? Math.max(0, Math.round((balance / -avgNet3m) * 10) / 10) : null;
  return {
    balance,
    net30: fromCents(net30),
    burn3m,
    avgNet3m,
    runwayMonths,
    upcomingIn30: fromCents(in30),
    upcomingOut30: fromCents(out30),
  };
}

export function upcoming(ds, { days = 45 } = {}) {
  const today = todayOf(ds);
  const end = addDays(today, days);
  return txList(ds)
    .filter((tx) => tx.status === 'planned' && tx.date > today && tx.date <= end)
    .map((tx, i) => ({ tx, i }))
    .sort((a, b) => (a.tx.date < b.tx.date ? -1 : a.tx.date > b.tx.date ? 1 : a.i - b.i))
    .map((r) => r.tx);
}

// ---------- alerts ----------

function firstBreach(points) {
  for (const p of points) if (p.balance < RESERVE_EUR) return p;
  return null;
}

// For a breach on today: when the scenario brings the balance back up.
function recoveryText(points, today, label) {
  const back = points.find((p) => p.date > today && p.balance >= RESERVE_EUR);
  if (!back) return `; im Szenario „${label}“ bis ${formatDate(points[points.length - 1].date)} nicht wieder darüber`;
  const again = points.find((p) => p.date > back.date && p.balance < RESERVE_EUR);
  return `; im Szenario „${label}“ erst ab ${formatDate(back.date)} wieder darüber${again ? `, ab ${formatDate(again.date)} erneut darunter` : ''}`;
}

function lowPoint(points) {
  let low = points[0];
  for (const p of points) if (p.balance < low.balance) low = p;
  return low;
}

export function alerts(ds) {
  const today = todayOf(ds);
  const end30 = addDays(today, 30);
  const list = [];

  for (const tx of txList(ds)) {
    if (tx.status !== 'planned' || tx.date <= today || tx.date > end30) continue;
    if (toCents(tx.amount) > -LARGE_OUTFLOW_EUR * 100) continue;
    const to = tx.counterparty ? ` an ${tx.counterparty}` : '';
    list.push({
      id: `outflow-${tx.id}`,
      level: 'warning',
      title: `Große Abbuchung: ${tx.label}`,
      detail: `${formatEUR(-tx.amount)} am ${formatDate(tx.date)}${to} – Deckung auf dem Konto einplanen.`,
      date: tx.date,
    });
  }

  for (const id of Object.keys(SCENARIOS)) {
    const scenario = SCENARIOS[id];
    const points = forecastSeries(ds, id);
    const breach = firstBreach(points);
    if (breach) {
      list.push({
        id: `reserve-${id}`,
        level: id === 'base' ? 'critical' : 'warning',
        title: `Reserve unterschritten (${scenario.label})`,
        detail: breach.date === today
          ? `Der Kontostand liegt schon heute (${formatDate(today)}) mit ${formatEUR(breach.balance)} unter der Mindestreserve von ${formatEUR(RESERVE_EUR)}${recoveryText(points, today, scenario.label)}.`
          : `Im Szenario „${scenario.label}“ fällt der Kontostand am ${formatDate(breach.date)} auf ${formatEUR(breach.balance)} – unter die Mindestreserve von ${formatEUR(RESERVE_EUR)}.`,
        date: breach.date,
        scenario: id,
      });
    } else if (id === 'base') {
      const low = lowPoint(points);
      const horizon = points[points.length - 1].date;
      list.push({
        id: 'reserve-base-ok',
        level: 'info',
        title: 'Reserve hält im Basis-Szenario',
        detail: `Bis ${formatDate(horizon)} bleibt der Kontostand über der Mindestreserve von ${formatEUR(RESERVE_EUR)}; Tiefststand ${formatEUR(low.balance)} am ${formatDate(low.date)}.`,
        date: low.date,
        scenario: id,
      });
    }
  }

  return list
    .map((a, i) => ({ a, i }))
    .sort((x, y) => {
      const r = LEVEL_RANK[x.a.level] - LEVEL_RANK[y.a.level];
      if (r) return r;
      const dx = x.a.date || '9999-12-31';
      const dy = y.a.date || '9999-12-31';
      if (dx !== dy) return dx < dy ? -1 : 1;
      return x.i - y.i;
    })
    .map((r) => r.a);
}
