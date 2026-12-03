import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32, createDemoData } from '../../src/data/demo.js';
import {
  CATEGORIES,
  RESERVE_EUR,
  addDays,
  monthKey,
  balanceAt,
  balanceSeries,
  forecastSeries,
} from '../../src/data/model.js';

const TODAY = '2026-12-02';
const CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));
const isCents = (n) => Number.isFinite(n) && Math.round(n * 100) / 100 === n;
const sumCents = (list) => list.reduce((s, t) => s + Math.round(t.amount * 100), 0) / 100;

function byMonth(transactions, filter) {
  const map = new Map();
  for (const t of transactions) {
    if (!filter(t)) continue;
    const k = monthKey(t.date);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(t);
  }
  return map;
}

function months(from, to) {
  const out = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  for (;;) {
    const k = `${y}-${String(m).padStart(2, '0')}`;
    out.push(k);
    if (k === to) return out;
    m += 1;
    if (m === 13) { m = 1; y += 1; }
  }
}

describe('mulberry32', () => {
  test('is deterministic per seed and stays in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const seqA = Array.from({ length: 1000 }, () => a());
    const seqB = Array.from({ length: 1000 }, () => b());
    assert.deepEqual(seqA, seqB);
    for (const v of seqA) assert.ok(v >= 0 && v < 1);
    const mean = seqA.reduce((s, v) => s + v, 0) / seqA.length;
    assert.ok(Math.abs(mean - 0.5) < 0.05, `mean ${mean}`);
  });

  test('different seeds give different sequences', () => {
    const a = mulberry32(1);
    const b = mulberry32(2);
    assert.notDeepEqual([a(), a(), a()], [b(), b(), b()]);
  });

  test('matches the reference mulberry32 output', () => {
    const r = mulberry32(42);
    // Reference values of the canonical mulberry32 implementation for seed 42.
    assert.equal(r(), 0.6011037519201636);
    assert.equal(r(), 0.44829055899754167);
  });
});

describe('createDemoData', () => {
  const ds = createDemoData();
  const txs = ds.transactions;

  test('is deterministic: two calls are deep-equal', () => {
    assert.deepEqual(createDemoData(), createDemoData());
    assert.deepEqual(createDemoData({ seed: 7 }), createDemoData({ seed: 7 }));
    assert.notDeepEqual(createDemoData({ seed: 7 }).transactions, txs);
  });

  test('has the contract meta', () => {
    assert.equal(ds.meta.source, 'demo');
    assert.equal(ds.meta.currency, 'EUR');
    assert.equal(ds.meta.today, TODAY);
    assert.equal(ds.meta.openingDate, '2026-01-01');
    assert.equal(ds.meta.label, 'Offline-Demo');
    assert.ok(isCents(ds.meta.openingBalance));
    assert.ok(ds.meta.openingBalance > 0);
  });

  test('today’s balance is exactly 18000 (also for other seeds and a custom target)', () => {
    assert.equal(balanceAt(ds, TODAY), 18000);
    for (let seed = 1; seed <= 25; seed++) assert.equal(balanceAt(createDemoData({ seed }), TODAY), 18000, `seed ${seed}`);
    const custom = createDemoData({ todayBalance: 12345.67 });
    assert.equal(balanceAt(custom, TODAY), 12345.67);
    assert.equal(balanceSeries(ds).at(-1).balance, 18000);
  });

  test('transactions are sorted ascending with unique ids and valid fields', () => {
    const ids = new Set();
    for (let i = 0; i < txs.length; i++) {
      const t = txs[i];
      if (i) assert.ok(txs[i - 1].date <= t.date, `${txs[i - 1].date} <= ${t.date}`);
      assert.match(t.date, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(!ids.has(t.id), `duplicate id ${t.id}`);
      ids.add(t.id);
      assert.ok(CATEGORY_IDS.has(t.category), t.category);
      assert.match(t.label, /\S/);
      assert.ok(['booked', 'planned'].includes(t.status));
      assert.ok([null, 'monthly', 'quarterly'].includes(t.recurring));
      assert.notEqual(t.amount, 0);
    }
  });

  test('amounts are rounded to cents', () => {
    for (const t of txs) assert.ok(isCents(t.amount), `${t.id}: ${t.amount}`);
  });

  test('booked <= today < planned; history from 2026-01-01, plan to 2027-05-31', () => {
    for (const t of txs) {
      if (t.status === 'booked') assert.ok(t.date <= TODAY, t.id);
      else assert.ok(t.date > TODAY, t.id);
    }
    assert.ok(txs[0].date >= '2026-01-01');
    assert.ok(txs[0].date <= '2026-01-05');
    const planned = txs.filter((t) => t.status === 'planned');
    assert.ok(planned[0].date >= addDays(TODAY, 1));
    assert.equal(planned.at(-1).date, '2027-05-31');
    assert.ok(txs.every((t) => t.date <= '2027-05-31'));
    assert.ok(txs.filter((t) => t.status === 'booked').length > 150);
  });

  test('base scenario stays above the reserve through 2027-05-31', () => {
    const base = forecastSeries(ds, 'base');
    assert.equal(base.at(-1).date, '2027-05-31');
    for (const p of base) assert.ok(p.balance >= RESERVE_EUR, `${p.date}: ${p.balance}`);
  });

  test('conservative scenario falls below the reserve before 2027-05-31', () => {
    const breach = forecastSeries(ds, 'conservative').find((p) => p.balance < RESERVE_EUR);
    assert.ok(breach, 'conservative breaches');
    assert.ok(breach.date < '2027-05-31', breach.date);
  });

  test('optimistic scenario never breaches the reserve', () => {
    assert.ok(forecastSeries(ds, 'optimistic').every((p) => p.balance >= RESERVE_EUR));
  });

  test('reserve behaviour holds for many seeds', () => {
    for (let seed = 0; seed < 60; seed++) {
      const d = createDemoData({ seed });
      assert.ok(forecastSeries(d, 'base').every((p) => p.balance >= RESERVE_EUR), `base, seed ${seed}`);
      const breach = forecastSeries(d, 'conservative').find((p) => p.balance < RESERVE_EUR);
      assert.ok(breach && breach.date < '2027-05-31', `conservative, seed ${seed}`);
      assert.ok(balanceSeries(d).every((p) => p.balance > 0), `history stays positive, seed ${seed}`);
    }
  });

  test('retainer: 1.200 € on the 5th of every month', () => {
    const retainers = txs.filter((t) => t.category === 'abos');
    assert.deepEqual(retainers.map((t) => monthKey(t.date)), months('2026-01', '2027-05'));
    for (const t of retainers) {
      assert.equal(t.amount, 1200);
      assert.equal(t.date.slice(8), '05');
      assert.equal(t.recurring, 'monthly');
    }
  });

  test('customer invoices: 2–4 a month, each 1.500–6.500 €', () => {
    const invoices = byMonth(txs, (t) => t.category === 'kunden');
    for (const k of months('2026-01', '2027-05')) {
      const list = invoices.get(k) || [];
      assert.ok(list.length >= 2 && list.length <= 4, `${k}: ${list.length} invoices`);
      for (const t of list) {
        assert.ok(t.amount >= 1500 && t.amount <= 6500, `${t.id}: ${t.amount}`);
        assert.ok(t.counterparty, 'invoices name a customer');
      }
    }
  });

  test('one 4.000 € subsidy in June 2026', () => {
    const subsidies = txs.filter((t) => t.category === 'foerderung' && t.amount >= 1000);
    assert.equal(subsidies.length, 1);
    assert.equal(subsidies[0].amount, 4000);
    assert.equal(monthKey(subsidies[0].date), '2026-06');
  });

  test('freelancer: 1.800 € a month from March 2026', () => {
    const fl = txs.filter((t) => t.category === 'personal' && /Freelancer/.test(t.label));
    assert.deepEqual(fl.map((t) => monthKey(t.date)), months('2026-03', '2027-05'));
    assert.ok(fl.every((t) => t.amount === -1800 && t.recurring === 'monthly'));
  });

  test('quarterly taxes and SVS in Feb/May/Aug/Nov', () => {
    const quarterMonths = ['2026-02', '2026-05', '2026-08', '2026-11', '2027-02', '2027-05'];
    const uva = txs.filter((t) => /Umsatzsteuer/.test(t.label));
    assert.deepEqual(uva.map((t) => monthKey(t.date)), quarterMonths);
    for (const t of uva) {
      assert.equal(t.category, 'steuer');
      assert.equal(t.date.slice(8), '15');
      assert.ok(t.amount <= -800 && t.amount >= -1200, `${t.date}: ${t.amount}`);
      assert.equal(t.recurring, 'quarterly');
    }
    const kst = txs.filter((t) => /Körperschaftsteuer/.test(t.label));
    assert.deepEqual(kst.map((t) => monthKey(t.date)), quarterMonths);
    assert.ok(kst.every((t) => t.amount === -500 && t.category === 'steuer'));
    const svs = txs.filter((t) => t.label.startsWith('SVS'));
    assert.deepEqual(svs.map((t) => monthKey(t.date)), quarterMonths);
    assert.ok(svs.every((t) => t.amount === -1050 && t.category === 'sv'));
  });

  test('AI/software 380–520 € and hosting 180–260 € per month; small office costs', () => {
    const ki = byMonth(txs, (t) => t.category === 'ki');
    const infra = byMonth(txs, (t) => t.category === 'infra');
    const buero = byMonth(txs, (t) => t.category === 'buero');
    for (const k of months('2026-01', '2027-05')) {
      const kiSum = -sumCents(ki.get(k) || []);
      const infraSum = -sumCents(infra.get(k) || []);
      assert.ok(kiSum >= 380 && kiSum <= 520, `${k} ki ${kiSum}`);
      assert.ok(infraSum >= 180 && infraSum <= 260, `${k} infra ${infraSum}`);
      for (const t of buero.get(k) || []) assert.ok(t.amount < 0 && t.amount > -200, `${t.id} ${t.amount}`);
    }
  });

  test('a custom today moves the booked/planned split and keeps the balance', () => {
    const d = createDemoData({ today: '2026-10-15' });
    assert.equal(d.meta.today, '2026-10-15');
    assert.equal(balanceAt(d, '2026-10-15'), 18000);
    assert.ok(d.transactions.every((t) => (t.status === 'booked' ? t.date <= '2026-10-15' : t.date > '2026-10-15')));
    assert.equal(d.transactions.at(-1).date, '2027-05-31');
  });

  test('a today after the plan end still yields planned months', () => {
    const d = createDemoData({ today: '2027-07-10' });
    assert.equal(balanceAt(d, '2027-07-10'), 18000);
    assert.ok(d.transactions.some((t) => t.status === 'planned'));
  });
});
