// Synthetic, seeded demo data for a small Austrian IT services company (a GmbH
// with its managing owner, one freelance developer and a handful of customers).
// Every name and amount is invented. Same seed + same options = same dataset.

import { addDays, daysBetween, monthKey } from './model.js';

const HISTORY_START = '2026-01-01';
const PLAN_END = '2027-05-31';

const MONTH_NAMES = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

// Target customer revenue (gross, incl. 20 % USt) per calendar month; SEASON is
// the fallback for months outside this table. The autumn dip is intentional: it
// gives the dashboard a negative 3-month trend (and so a runway). The planned
// months keep the base scenario well above the reserve, while the conservative
// factors (income ×0.6, expenses ×1.1) push it below the reserve in spring 2027.
const REVENUE_TARGET = {
  '2026-01': 5400, '2026-02': 6400, '2026-03': 7600, '2026-04': 8400,
  '2026-05': 7800, '2026-06': 7000, '2026-07': 6200, '2026-08': 4400,
  '2026-09': 5600, '2026-10': 5200, '2026-11': 5000, '2026-12': 5800,
  '2027-01': 5600, '2027-02': 6400, '2027-03': 7000, '2027-04': 7400, '2027-05': 7200,
};
const SEASON = [6000, 7000, 8000, 8600, 8000, 7400, 6600, 4600, 6400, 6000, 5600, 5600];

const CUSTOMERS = [
  'Almblick Hotels GmbH',
  'Kanzlei Pichler & Partner',
  'Praxis Dr. Lindner',
  'Murtaler Holzbau GmbH',
  'Seewinkel Weinhandel e.U.',
  'Donauwelle Reisen GmbH',
  'Grünberg Optik KG',
  'Bäckerei Steinhauser',
  'Tauernblick Bergbahnen GmbH',
  'Steuerberatung Wallner',
];
const PROJECTS = [
  'Webshop-Relaunch',
  'Server-Migration',
  'M365-Umstellung',
  'Buchungsportal',
  'Datenschutz-Audit',
  'API-Anbindung Warenwirtschaft',
  'Netzwerk-Erneuerung',
  'KI-Chatbot Prototyp',
  'Backup-Konzept',
  'Intranet-Update',
  'IT-Support Pauschale',
  'Security-Check',
];
const HOURLY_RATES = [88, 92, 96, 104, 110];
const SMALL_COSTS = [
  { label: 'Büromaterial', min: 18, max: 95 },
  { label: 'Bahnticket Kundentermin', min: 39, max: 129 },
  { label: 'Fachbuch', min: 29, max: 69 },
  { label: 'Porto & Versand', min: 8, max: 32 },
  { label: 'Bewirtung Kundentermin', min: 45, max: 140 },
  { label: 'Parkgebühren', min: 6, max: 24 },
];

const RETAINER_CUSTOMER = 'Kanzlei Pichler & Partner';
const FREELANCER = 'Lukas Brenner (Freelancer)';
const TAX_OFFICE = 'Finanzamt Österreich';
const GF_NET_SALARY = 2850;
const PAYROLL_TAX = 742.6; // L, DB, DZ for a regular month
const PAYROLL_TAX_BONUS = 388.2; // extra in the month after a Sonderzahlung

// Mulberry32: a tiny, fast, seedable PRNG.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round2(n) {
  const c = Math.round(Math.abs(n) * 100 + 1e-6);
  return c === 0 ? 0 : (Math.sign(n) * c) / 100;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function shiftMonth(ym, n) {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7)) - 1 + n;
  return `${y + Math.floor(m / 12)}-${pad2((((m % 12) + 12) % 12) + 1)}`;
}

function daysInMonth(ym) {
  return daysBetween(`${ym}-01`, `${shiftMonth(ym, 1)}-01`);
}

// 0 = Sunday … 6 = Saturday (1970-01-01 was a Thursday).
function weekday(iso) {
  return (((daysBetween('1970-01-01', iso) + 4) % 7) + 7) % 7;
}

// Move a weekend date to the next Monday, or to the previous Friday at month end.
function businessDay(ym, day) {
  const iso = `${ym}-${pad2(day)}`;
  const wd = weekday(iso);
  if (wd !== 0 && wd !== 6) return iso;
  const next = addDays(iso, wd === 6 ? 2 : 1);
  if (monthKey(next) === ym) return next;
  return addDays(iso, wd === 6 ? -1 : -2);
}

function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    between: (min, max) => min + next() * (max - min),
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
  };
}

// Gross invoice amount close to `target`: either billed hours (quarter hours at
// an hourly rate) or a fixed price in 50-euro steps, plus 20 % USt.
function invoiceAmount(rng, target) {
  const clampSteps = (amount, step) => {
    let a = amount;
    while (a < 1500) a = round2(a + step);
    while (a > 6500) a = round2(a - step);
    return a;
  };
  if (rng.next() < 0.55) {
    const rate = rng.pick(HOURLY_RATES);
    const hours = Math.max(1, Math.round((target / (rate * 1.2)) * 4) / 4);
    return clampSteps(round2(hours * rate * 1.2), round2(rate * 1.2 * 0.25));
  }
  const net = Math.max(50, Math.round(target / 1.2 / 50) * 50);
  return clampSteps(round2(net * 1.2), 60);
}

function generateMonth(ym, rng, push, state) {
  const year = Number(ym.slice(0, 4));
  const mo = Number(ym.slice(5, 7));
  const dim = daysInMonth(ym);
  const monthName = MONTH_NAMES[mo - 1];
  const prevName = MONTH_NAMES[(mo + 10) % 12];
  const quarterMonth = mo % 3 === 2; // Feb, May, Aug, Nov
  const lastDay = `${ym}-${pad2(dim)}`;

  // --- income ---
  const target = (REVENUE_TARGET[ym] ?? SEASON[mo - 1]) * rng.between(0.92, 1.08);
  const minCount = Math.max(2, Math.ceil(target / 6500));
  const maxCount = Math.max(minCount, Math.min(4, Math.floor(target / 1500)));
  const count = rng.int(minCount, maxCount);
  const weights = Array.from({ length: count }, () => 0.55 + rng.next());
  const weightSum = weights.reduce((s, w) => s + w, 0);
  for (const w of weights) {
    state.invoiceNo += 1;
    const amount = invoiceAmount(rng, (target * w) / weightSum);
    const customer = rng.pick(CUSTOMERS);
    const project = rng.pick(PROJECTS);
    push({
      date: businessDay(ym, rng.int(3, dim - 2)),
      amount,
      category: 'kunden',
      label: `${project} (RE-${year}-${String(state.invoiceNo).padStart(3, '0')})`,
      counterparty: customer,
      recurring: null,
    });
  }
  push({ date: `${ym}-05`, amount: 1200, category: 'abos', label: `Wartungsvertrag ${monthName}`, counterparty: RETAINER_CUSTOMER, recurring: 'monthly' });
  if (ym === '2026-06') {
    push({ date: '2026-06-18', amount: 4000, category: 'foerderung', label: 'Digitalisierungsförderung (Zuschuss)', counterparty: 'Landesförderstelle', recurring: null });
  }
  if (mo % 3 === 0) {
    push({ date: lastDay, amount: round2(rng.between(3, 14)), category: 'foerderung', label: `Habenzinsen Q${mo / 3}/${year}`, counterparty: 'Hausbank', recurring: 'quarterly' });
  }

  // --- personnel ---
  if (ym >= '2026-03') {
    push({ date: `${ym}-26`, amount: -1800, category: 'personal', label: `Freelancer Entwicklung ${monthName}`, counterparty: FREELANCER, recurring: 'monthly' });
  }
  push({ date: `${ym}-28`, amount: -GF_NET_SALARY, category: 'personal', label: `Geschäftsführerbezug ${monthName}`, counterparty: 'Geschäftsführung', recurring: 'monthly' });
  if (mo === 6 || mo === 11) {
    const bonus = mo === 6 ? 'Urlaubszuschuss' : 'Weihnachtsremuneration';
    push({ date: `${ym}-28`, amount: -GF_NET_SALARY, category: 'personal', label: `${bonus} ${year}`, counterparty: 'Geschäftsführung', recurring: null });
  }

  // --- taxes and social insurance ---
  const payroll = mo === 7 || mo === 12 ? PAYROLL_TAX + PAYROLL_TAX_BONUS : PAYROLL_TAX;
  push({ date: `${ym}-15`, amount: -round2(payroll), category: 'steuer', label: `Lohnabgaben ${prevName} (L, DB, DZ)`, counterparty: TAX_OFFICE, recurring: 'monthly' });
  if (quarterMonth) {
    const q = (mo + 1) / 3; // Feb → 1, May → 2, Aug → 3, Nov → 4
    const uvaQ = q === 1 ? `Q4/${year - 1}` : `Q${q - 1}/${year}`;
    push({ date: `${ym}-15`, amount: -round2(rng.between(800, 1200)), category: 'steuer', label: `Umsatzsteuer-Vorauszahlung ${uvaQ}`, counterparty: TAX_OFFICE, recurring: 'quarterly' });
    push({ date: `${ym}-15`, amount: -500, category: 'steuer', label: `Körperschaftsteuer-Vorauszahlung Q${q}/${year}`, counterparty: TAX_OFFICE, recurring: 'quarterly' });
    push({ date: lastDay, amount: -1050, category: 'sv', label: `SVS-Beiträge Q${q}/${year}`, counterparty: 'SVS', recurring: 'quarterly' });
  }
  if (mo === 1) {
    push({ date: `${ym}-20`, amount: -618.4, category: 'sv', label: `Betriebshaftpflicht & Cyber-Versicherung ${year}`, counterparty: 'Versicherungsbüro Moser', recurring: null });
  }

  // --- software, AI and hosting (380–520 € and 180–260 € a month) ---
  push({ date: `${ym}-01`, amount: -172.8, category: 'ki', label: 'KI-Assistent Team-Lizenzen (3 Plätze)', recurring: 'monthly' });
  push({ date: `${ym}-02`, amount: -79.2, category: 'ki', label: 'Office- & Mail-Suite', recurring: 'monthly' });
  push({ date: `${ym}-08`, amount: -50.4, category: 'ki', label: 'Code-Hosting & CI', recurring: 'monthly' });
  push({ date: businessDay(ym, 4), amount: -round2(rng.between(77.6, 217.6)), category: 'ki', label: `KI-API Nutzung ${prevName}`, recurring: 'monthly' });
  push({ date: `${ym}-03`, amount: -round2(rng.between(180, 260)), category: 'infra', label: 'Cloud-Server & Backups', recurring: 'monthly' });

  // --- small office costs ---
  push({ date: `${ym}-10`, amount: -54.9, category: 'buero', label: 'Telefon & Internet', recurring: 'monthly' });
  push({ date: lastDay, amount: -round2(rng.between(18.5, 34)), category: 'buero', label: 'Kontoführung & Bankspesen', counterparty: 'Hausbank', recurring: 'monthly' });
  const extras = rng.int(0, 2);
  for (let i = 0; i < extras; i++) {
    const item = rng.pick(SMALL_COSTS);
    push({ date: businessDay(ym, rng.int(2, dim - 1)), amount: -round2(rng.between(item.min, item.max)), category: 'buero', label: item.label, recurring: null });
  }
}

export function createDemoData({ seed = 42, today = '2026-12-02', todayBalance = 18000 } = {}) {
  const start = today < HISTORY_START ? `${shiftMonth(monthKey(today), -11)}-01` : HISTORY_START;
  const end = today < PLAN_END ? PLAN_END : addDays(`${shiftMonth(monthKey(today), 7)}-01`, -1);
  const rng = makeRng(seed);
  const raw = [];
  const state = { invoiceNo: 0 };
  let invoiceYear = null;
  const push = (tx) => raw.push(tx);
  for (let ym = monthKey(start); ym <= monthKey(end); ym = shiftMonth(ym, 1)) {
    const year = ym.slice(0, 4);
    if (year !== invoiceYear) {
      invoiceYear = year;
      state.invoiceNo = Math.floor(rng.next() * 6); // invoice numbers continue from the prior year's last one
    }
    generateMonth(ym, rng, push, state);
  }

  const transactions = raw
    .filter((tx) => tx.date >= start && tx.date <= end)
    .map((tx, i) => ({ tx, i }))
    .sort((a, b) => (a.tx.date < b.tx.date ? -1 : a.tx.date > b.tx.date ? 1 : a.i - b.i))
    .map(({ tx }, i) => {
      const out = {
        id: `demo-${String(i + 1).padStart(4, '0')}`,
        date: tx.date,
        amount: round2(tx.amount),
        category: tx.category,
        label: tx.label,
      };
      if (tx.counterparty) out.counterparty = tx.counterparty;
      out.status = tx.date <= today ? 'booked' : 'planned';
      out.recurring = tx.recurring ?? null;
      return out;
    });

  // Opening balance is calculated backwards so that today's balance is exact.
  let bookedCents = 0;
  for (const tx of transactions) if (tx.status === 'booked') bookedCents += Math.round(tx.amount * 100);
  const openingCents = Math.round(todayBalance * 100) - bookedCents;

  return {
    meta: {
      source: 'demo',
      currency: 'EUR',
      today,
      openingBalance: openingCents / 100,
      openingDate: start,
      label: 'Offline-Demo',
    },
    transactions,
  };
}
