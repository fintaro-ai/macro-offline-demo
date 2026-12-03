import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATEGORIES,
  SCENARIOS,
  RESERVE_EUR,
  addDays,
  daysBetween,
  monthKey,
  formatEUR,
  formatDate,
  formatMonth,
  balanceAt,
  balanceSeries,
  forecastSeries,
  monthlyTotals,
  categoryBreakdown,
  kpis,
  kpiMonths,
  upcoming,
  alerts,
} from '../../src/data/model.js';
import { createDemoData } from '../../src/data/demo.js';
import { parseDataset } from '../../src/data/import.js';
import { readFileSync } from 'node:fs';

const NBSP = '\u00A0';

function tx(id, date, amount, category, status, extra = {}) {
  return { id, date, amount, category, label: `Buchung ${id}`, status, recurring: null, ...extra };
}

function dataset(meta, transactions) {
  return {
    meta: { source: 'local', currency: 'EUR', label: 'Test', ...meta },
    transactions: [...transactions].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
  };
}

// Small hand-made dataset with values that drift in binary floating point.
const tiny = dataset({ today: '2026-03-10', openingBalance: 1000, openingDate: '2026-01-01' }, [
  tx('a', '2025-12-31', 999, 'kunden', 'booked'), // before openingDate: ignored by balances
  tx('b', '2026-01-01', 100.1, 'kunden', 'booked'),
  tx('c', '2026-01-31', -50.2, 'buero', 'booked'),
  tx('d', '2026-02-01', 200, 'abos', 'booked'),
  tx('e', '2026-02-28', -0.1, 'buero', 'booked'),
  tx('f', '2026-03-10', -0.2, 'ki', 'booked'),
  tx('g', '2026-03-11', 500, 'kunden', 'planned'),
  tx('h', '2026-04-09', -1500, 'personal', 'planned'),
  tx('i', '2026-04-10', -2000, 'steuer', 'planned'),
]);

describe('constants', () => {
  test('CATEGORIES has the fixed order, labels and kinds', () => {
    assert.deepEqual(
      CATEGORIES.map((c) => [c.id, c.label, c.kind]),
      [
        ['kunden', 'Kundenprojekte', 'income'],
        ['abos', 'Wartung & Retainer', 'income'],
        ['foerderung', 'Förderungen & Sonstiges', 'income'],
        ['personal', 'Freelancer & Personal', 'expense'],
        ['steuer', 'Steuern & Abgaben', 'expense'],
        ['sv', 'SVS & Versicherungen', 'expense'],
        ['ki', 'KI & Software-Abos', 'expense'],
        ['infra', 'Hosting & Server', 'expense'],
        ['buero', 'Büro & Sonstiges', 'expense'],
      ],
    );
    assert.ok(Object.isFrozen(CATEGORIES));
    assert.ok(Object.isFrozen(CATEGORIES[0]));
  });

  test('SCENARIOS carry the contract factors', () => {
    assert.deepEqual(Object.keys(SCENARIOS), ['base', 'conservative', 'optimistic']);
    assert.deepEqual({ ...SCENARIOS.base }, { id: 'base', label: 'Basis', incomeFactor: 1, expenseFactor: 1 });
    assert.deepEqual({ ...SCENARIOS.conservative }, { id: 'conservative', label: 'Vorsichtig', incomeFactor: 0.6, expenseFactor: 1.1 });
    assert.deepEqual({ ...SCENARIOS.optimistic }, { id: 'optimistic', label: 'Optimistisch', incomeFactor: 1.25, expenseFactor: 1 });
    assert.ok(Object.isFrozen(SCENARIOS));
  });

  test('RESERVE_EUR is 5000', () => {
    assert.equal(RESERVE_EUR, 5000);
  });
});

describe('date helpers (UTC based)', () => {
  test('addDays crosses month, year, leap day and DST changes', () => {
    assert.equal(addDays('2026-12-02', 1), '2026-12-03');
    assert.equal(addDays('2026-12-31', 1), '2027-01-01');
    assert.equal(addDays('2027-01-01', -1), '2026-12-31');
    assert.equal(addDays('2024-02-28', 1), '2024-02-29');
    assert.equal(addDays('2026-02-28', 1), '2026-03-01');
    assert.equal(addDays('2026-03-28', 2), '2026-03-30'); // EU DST starts 2026-03-29
    assert.equal(addDays('2026-10-24', 2), '2026-10-26'); // EU DST ends 2026-10-25
    assert.equal(addDays('2026-03-07', 2), '2026-03-09'); // US DST starts 2026-03-08
    assert.equal(addDays('2026-12-02', 0), '2026-12-02');
    assert.equal(addDays('2026-12-02', -89), '2026-09-04');
    assert.equal(addDays('2026-12-02', 180), '2027-05-31');
  });

  test('daysBetween returns integer b \u2212 a', () => {
    assert.equal(daysBetween('2026-01-01', '2027-01-01'), 365);
    assert.equal(daysBetween('2024-01-01', '2025-01-01'), 366);
    assert.equal(daysBetween('2026-03-01', '2026-04-01'), 31);
    assert.equal(daysBetween('2026-10-01', '2026-11-01'), 31);
    assert.equal(daysBetween('2026-12-02', '2026-12-02'), 0);
    assert.equal(daysBetween('2026-12-02', '2026-11-30'), -2);
    assert.ok(Number.isInteger(daysBetween('2026-03-28', '2026-03-30')));
  });

  test('monthKey', () => {
    assert.equal(monthKey('2026-12-02'), '2026-12');
    assert.equal(monthKey('2027-01-31'), '2027-01');
  });
});

describe('formatting (de-AT)', () => {
  test('formatEUR puts the euro sign behind the number with U+00A0', () => {
    assert.equal(formatEUR(18000), `18.000,00${NBSP}€`);
    assert.equal(formatEUR(1234.56), `1.234,56${NBSP}€`);
    assert.equal(formatEUR(-1234.5), `-1.234,50${NBSP}€`);
    assert.equal(formatEUR(1234567.891), `1.234.567,89${NBSP}€`);
    assert.equal(formatEUR(0), `0,00${NBSP}€`);
    assert.equal(formatEUR(-0), `0,00${NBSP}€`);
    assert.equal(formatEUR(-0.001), `0,00${NBSP}€`);
    assert.equal(formatEUR(0.1 + 0.2), `0,30${NBSP}€`);
    assert.equal(formatEUR(1.005), `1,01${NBSP}€`);
    assert.equal(formatEUR(999.995), `1.000,00${NBSP}€`);
  });

  test('formatDate gives TT.MM.JJJJ', () => {
    assert.equal(formatDate('2026-12-02'), '02.12.2026');
    assert.equal(formatDate('2027-01-31'), '31.01.2027');
  });

  test('formatMonth gives a short Austrian month and a 2-digit year', () => {
    assert.equal(formatMonth('2026-12'), 'Dez 26');
    assert.equal(formatMonth('2027-01'), 'Jän 27');
    assert.equal(formatMonth('2026-03'), 'Mär 26');
    assert.equal(formatMonth('2026-05-17'), 'Mai 26');
    const all = Array.from({ length: 12 }, (_, i) => formatMonth(`2026-${String(i + 1).padStart(2, '0')}`));
    assert.deepEqual(all, ['Jän 26', 'Feb 26', 'Mär 26', 'Apr 26', 'Mai 26', 'Jun 26', 'Jul 26', 'Aug 26', 'Sep 26', 'Okt 26', 'Nov 26', 'Dez 26']);
  });
});

describe('balances', () => {
  test('balanceAt sums booked only, from openingDate, without float drift', () => {
    assert.equal(balanceAt(tiny, '2026-03-10'), 1249.6);
    assert.equal(balanceAt(tiny, '2026-01-01'), 1100.1);
    assert.equal(balanceAt(tiny, '2026-01-31'), 1049.9);
    assert.equal(balanceAt(tiny, '2025-12-31'), 1000); // before openingDate
    assert.equal(balanceAt(tiny, '2027-01-01'), 1249.6); // planned never counts
  });

  test('balanceSeries is daily from openingDate to today and ends at balanceAt(today)', () => {
    const s = balanceSeries(tiny);
    assert.equal(s[0].date, '2026-01-01');
    assert.equal(s[0].balance, 1100.1);
    assert.equal(s.at(-1).date, '2026-03-10');
    assert.equal(s.at(-1).balance, balanceAt(tiny, '2026-03-10'));
    assert.equal(s.length, daysBetween('2026-01-01', '2026-03-10') + 1);
    for (let i = 1; i < s.length; i++) assert.equal(s[i].date, addDays(s[i - 1].date, 1));
    for (const p of s) assert.equal(p.balance, balanceAt(tiny, p.date));
  });

  test('balanceSeries without openingDate starts at the first booking', () => {
    const ds = dataset({ today: '2026-03-05', openingBalance: 0 }, [tx('x', '2026-03-01', 10, 'kunden', 'booked')]);
    const s = balanceSeries(ds);
    assert.equal(s[0].date, '2026-03-01');
    assert.equal(s.at(-1).balance, 10);
    assert.equal(s.length, 5);
  });

  test('forecastSeries starts at balanceAt(today), runs daily to the last planned date', () => {
    for (const id of Object.keys(SCENARIOS)) {
      const f = forecastSeries(tiny, id);
      assert.deepEqual(f[0], { date: '2026-03-10', balance: 1249.6 });
      assert.equal(f.at(-1).date, '2026-04-10');
      assert.equal(f.length, daysBetween('2026-03-10', '2026-04-10') + 1);
      for (let i = 1; i < f.length; i++) assert.equal(f[i].date, addDays(f[i - 1].date, 1));
    }
  });

  test('forecastSeries applies the scenario factors to planned amounts only', () => {
    const end = (id) => forecastSeries(tiny, id).at(-1).balance;
    assert.equal(end('base'), 1249.6 + 500 - 1500 - 2000);
    assert.equal(end('conservative'), Math.round((1249.6 + 500 * 0.6 - 1500 * 1.1 - 2000 * 1.1) * 100) / 100);
    assert.equal(end('optimistic'), 1249.6 + 625 - 3500);
    assert.deepEqual(forecastSeries(tiny), forecastSeries(tiny, 'base'));
    assert.deepEqual(forecastSeries(tiny, 'nope'), forecastSeries(tiny, 'base'));
    // the day after today only contains the scaled planned income
    assert.equal(forecastSeries(tiny, 'conservative')[1].balance, 1549.6);
  });

  test('forecastSeries without planned transactions is the single today point', () => {
    const ds = dataset({ today: '2026-03-05', openingBalance: 50, openingDate: '2026-03-01' }, [tx('x', '2026-03-02', 10, 'kunden', 'booked')]);
    assert.deepEqual(forecastSeries(ds, 'conservative'), [{ date: '2026-03-05', balance: 60 }]);
  });
});

describe('monthlyTotals', () => {
  const ds = dataset({ today: '2027-01-15', openingBalance: 0, openingDate: '2026-10-01' }, [
    tx('1', '2026-10-31', 100, 'kunden', 'booked'),
    tx('2', '2026-11-01', 200, 'kunden', 'booked'),
    tx('3', '2026-11-30', -50.25, 'buero', 'booked'),
    tx('4', '2026-12-01', -75.5, 'ki', 'booked'),
    tx('5', '2026-12-31', 0.1, 'foerderung', 'booked'),
    tx('6', '2026-12-31', 0.2, 'foerderung', 'booked'),
    tx('7', '2027-01-01', -10, 'buero', 'booked'),
    tx('8', '2027-01-15', 40, 'kunden', 'booked'),
    tx('9', '2027-01-16', 999, 'kunden', 'planned'),
  ]);

  test('respects month and year boundaries and ignores planned', () => {
    const m = monthlyTotals(ds, { months: 3 });
    assert.deepEqual(m, [
      { month: '2026-11', label: 'Nov 26', income: 200, expense: 50.25, net: 149.75 },
      { month: '2026-12', label: 'Dez 26', income: 0.3, expense: 75.5, net: -75.2 },
      { month: '2027-01', label: 'Jän 27', income: 40, expense: 10, net: 30 },
    ]);
  });

  test('defaults to 12 months ending with today’s month, zero-filled', () => {
    const m = monthlyTotals(ds);
    assert.equal(m.length, 12);
    assert.equal(m[0].month, '2026-02');
    assert.equal(m.at(-1).month, '2027-01');
    assert.deepEqual(m[0], { month: '2026-02', label: 'Feb 26', income: 0, expense: 0, net: 0 });
    assert.equal(m.find((x) => x.month === '2026-10').income, 100);
    assert.deepEqual(monthlyTotals(ds, { months: 0 }), []);
  });
});

describe('categoryBreakdown', () => {
  const ds = dataset({ today: '2026-12-02', openingBalance: 0, openingDate: '2026-01-01' }, [
    tx('old', '2026-09-03', -999, 'personal', 'booked'), // today−90: outside the default window
    tx('p1', '2026-09-04', -100, 'personal', 'booked'), // today−89: inside
    tx('s1', '2026-10-15', -300, 'steuer', 'booked'),
    tx('k1', '2026-11-01', -50.5, 'ki', 'booked'),
    tx('k2', '2026-11-02', 50.5, 'ki', 'booked'), // refund: ki nets to zero and is omitted
    tx('b1', '2026-12-02', -100, 'buero', 'booked'),
    tx('in', '2026-11-20', 2500, 'kunden', 'booked'),
    tx('ab', '2026-11-05', 1200, 'abos', 'booked'),
    tx('fut', '2026-12-10', -5000, 'steuer', 'planned'),
  ]);

  test('defaults to expenses of the last 90 days, sorted desc, ties in category order, zeros omitted', () => {
    assert.deepEqual(categoryBreakdown(ds), [
      { id: 'steuer', label: 'Steuern & Abgaben', total: 300 },
      { id: 'personal', label: 'Freelancer & Personal', total: 100 },
      { id: 'buero', label: 'Büro & Sonstiges', total: 100 },
    ]);
  });

  test('supports kind income and a custom range', () => {
    assert.deepEqual(categoryBreakdown(ds, { kind: 'income' }), [
      { id: 'kunden', label: 'Kundenprojekte', total: 2500 },
      { id: 'abos', label: 'Wartung & Retainer', total: 1200 },
    ]);
    assert.deepEqual(categoryBreakdown(ds, { from: '2026-09-01', to: '2026-09-30' }), [
      { id: 'personal', label: 'Freelancer & Personal', total: 1099 },
    ]);
    assert.deepEqual(categoryBreakdown(ds, { from: '2027-01-01', to: '2027-01-31' }), []);
  });
});

describe('kpis', () => {
  // Feb: +3000/−4000, Mar: +2000/−3500, Apr: +4000/−2500 are the 3 full months before May.
  const ds = dataset({ today: '2026-05-15', openingBalance: 10000, openingDate: '2026-01-01' }, [
    tx('j', '2026-01-20', 500, 'kunden', 'booked'),
    tx('f1', '2026-02-01', 3000, 'kunden', 'booked'),
    tx('f2', '2026-02-28', -4000, 'personal', 'booked'),
    tx('m1', '2026-03-10', 2000, 'kunden', 'booked'),
    tx('m2', '2026-03-31', -3500, 'personal', 'booked'),
    tx('a1', '2026-04-15', 4000, 'kunden', 'booked'),
    tx('a2', '2026-04-16', -2500, 'personal', 'booked'),
    tx('y1', '2026-05-15', -100, 'buero', 'booked'),
    tx('p1', '2026-05-16', 700, 'abos', 'planned'),
    tx('p2', '2026-06-14', -1200, 'steuer', 'planned'), // today+30: inside
    tx('p3', '2026-06-15', -900, 'steuer', 'planned'), // today+31: outside
  ]);

  test('computes balance, net30, burn3m, avgNet3m, runwayMonths and the 30-day outlook', () => {
    const k = kpis(ds);
    assert.equal(k.balance, 9400);
    // net30 = today−29 (2026-04-16) … today: −2500 − 100
    assert.equal(k.net30, -2600);
    assert.equal(k.burn3m, Math.round(((4000 + 3500 + 2500) / 3) * 100) / 100); // 3333.33
    assert.equal(k.avgNet3m, Math.round(((-1000 - 1500 + 1500) / 3) * 100) / 100); // −333.33
    assert.equal(k.runwayMonths, Math.round((9400 / 333.33) * 10) / 10); // 28.2
    assert.equal(k.runwayMonths, 28.2);
    assert.equal(k.upcomingIn30, 700);
    assert.equal(k.upcomingOut30, 1200);
    assert.deepEqual(Object.keys(k), ['balance', 'net30', 'burn3m', 'avgNet3m', 'runwayMonths', 'upcomingIn30', 'upcomingOut30']);
  });

  test('burn3m and avgNet3m match monthlyTotals of the 3 full months', () => {
    const k = kpis(ds);
    const full = monthlyTotals(ds, { months: 4 }).slice(0, 3);
    assert.deepEqual(full.map((m) => m.month), ['2026-02', '2026-03', '2026-04']);
    assert.equal(k.burn3m, Math.round((full.reduce((s, m) => s + m.expense, 0) / 3) * 100) / 100);
    assert.equal(k.avgNet3m, Math.round((full.reduce((s, m) => s + m.net, 0) / 3) * 100) / 100);
  });

  test('runwayMonths is null when avgNet3m >= 0', () => {
    const positive = dataset(ds.meta, [...ds.transactions, tx('bonus', '2026-04-20', 2000, 'kunden', 'booked')]);
    const k = kpis(positive);
    assert.ok(k.avgNet3m >= 0);
    assert.equal(k.runwayMonths, null);
  });

  test('demo KPIs are consistent with the other model functions', () => {
    const demo = createDemoData();
    const k = kpis(demo);
    assert.equal(k.balance, 18000);
    assert.ok(k.avgNet3m < 0, 'demo has a negative 3-month trend');
    assert.equal(k.runwayMonths, Math.round((18000 / -k.avgNet3m) * 10) / 10);
    const in30 = upcoming(demo, { days: 30 }).filter((t) => t.amount > 0).reduce((s, t) => s + Math.round(t.amount * 100), 0) / 100;
    const out30 = -upcoming(demo, { days: 30 }).filter((t) => t.amount < 0).reduce((s, t) => s + Math.round(t.amount * 100), 0) / 100;
    assert.equal(k.upcomingIn30, in30);
    assert.equal(k.upcomingOut30, out30);
    assert.equal(k.net30, Math.round((balanceAt(demo, '2026-12-02') - balanceAt(demo, '2026-11-02')) * 100) / 100);
  });
});

describe('upcoming', () => {
  test('returns planned transactions with today < date <= today+days, ascending', () => {
    assert.deepEqual(upcoming(tiny).map((t) => t.id), ['g', 'h', 'i']); // default 45 days
    assert.deepEqual(upcoming(tiny, { days: 30 }).map((t) => t.id), ['g', 'h']);
    assert.deepEqual(upcoming(tiny, { days: 1 }).map((t) => t.id), ['g']);
    assert.deepEqual(upcoming(tiny, { days: 0 }), []);
  });

  test('demo upcoming is sorted and inside the window', () => {
    const demo = createDemoData();
    const list = upcoming(demo);
    assert.ok(list.length > 5);
    for (let i = 0; i < list.length; i++) {
      assert.equal(list[i].status, 'planned');
      assert.ok(list[i].date > '2026-12-02' && list[i].date <= addDays('2026-12-02', 45));
      if (i) assert.ok(list[i - 1].date <= list[i].date);
    }
  });
});

describe('alerts', () => {
  const RANK = { critical: 0, warning: 1, info: 2 };
  function assertSorted(list) {
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1];
      const b = list[i];
      assert.ok(RANK[a.level] <= RANK[b.level], `${a.id} before ${b.id}`);
      if (RANK[a.level] === RANK[b.level] && a.date && b.date) assert.ok(a.date <= b.date, `${a.id} (${a.date}) before ${b.id} (${b.date})`);
    }
  }

  test('base breach is critical, other breaches and large outflows are warnings, sorted by level then date', () => {
    const ds = dataset({ today: '2026-06-01', openingBalance: 6000, openingDate: '2026-06-01' }, [
      tx('late', '2026-06-10', -1200, 'steuer', 'planned'),
      tx('early', '2026-06-05', -1500, 'personal', 'planned', { counterparty: 'Freelancer X' }),
      tx('small', '2026-06-06', -999.99, 'buero', 'planned'),
      tx('edge', '2026-07-01', -1000, 'sv', 'planned'), // today+30 and exactly 1000: included
      tx('far', '2026-07-02', -3000, 'personal', 'planned'), // today+31: no outflow alert
    ]);
    const list = alerts(ds);
    assertSorted(list);
    assert.deepEqual(list.map((a) => [a.id, a.level, a.date]), [
      ['reserve-base', 'critical', '2026-06-05'],
      ['outflow-early', 'warning', '2026-06-05'],
      ['reserve-conservative', 'warning', '2026-06-05'],
      ['reserve-optimistic', 'warning', '2026-06-05'],
      ['outflow-late', 'warning', '2026-06-10'],
      ['outflow-edge', 'warning', '2026-07-01'],
    ]);
    assert.ok(!list.some((a) => a.level === 'info'), 'no "reserve holds" info when base breaches');
    const early = list.find((a) => a.id === 'outflow-early');
    assert.match(early.detail, /1\.500,00\u00A0€ am 05\.06\.2026 an Freelancer X/);
    const base = list[0];
    assert.match(base.title, /Basis/);
    assert.match(base.detail, /05\.06\.2026/);
    assert.match(base.detail, /4\.500,00\u00A0€/);
    for (const a of list) {
      assert.match(a.title, /\S/);
      assert.match(a.detail, /\S/);
    }
  });

  test('a balance already below the reserve breaches on today', () => {
    const ds = dataset({ today: '2026-06-01', openingBalance: 4000, openingDate: '2026-06-01' }, [tx('p', '2026-06-03', 50, 'kunden', 'planned')]);
    const base = alerts(ds).find((a) => a.id === 'reserve-base');
    assert.equal(base.level, 'critical');
    assert.equal(base.date, '2026-06-01');
  });

  test('info when base holds the reserve, placed after critical and warning', () => {
    const list = alerts(createDemoData());
    assertSorted(list);
    const info = list.filter((a) => a.level === 'info');
    assert.equal(info.length, 1);
    assert.equal(info[0].id, 'reserve-base-ok');
    assert.equal(list.at(-1).id, 'reserve-base-ok');
    assert.ok(!list.some((a) => a.id === 'reserve-base'));
    assert.ok(list.some((a) => a.id === 'reserve-conservative' && a.level === 'warning'));
    assert.ok(!list.some((a) => a.id === 'reserve-optimistic'));
  });

  test('demo: one warning per planned outflow >= 1000 € in the next 30 days', () => {
    const demo = createDemoData();
    const expected = upcoming(demo, { days: 30 }).filter((t) => t.amount <= -1000).map((t) => `outflow-${t.id}`);
    const got = alerts(demo).filter((a) => a.id.startsWith('outflow-'));
    assert.deepEqual(got.map((a) => a.id), expected);
    assert.ok(got.length >= 2);
    assert.ok(got.every((a) => a.level === 'warning'));
  });

  test('breach dates match the forecast series', () => {
    const demo = createDemoData();
    const list = alerts(demo);
    for (const id of Object.keys(SCENARIOS)) {
      const breach = forecastSeries(demo, id).find((p) => p.balance < RESERVE_EUR);
      const alert = list.find((a) => a.id === `reserve-${id}`);
      assert.equal(alert ? alert.date : null, breach ? breach.date : null, id);
    }
  });
});

describe('kpis with a short history (months before openingDate hold no data)', () => {
  // Opening 10.000 € on 01.11.2026; November: +1.000 / −4.000; 02.12.: −10.
  const short = dataset({ today: '2026-12-02', openingBalance: 10000, openingDate: '2026-11-01' }, [
    tx('n1', '2026-11-05', 1000, 'kunden', 'booked'),
    tx('n2', '2026-11-10', -4000, 'personal', 'booked'),
    tx('d1', '2026-12-02', -10, 'buero', 'booked'),
  ]);

  test('averages only over full months on or after the opening month', () => {
    assert.deepEqual(kpiMonths(short).map((m) => m.month), ['2026-11']);
    const k = kpis(short);
    assert.equal(k.balance, 6990);
    assert.equal(k.burn3m, 4000, 'September and October are not zero-spend months');
    assert.equal(k.avgNet3m, -3000);
    assert.equal(k.runwayMonths, 2.3); // 6990 / 3000, not 7,0
  });

  test('two months of history divide by two', () => {
    const two = dataset({ ...short.meta, openingDate: '2026-10-01' }, [
      ...short.transactions,
      tx('o1', '2026-10-15', -2000, 'personal', 'booked'),
    ]);
    assert.deepEqual(kpiMonths(two).map((m) => m.month), ['2026-10', '2026-11']);
    const k = kpis(two);
    assert.equal(k.burn3m, 3000);
    assert.equal(k.avgNet3m, -2500);
  });

  test('no full month yet: burn and net are 0 and the runway is unknown (null)', () => {
    const fresh = dataset({ today: '2026-12-02', openingBalance: 8000, openingDate: '2026-12-01' }, [
      tx('x', '2026-12-01', -500, 'buero', 'booked'),
    ]);
    assert.deepEqual(kpiMonths(fresh), []);
    const k = kpis(fresh);
    assert.equal(k.burn3m, 0);
    assert.equal(k.avgNet3m, 0);
    assert.equal(k.runwayMonths, null);
  });

  test('the JSON fixture (opening 2026-10-01) uses October and November only', () => {
    const r = parseDataset(readFileSync(new URL('../fixtures/sample.json', import.meta.url), 'utf8'), 'sample.json');
    const ds = r.dataset;
    const months = kpiMonths(ds);
    assert.deepEqual(months.map((m) => m.month), ['2026-10', '2026-11']);
    const k = kpis(ds);
    assert.equal(k.burn3m, Math.round(((months[0].expense + months[1].expense) / 2) * 100) / 100);
  });

  test('the demo (data from January) still uses all three months', () => {
    assert.deepEqual(kpiMonths(createDemoData()).map((m) => m.month), ['2026-09', '2026-10', '2026-11']);
  });
});

describe('alerts wording when the balance is already below the reserve', () => {
  test('says "schon heute" instead of "fällt am <today>"', () => {
    const ds = dataset({ today: '2026-06-01', openingBalance: 4000, openingDate: '2026-06-01' }, [
      tx('in', '2026-06-03', 2000, 'kunden', 'planned'),
      tx('out', '2026-06-20', -2500, 'personal', 'planned'),
    ]);
    const base = alerts(ds).find((a) => a.id === 'reserve-base');
    assert.equal(base.date, '2026-06-01');
    assert.match(base.detail, /schon heute \(01\.06\.2026\)/);
    assert.doesNotMatch(base.detail, /fällt der Kontostand am 01\.06\.2026/);
    assert.match(base.detail, /ab 03\.06\.2026 wieder darüber, ab 20\.06\.2026 erneut darunter/);
  });
});
