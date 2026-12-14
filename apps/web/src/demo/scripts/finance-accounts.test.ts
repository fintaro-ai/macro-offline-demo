import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emailDocument } from '../assets/email/documents.ts';
import {
  csv,
  type Entry,
  euro,
  forecast,
  initialEntries,
  parseCsv,
} from '../finance/accounts/ledger.ts';
import { accountSnapshot } from '../finance/accounts/snapshot.ts';
import type { State } from '../finance/accounts/state';
import { invoice } from '../seed/email/invoice.ts';
import { shiftTimestamps } from '../store/time-shift.ts';

// This file can run on a clean Node 24 installation. The regular demo test
// project also picks it up, so register with Vitest when it owns the run.
// The Node runner's module name sits in a variable so Vite never tries to
// bundle the built-in when Vitest transforms this file.
const nodeTest = 'node:test';
const { test } = process.env.VITEST
  ? await import('vitest')
  : await import(/* @vite-ignore */ nodeTest);

// The DOM test environment replaces the global URL class, which Node's file
// APIs reject, so resolve paths from the plain module URL string.
const here = dirname(fileURLToPath(import.meta.url));
const read = (path: string) => readFileSync(resolve(here, path));

test('bank balance excludes outstanding invoices', () => {
  const paid = initialEntries.filter((e) => e.status !== 'receivable');
  const open = initialEntries.filter((e) => e.status === 'receivable');
  assert.equal(paid.length, 25);
  assert.equal(
    paid.reduce((sum, e) => sum + e.amount, 0),
    -3_245_150
  );
  assert.equal(open.length, 4);
  assert.equal(
    open.reduce((sum, e) => sum + e.amount, 0),
    8_143_200
  );
  assert.equal(new Set(initialEntries.map((e) => e.id)).size, 29);
  let latest = '2026-12-11';
  for (const row of initialEntries) {
    assert.ok(row.date >= '2026-10-01' && row.date <= latest);
    latest = row.date;
    assert.ok(Number.isSafeInteger(row.amount));
    assert.ok(Number.isSafeInteger(row.vat));
    assert.ok(row.vat === 0 || Math.sign(row.vat) === Math.sign(row.amount));
  }
});

test('the first review prompt is the €480 office supplies proposal', () => {
  const first = initialEntries[0];
  assert.equal(first.id, 'B-1048');
  assert.equal(first.reference, 'RE-8042');
  assert.equal(first.status, 'suggested');
  assert.equal(first.doc, undefined);
  assert.equal(first.amount - first.vat, -40_000);
  assert.equal(euro(first.amount).replaceAll('\u00a0', ' '), '-480,00 €');
});

test('all linked partners have matching demo CRM records', () => {
  const world = read('../seed/world.ts').toString('utf8');
  const companies = new Map(
    Array.from(
      world.matchAll(/company\(\{\s*key: '([^']+)',\s*name: '([^']+)'/g),
      ([, key, name]) => [key, name] as const
    )
  );
  const linked = initialEntries.filter((entry) => entry.company);
  assert.equal(new Set(linked.map((entry) => entry.company)).size, 12);
  for (const entry of linked) {
    assert.equal(companies.get(entry.company ?? ''), entry.name, entry.id);
  }
});

test('Drive receipts have the signed totals and payment terms of their PDFs', () => {
  const invoices = initialEntries.filter((e) => e.doc);
  assert.deepEqual(
    invoices.map((e) => [e.doc, e.reference, e.date, e.amount, e.vat]),
    [
      ['rechnung-rz-sued', 'RZS-2026-11-0847', '2026-11-30', -2_535_200, 0],
      [
        'ausgangsrechnung-kaltenbach',
        '2026-1187',
        '2026-11-02',
        5_119_200,
        853_200,
      ],
      ['honorarnote-moser', '2026/0311', '2026-10-15', -928_800, -154_800],
    ]
  );
  const catalog = read('../seed/storage-drive-projects/catalog.ts').toString(
    'utf8'
  );
  for (const e of invoices) {
    if (e.doc === invoice.document) {
      assert.equal(e.status, 'receivable');
      assert.equal(e.due, '2026-12-02');
      for (const language of ['de', 'en'] as const) {
        const pdf = emailDocument(invoice.attachment, language);
        assert.ok(pdf);
        assert.equal(Buffer.from(pdf.bytes).toString('ascii', 0, 5), '%PDF-');
      }
      continue;
    }
    assert.ok(
      e.due && Date.parse(e.due) - Date.parse(e.date) === 14 * 86_400_000
    );
    assert.ok(catalog.includes("key: '" + e.doc + "'"));
    for (const language of ['de', 'en']) {
      const path =
        '../assets/documents-editors/' + e.doc + '.' + language + '.pdf';
      const pdf = read(path);
      assert.equal(pdf.toString('ascii', 0, 5), '%PDF-');
    }
  }
});

test('CSV preserves cents, documents, due dates and all review states', () => {
  const text = csv(initialEntries);
  assert.ok(text.startsWith('\uFEFFID;Datum;'));
  assert.ok(text.includes(';-480,00;-80,00;'));
  assert.deepEqual(parseCsv(text, []), {
    entries: initialEntries,
    errors: [],
    duplicates: 0,
  });
  assert.deepEqual(parseCsv(text, initialEntries), {
    entries: [],
    errors: [],
    duplicates: 29,
  });
});

test('repeated IDs and repeated supplier references are counted just once per row', () => {
  const row = initialEntries[0];
  const sameId = { ...row, reference: 'RE-OTHER' };
  const sameBill = { ...row, id: 'B-0000', name: row.name.toLowerCase() };
  const other = { ...row, id: 'B-0001', name: 'Anderer Lieferant' };
  assert.deepEqual(parseCsv(csv([row, sameId, sameBill, other]), []), {
    entries: [row, other],
    errors: [],
    duplicates: 2,
  });
});

test('spreadsheet formulas stay literal and quoted multiline fields survive', () => {
  const row: Entry = {
    ...initialEntries[0],
    name: ' =1+1',
    category: '@SUM(1)',
    reference: '+123',
    note: 'Text mit "Zitat";\r\nzweite Zeile',
  };
  const text = csv([row]);
  assert.ok(text.includes('"\' =1+1"'));
  assert.ok(text.includes('"\'@SUM(1)"'));
  assert.ok(text.includes('"\'+123"'));
  assert.ok(text.includes('""Zitat""'));
  assert.deepEqual(parseCsv(text, []).entries, [row]);
});

test('a leading C0 control cannot hide a formula during CSV export', () => {
  for (let code = 0; code < 32; code++) {
    const note = String.fromCharCode(code) + '=1+1';
    const row = { ...initialEntries[0], note };
    assert.ok(csv([row]).includes(`"'${note}"`), String(code));
    assert.deepEqual(parseCsv(csv([row]), []).entries, [row]);
  }
});

test('malformed dates, money and receivables do not block valid rows', () => {
  const row = initialEntries[0];
  const text = csv([
    { ...row, date: '2026-11-31' },
    { ...row, vat: 8_000 },
    { ...row, status: 'receivable' },
    row,
    initialEntries[1],
  ]).replace('-324,00;', '-324,001;');
  const result = parseCsv(text, []);
  assert.equal(result.errors.length, 4);
  assert.equal(result.duplicates, 0);
  assert.deepEqual(result.entries, [row]);
});

test('wrong headers or truncated quotes do not import partial rows', () => {
  const text = csv([initialEntries[0]]);
  for (const input of ['Name;Preis\nA;1', text + '"offen']) {
    const result = parseCsv(input, []);
    assert.equal(result.errors.length, 1);
    assert.deepEqual(result.entries, []);
  }
});

test('forecast applies recurring payments across the year and ignores overdue invoices', () => {
  const weeks = forecast(4_000_000, initialEntries, 0);
  assert.equal(weeks.length, 13);
  assert.equal(weeks[0].date, '2026-12-18');
  assert.equal(weeks[12].date, '2027-03-12');
  assert.equal(weeks[0].normal, 5_260_000);
  assert.equal(weeks[1].normal, 6_268_000);
  assert.equal(weeks[2].normal, 4_418_000);
  assert.equal(weeks[12].normal, 1_198_000);
  assert.ok(weeks.every((w) => w.normal === w.scenario));
});

test('only the €12,000 invoice moves and the two balances converge again', () => {
  for (const delay of [1, 4, 8]) {
    const weeks = forecast(0, initialEntries, delay);
    for (const [i, week] of weeks.entries()) {
      assert.equal(week.normal - week.scenario, i < delay ? 1_200_000 : 0);
    }
  }
  const paid = initialEntries.filter((e) => e.id !== 'AR-12000');
  assert.ok(forecast(0, paid, 4).every((w) => w.normal === w.scenario));
});

test('forecast constrains delays to the supported eight-week window', () => {
  assert.deepEqual(
    forecast(0, initialEntries, -1),
    forecast(0, initialEntries, 0)
  );
  assert.deepEqual(
    forecast(0, initialEntries, 20),
    forecast(0, initialEntries, 8)
  );
});

test('saved Q4 entries still match their PDFs and forecast when the world advances', () => {
  const snapshot = accountSnapshot();
  const ledger: State = {
    entries: initialEntries.slice(),
    history: [{ at: '2026-12-11T13:00:00Z', label: 'Freigabe' }],
    blocks: { office: ['b_freigaben'], gf: ['b_umsatz'] },
    role: 'office',
    closed: false,
    sources: ['Wise'],
    delay: 3,
  };
  assert.equal(snapshot.read(ledger), ledger);
  const world = { account: snapshot.write(ledger), today: '2026-12-11' };
  assert.equal(snapshot.read(world.account)?.entries[0], ledger.entries[0]);
  shiftTimestamps(world, 7 * 86_400_000);
  assert.equal(world.today, '2026-12-18');
  assert.deepEqual(accountSnapshot().read(world.account), ledger);
});
