// Runs the data layer in child processes with extreme time zones (UTC−8 with US
// DST, and UTC+14) and checks that every date and number is identical.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));

const PROBE = `
import { readFileSync } from 'node:fs';
import { createDemoData } from './src/data/demo.js';
import { parseDataset } from './src/data/import.js';
import { buildAgentLog } from './src/agent/log.js';
import * as M from './src/data/model.js';
const ds = createDemoData();
const csv = parseDataset(readFileSync('./tests/fixtures/sample.csv', 'utf8'), 'sample.csv');
const json = parseDataset(readFileSync('./tests/fixtures/sample.json', 'utf8'), 'sample.json');
const out = {
  tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
  dates: [M.addDays('2026-03-28', 1), M.addDays('2026-10-25', 1), M.addDays('2026-03-08', 1), M.addDays('2026-11-01', 1),
          M.daysBetween('2026-01-01', '2027-01-01'), M.formatDate('2026-12-02'), M.formatMonth('2027-01')],
  ds,
  kpis: M.kpis(ds),
  monthly: M.monthlyTotals(ds),
  categories: M.categoryBreakdown(ds),
  alerts: M.alerts(ds),
  series: M.balanceSeries(ds).filter((p, i) => i % 7 === 0),
  forecasts: Object.keys(M.SCENARIOS).map((id) => M.forecastSeries(ds, id)),
  log: buildAgentLog(ds),
  csv, json,
};
process.stdout.write(JSON.stringify(out));
`;

function probe(tz) {
  const raw = execFileSync(process.execPath, ['--input-type=module', '-e', PROBE], {
    cwd: root,
    env: { ...process.env, TZ: tz },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(raw);
}

test('no date shifts between UTC, America/Los_Angeles and Pacific/Kiritimati', () => {
  const utc = probe('UTC');
  const la = probe('America/Los_Angeles');
  const kiri = probe('Pacific/Kiritimati');
  assert.equal(la.tz, 'America/Los_Angeles');
  assert.equal(kiri.tz, 'Pacific/Kiritimati');
  assert.deepEqual(utc.dates, ['2026-03-29', '2026-10-26', '2026-03-09', '2026-11-02', 365, '02.12.2026', 'Jän 27']);
  for (const other of [la, kiri]) {
    for (const key of ['dates', 'ds', 'kpis', 'monthly', 'categories', 'alerts', 'series', 'forecasts', 'log', 'csv', 'json']) {
      assert.deepEqual(other[key], utc[key], `${other.tz}: ${key} differs from UTC`);
    }
  }
  assert.equal(utc.kpis.balance, 18000);
  assert.equal(utc.ds.meta.today, '2026-12-02');
  assert.equal(utc.csv.dataset.meta.today, '2026-12-02');
});
