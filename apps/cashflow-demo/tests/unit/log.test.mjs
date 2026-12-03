import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildAgentLog } from '../../src/agent/log.js';
import { createDemoData } from '../../src/data/demo.js';
import { parseDataset } from '../../src/data/import.js';
import { formatEUR, formatDate, kpis, alerts, forecastSeries, RESERVE_EUR } from '../../src/data/model.js';

const LEVELS = new Set(['info', 'warning', 'critical', 'ok']);
const HOURS = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'];

function dataset(meta, transactions) {
  return {
    meta: { source: 'local', currency: 'EUR', label: 'Test', ...meta },
    transactions: transactions.map((t, i) => ({ id: `t${i}`, label: `Buchung ${i}`, recurring: null, ...t })),
  };
}

function assertWellFormed(log, ds) {
  assert.equal(log.date, ds.meta.today);
  for (const e of log.entries) {
    assert.match(e.time, /^\d{2}:00$/);
    assert.ok(LEVELS.has(e.level), e.level);
    assert.match(e.title, /\S/);
    assert.ok(e.text.length > 20, e.text);
    assert.match(e.text, /[.!]$/, `sentence ends with a full stop: ${e.text}`);
    assert.doesNotMatch(e.text, /undefined|NaN|null|Infinity|\[object/, e.text);
  }
  const { summary } = log;
  assert.equal(summary.title, `Tagesabschluss ${formatDate(ds.meta.today)}`);
  assert.ok(summary.bullets.length >= 3 && summary.bullets.length <= 5, `${summary.bullets.length} bullets`);
  assert.ok(summary.nextSteps.length >= 1 && summary.nextSteps.length <= 3, `${summary.nextSteps.length} next steps`);
  for (const s of [...summary.bullets, ...summary.nextSteps]) {
    assert.match(s, /\S/);
    assert.doesNotMatch(s, /undefined|NaN|null|Infinity/, s);
  }
}

describe('buildAgentLog with the demo data', () => {
  const ds = createDemoData();
  const log = buildAgentLog(ds);
  const byTime = Object.fromEntries(log.entries.map((e) => [e.time, e]));

  test('exactly one entry per hour from 08:00 to 18:00', () => {
    assert.equal(log.entries.length, 11);
    assert.deepEqual(log.entries.map((e) => e.time), HOURS);
    assertWellFormed(log, ds);
  });

  test('is deterministic', () => {
    assert.deepEqual(buildAgentLog(createDemoData()), log);
  });

  test('the hourly rhythm covers the expected checks', () => {
    assert.deepEqual(log.entries.map((e) => e.title), [
      'Kontostand-Prüfung',
      'Rechnungen im Blick',
      'Große Abbuchungen',
      'Steuertermine',
      'Szenario-Prüfung',
      'Kategorie-Trend',
      'Burn-Rate & Runway',
      'Letzte 30 Tage',
      'Reserve-Prüfung',
      'Wochenvorschau',
      'Tagesabschluss',
    ]);
    assert.ok(new Set(log.entries.map((e) => e.level)).size >= 3, 'levels vary over the day');
  });

  test('08:00 is the morning balance check with the real balance', () => {
    assert.match(byTime['08:00'].text, /^Kontostand geprüft: 18\.000,00\u00A0€ – /);
    // the demo books the office suite on today's date
    const todays = ds.transactions.filter((t) => t.status === 'booked' && t.date === ds.meta.today);
    assert.equal(todays.length, 1);
    assert.ok(byTime['08:00'].text.includes(formatEUR(todays[0].amount)));
  });

  test('09:00 watches the open customer invoices', () => {
    const invoices = ds.transactions.filter((t) => t.status === 'planned' && t.category === 'kunden' && t.date <= '2027-01-01');
    assert.ok(byTime['09:00'].text.startsWith(`${invoices.length}\u00A0offene Kundenrechnungen`));
    assert.ok(byTime['09:00'].text.includes(invoices[0].counterparty));
  });

  test('11:00 names the next tax deadline', () => {
    const next = ds.transactions.find((t) => t.status === 'planned' && ['steuer', 'sv'].includes(t.category));
    assert.ok(byTime['11:00'].text.includes(next.label));
    assert.ok(byTime['11:00'].text.includes(formatDate(next.date)));
  });

  test('12:00 scenario check reports the conservative breach date', () => {
    const breach = forecastSeries(ds, 'conservative').find((p) => p.balance < RESERVE_EUR);
    assert.equal(byTime['12:00'].level, 'warning');
    assert.ok(byTime['12:00'].text.includes(formatDate(breach.date)));
    assert.ok(byTime['12:00'].text.includes('Vorsichtig'));
  });

  test('13:00 category trend and 14:00 burn rate use the KPI numbers', () => {
    assert.match(byTime['13:00'].text, /über dem Schnitt/);
    const k = kpis(ds);
    assert.ok(byTime['14:00'].text.includes(formatEUR(k.burn3m)));
    assert.ok(byTime['14:00'].text.includes(String(k.runwayMonths).replace('.', ',')));
    assert.ok(byTime['15:00'].text.includes(formatEUR(k.net30)));
  });

  test('18:00 is the end-of-day run and counts the alerts', () => {
    const e = byTime['18:00'];
    assert.equal(e.title, 'Tagesabschluss');
    assert.match(e.text, /^Tagesabschluss erstellt: Kontostand 18\.000,00\u00A0€/);
    const warnings = alerts(ds).filter((a) => a.level === 'warning').length;
    assert.ok(e.text.includes(`${warnings}\u00A0Warnungen`));
    assert.equal(e.level, 'warning');
  });

  test('summary: balance, 3–5 bullets and 1–3 next steps derived from the data', () => {
    const { summary } = log;
    assert.equal(summary.title, 'Tagesabschluss 02.12.2026');
    assert.equal(summary.balance, 18000);
    assert.equal(summary.bullets.length, 5);
    assert.ok(summary.bullets[0].includes('18.000,00\u00A0€'));
    assert.ok(summary.bullets[0].includes('13.000,00\u00A0€'), 'buffer over the reserve');
    const k = kpis(ds);
    assert.ok(summary.bullets[1].includes(formatEUR(k.upcomingIn30)));
    assert.ok(summary.bullets[1].includes(formatEUR(k.upcomingOut30)));
    assert.ok(summary.nextSteps.length >= 1 && summary.nextSteps.length <= 3);
    assert.ok(summary.nextSteps.some((s) => /vorsichtige Szenario/.test(s)));
  });
});

describe('buildAgentLog options and edge cases', () => {
  test('the hours option limits the entries; the summary is always present', () => {
    const ds = createDemoData();
    const log = buildAgentLog(ds, { hours: [10, 8, 9, 9] });
    assert.deepEqual(log.entries.map((e) => e.time), ['08:00', '09:00', '10:00']);
    assert.equal(log.summary.balance, 18000);
    assert.deepEqual(log.entries, buildAgentLog(ds).entries.slice(0, 3));
    const odd = buildAgentLog(ds, { hours: [7, 19] });
    assert.deepEqual(odd.entries.map((e) => e.time), ['07:00', '19:00']);
    assertWellFormed(odd, ds);
  });

  test('says "keine neuen Buchungen seit gestern" on a quiet day', () => {
    const ds = dataset({ today: '2026-06-10', openingBalance: 9000, openingDate: '2026-06-01' }, [
      { date: '2026-06-09', amount: -100, category: 'buero', status: 'booked' },
      { date: '2026-06-20', amount: 400, category: 'kunden', status: 'planned', counterparty: 'Kunde A' },
    ]);
    const log = buildAgentLog(ds);
    assert.equal(log.entries[0].text, 'Kontostand geprüft: 8.900,00\u00A0€ – keine neuen Buchungen seit gestern.');
    assert.equal(log.entries[0].level, 'ok');
    assertWellFormed(log, ds);
  });

  test('a base-scenario breach makes the scenario check critical', () => {
    const ds = dataset({ today: '2026-06-10', openingBalance: 6000, openingDate: '2026-06-01' }, [
      { date: '2026-06-10', amount: -200, category: 'ki', status: 'booked' },
      { date: '2026-06-15', amount: -1500, category: 'steuer', status: 'planned', label: 'UVA Q1/2026' },
      { date: '2026-06-28', amount: -2500, category: 'personal', status: 'planned', label: 'Gehalt Juni' },
    ]);
    const log = buildAgentLog(ds);
    const scenario = log.entries.find((e) => e.time === '12:00');
    assert.equal(scenario.level, 'critical');
    assert.ok(scenario.text.includes('15.06.2026'));
    assert.equal(log.entries[0].text, 'Kontostand geprüft: 5.800,00\u00A0€ – 1\u00A0neue Buchung seit gestern (Buchung 0, -200,00\u00A0€).');
    assert.equal(log.entries.find((e) => e.time === '18:00').level, 'critical');
    assert.ok(log.summary.nextSteps[0].startsWith('Gegensteuern'));
    assert.equal(log.entries.find((e) => e.time === '11:00').level, 'warning', 'tax due within 7 days');
    assertWellFormed(log, ds);
  });

  test('a balance below the reserve is flagged in the morning check', () => {
    const ds = dataset({ today: '2026-06-10', openingBalance: 3000, openingDate: '2026-06-01' }, [
      { date: '2026-06-10', amount: -100, category: 'buero', status: 'booked' },
      { date: '2026-06-10', amount: 150, category: 'kunden', status: 'booked' },
    ]);
    const log = buildAgentLog(ds);
    assert.equal(log.entries[0].level, 'warning');
    assert.match(log.entries[0].text, /2\u00A0neue Buchungen seit gestern, zusammen \+50,00\u00A0€\.$/);
    assert.equal(log.entries.find((e) => e.time === '16:00').level, 'critical');
    assertWellFormed(log, ds);
  });

  test('works for imported data without planned transactions', () => {
    const r = parseDataset('date;amount;category;label;status\n01.11.2026;5.000;opening;Saldo;\n03.11.2026;-120;buero;Porto;booked\n10.11.2026;2.400;kunden;Rechnung;booked', 'x.csv');
    assert.equal(r.ok, true);
    const log = buildAgentLog(r.dataset);
    assert.equal(log.entries.length, 11);
    assert.match(log.entries.find((e) => e.time === '12:00').text, /Keine geplanten Buchungen/);
    assert.equal(log.summary.balance, 7280);
    assertWellFormed(log, r.dataset);
  });

  test('works for the JSON fixture and for other demo seeds', () => {
    const r = parseDataset(readFileSync(new URL('../fixtures/sample.json', import.meta.url), 'utf8'), 'sample.json');
    assertWellFormed(buildAgentLog(r.dataset), r.dataset);
    for (const seed of [1, 2, 3, 99]) {
      const ds = createDemoData({ seed });
      const log = buildAgentLog(ds);
      assert.equal(log.entries.length, 11);
      assertWellFormed(log, ds);
    }
  });
});

describe('buildAgentLog regressions', () => {
  const fixtureDs = (name) => parseDataset(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8'), name).dataset;
  const at = (log, time) => log.entries.find((e) => e.time === time);

  test('13:00 trend compares only months inside the data (no false rise from empty months)', () => {
    const json = fixtureDs('sample.json'); // opening 2026-10-01; personnel Oct = Nov
    const trend = at(buildAgentLog(json), '13:00');
    assert.doesNotMatch(trend.text, /Aug|Sep|200 %/, trend.text);
    assert.notEqual(trend.level, 'warning', trend.text);
    assert.match(trend.text, /dem Oktober/);
    const csv = fixtureDs('sample.csv'); // opening 2026-09-01
    const csvTrend = at(buildAgentLog(csv), '13:00');
    assert.doesNotMatch(csvTrend.text, /Aug/, csvTrend.text);
    assert.match(csvTrend.text, /Sep–Okt/);
  });

  test('13:00 and 14:00 with less than one full month of data say so instead of guessing', () => {
    const ds = dataset({ today: '2026-12-02', openingBalance: 8000, openingDate: '2026-12-01' }, [
      { date: '2026-12-01', amount: -500, category: 'buero', status: 'booked' },
      { date: '2026-12-10', amount: 900, category: 'kunden', status: 'planned' },
    ]);
    const log = buildAgentLog(ds);
    assert.match(at(log, '13:00').text, /fehlt noch Verlauf/);
    assert.match(at(log, '14:00').text, /noch kein Monat vollständig/);
    assert.ok(log.summary.bullets.some((b) => /ersten vollen Monat/.test(b)));
    assertWellFormed(log, ds);
  });

  test('14:00 names the months it averaged and uses the short-history runway', () => {
    const ds = dataset({ today: '2026-12-02', openingBalance: 10000, openingDate: '2026-11-01' }, [
      { date: '2026-11-05', amount: 1000, category: 'kunden', status: 'booked' },
      { date: '2026-11-10', amount: -4000, category: 'personal', status: 'booked' },
      { date: '2026-12-02', amount: -10, category: 'buero', status: 'booked' },
    ]);
    const text = at(buildAgentLog(ds), '14:00').text;
    assert.match(text, /Ø 4\.000,00 € Ausgaben pro Monat \(November\)/);
    assert.match(text, /Runway rund 2,3 Monate/);
  });

  test('10:00 coverage follows the base forecast day by day, not only the 30-day end value', () => {
    const tight = createDemoData({ todayBalance: 6000 });
    const breach = forecastSeries(tight, 'base').find((p) => p.balance < RESERVE_EUR);
    const e = at(buildAgentLog(tight), '10:00');
    assert.equal(e.level, 'warning');
    assert.doesNotMatch(e.text, /Deckung ist gegeben/);
    assert.match(e.text, /Die Deckung reicht nicht/);
    assert.ok(e.text.includes(formatDate(breach.date)), e.text);
    const demo = at(buildAgentLog(createDemoData()), '10:00');
    assert.equal(demo.level, 'info');
    assert.match(demo.text, /Die Deckung ist gegeben/);
  });

  test('one item reads as one: no "zusammen" or "die größte" and no repeated amount', () => {
    const log = buildAgentLog(fixtureDs('local-sample.csv'));
    const out = at(log, '10:00').text;
    assert.match(out, /^1 größere Abbuchung in den nächsten 30 Tagen: /);
    assert.doesNotMatch(out, /zusammen|die größte/);
    assert.equal(out.split('1.180,00').length - 1, 1, out);
    const inv = at(log, '09:00').text;
    assert.match(inv, /^1 offene Kundenrechnung bis \d{2}\.\d{2}\.\d{4}: /);
    assert.equal(inv.split('2.640,00').length - 1, 1, inv);
  });

  test('next steps never list the same payment twice', () => {
    const log = buildAgentLog(fixtureDs('local-sample.csv'));
    const steps = log.summary.nextSteps;
    assert.ok(steps[0].startsWith('Deckung für UVA Q3'), steps[0]);
    assert.equal(steps.filter((s) => s.includes('UVA Q3')).length, 1, JSON.stringify(steps));
  });

  test('a balance already below the reserve is described in the present tense', () => {
    const ds = createDemoData({ todayBalance: 4000 });
    const log = buildAgentLog(ds);
    const scenario = at(log, '12:00');
    assert.equal(scenario.level, 'critical');
    assert.match(scenario.text, /liegt schon heute unter der Reserve/);
    assert.doesNotMatch(scenario.text, /fällt der Kontostand am 02\.12\.2026/);
    assert.ok(log.summary.nextSteps[0].startsWith('Sofort gegensteuern'), log.summary.nextSteps[0]);
    assert.ok(!log.summary.nextSteps.some((s) => /bevor am 02\.12\.2026/.test(s)));
    assert.ok(!log.summary.bullets.some((b) => /am 02\.12\.2026 unterschritten/.test(b)));
    assertWellFormed(log, ds);
  });
});
