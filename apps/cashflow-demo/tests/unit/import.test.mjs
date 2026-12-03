import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDataset } from '../../src/data/import.js';
import { createDemoData } from '../../src/data/demo.js';
import { balanceAt, kpis, forecastSeries } from '../../src/data/model.js';

const fixture = (name) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');

function ok(result) {
  assert.equal(result.ok, true, `expected ok, got errors: ${JSON.stringify(result.errors)}`);
  assert.ok(Array.isArray(result.warnings));
  return result.dataset;
}

function failed(result) {
  assert.equal(result.ok, false, 'expected the import to fail');
  assert.ok(Array.isArray(result.errors) && result.errors.length > 0);
  for (const e of result.errors) {
    assert.doesNotMatch(e, /Unexpected|position|token|undefined|NaN|is not|expected/, `not German: ${e}`);
  }
  return result.errors;
}

function amountsOf(csvAmounts, sep = ';') {
  const lines = [`date${sep}amount${sep}category${sep}label${sep}status`];
  csvAmounts.forEach((a, i) => lines.push(`2026-11-${String(i + 1).padStart(2, '0')}${sep}${a}${sep}kunden${sep}Zeile ${i}${sep}booked`));
  return ok(parseDataset(lines.join('\n'), 'betraege.csv')).transactions.map((t) => t.amount);
}

function assertContract(ds) {
  const { today } = ds.meta;
  for (let i = 0; i < ds.transactions.length; i++) {
    const t = ds.transactions[i];
    if (i) assert.ok(ds.transactions[i - 1].date <= t.date);
    assert.match(t.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(t.status === 'booked' ? t.date <= today : t.date > today, `${t.id} ${t.status} ${t.date}`);
    assert.equal(Math.round(t.amount * 100) / 100, t.amount);
    assert.ok(t.id);
  }
}

describe('CSV import', () => {
  test('semicolon separator, decimal comma "1.234,56" and dates "02.12.2026"', () => {
    const csv = [
      'date;amount;category;label;status',
      '01.12.2026;1.234,56;kunden;Rechnung A;booked',
      '02.12.2026;-1.234,56;personal;Freelancer;booked',
      '2026-12-01;-99,90;ki;Abo;booked',
      '03.12.2026;2.000;kunden;Rechnung B;planned',
    ].join('\n');
    const ds = ok(parseDataset(csv, 'konto.csv'));
    assert.deepEqual(ds.transactions.map((t) => [t.date, t.amount, t.category, t.status]), [
      ['2026-12-01', 1234.56, 'kunden', 'booked'],
      ['2026-12-01', -99.9, 'ki', 'booked'],
      ['2026-12-02', -1234.56, 'personal', 'booked'],
      ['2026-12-03', 2000, 'kunden', 'planned'],
    ]);
    assert.deepEqual(ds.meta, {
      source: 'local', currency: 'EUR', today: '2026-12-02', openingBalance: 0, openingDate: '2026-12-01', label: 'Lokale Daten',
    });
    assert.equal(balanceAt(ds, ds.meta.today), -99.9);
    assertContract(ds);
  });

  test('comma separator with quoted decimal-comma amounts and quoted text', () => {
    const csv = [
      'date,amount,category,label,status',
      '2026-11-03,1500.50,kunden,"Projekt ""Alpha"", Teil 1",booked',
      '2026-11-04,"-1.234,56",steuer,UVA,booked',
      '04.11.2026,"2,5",foerderung,Zinsen,booked',
      '2026-11-30,-12,buero,Porto,',
    ].join('\n');
    const ds = ok(parseDataset(csv, 'export.csv'));
    assert.deepEqual(ds.transactions.map((t) => t.amount), [1500.5, -1234.56, 2.5, -12]);
    assert.equal(ds.transactions[0].label, 'Projekt "Alpha", Teil 1');
    assert.equal(ds.meta.today, '2026-11-04');
    assert.deepEqual(ds.transactions.map((t) => t.status), ['booked', 'booked', 'booked', 'planned']);
  });

  test('an unquoted decimal comma with "," separator is recovered with a warning', () => {
    const r = parseDataset('date,amount,category,label,status\n2026-11-03,1234,56,kunden,Rechnung,booked', 'x.csv');
    const ds = ok(r);
    assert.equal(ds.transactions[0].amount, 1234.56);
    assert.equal(ds.transactions[0].label, 'Rechnung');
    assert.ok(r.warnings.some((w) => /Dezimalkomma/.test(w)));
  });

  test('parses German and international amount formats', () => {
    assert.deepEqual(
      amountsOf(['1.234,56', '-1.234,56', '1234,56', '1234.5', '"1,234.56"', '1.234', '1.234.567,8', '€ 12,00', '(50,00)', '-0,5', '+7', '12,345', '\u22123,10', '1 250,00']),
      [1234.56, -1234.56, 1234.56, 1234.5, 1234.56, 1234, 1234567.8, 12, -50, -0.5, 7, 12.35, -3.1, 1250],
    );
  });

  test('accepts German headers, BOM, CRLF, blank lines and extra columns', () => {
    const csv = '\uFEFFDatum;Betrag;Kategorie;Bezeichnung;Status;Gegenpartei\r\n\r\n15.10.2026;-500,00;steuer;KöSt;gebucht;Finanzamt\r\n20.10.2026;800;Kundenprojekte;Rechnung;geplant;\r\n';
    const ds = ok(parseDataset(csv, 'datei.CSV'));
    assert.equal(ds.transactions.length, 2);
    assert.equal(ds.transactions[0].counterparty, 'Finanzamt');
    assert.equal(ds.transactions[1].category, 'kunden', 'category label maps to its id');
    assert.equal(ds.meta.today, '2026-10-15');
    assert.equal(ds.transactions[1].status, 'planned');
  });

  test('derives a missing status from the latest booked date', () => {
    const csv = 'date;amount;category;label;status\n2026-11-01;100;kunden;A;booked\n2026-11-05;-20;buero;B;\n2026-11-10;300;kunden;C;booked\n2026-11-20;-40;buero;D;';
    const ds = ok(parseDataset(csv, 'a.csv'));
    assert.equal(ds.meta.today, '2026-11-10');
    assert.deepEqual(ds.transactions.map((t) => t.status), ['booked', 'booked', 'booked', 'planned']);
  });

  test('without any status every row counts as booked and today is the latest date', () => {
    const ds = ok(parseDataset('date,amount,category,label\n2026-11-01,100,kunden,A\n2026-11-09,-30,buero,B', 'a.csv'));
    assert.equal(ds.meta.today, '2026-11-09');
    assert.ok(ds.transactions.every((t) => t.status === 'booked'));
  });

  test('an "opening" row sets openingBalance and openingDate', () => {
    const csv = 'date;amount;category;label;status\n01.10.2026;5.000,00;opening;Anfangssaldo;booked\n02.10.2026;-100;buero;X;booked';
    const ds = ok(parseDataset(csv, 'o.csv'));
    assert.equal(ds.meta.openingBalance, 5000);
    assert.equal(ds.meta.openingDate, '2026-10-01');
    assert.equal(ds.transactions.length, 1, 'the opening row is not a transaction');
    assert.equal(balanceAt(ds, ds.meta.today), 4900);
  });

  test('unknown categories map to buero with one aggregated German warning', () => {
    const csv = 'date;amount;category;label;status\n2026-11-01;-10;marketing;A;booked\n2026-11-02;-20;Marketing;B;booked\n2026-11-03;-30;marketing;C;booked\n2026-11-04;-5;;D;booked';
    const r = parseDataset(csv, 'u.csv');
    const ds = ok(r);
    assert.ok(ds.transactions.every((t) => t.category === 'buero'));
    assert.ok(r.warnings.includes('Unbekannte Kategorie „marketing“ (2×) – als „Büro & Sonstiges“ übernommen.'), r.warnings.join(' | '));
    assert.ok(r.warnings.includes('Unbekannte Kategorie „Marketing“ – als „Büro & Sonstiges“ übernommen.'));
    assert.ok(r.warnings.some((w) => /1 Buchung ohne Kategorie/.test(w)));
  });

  test('the sample.csv fixture imports with the expected balance', () => {
    const r = parseDataset(fixture('sample.csv'), 'sample.csv');
    const ds = ok(r);
    assert.equal(ds.meta.today, '2026-12-02');
    assert.equal(ds.meta.openingBalance, 12500);
    assert.equal(ds.meta.openingDate, '2026-09-01');
    assert.equal(ds.transactions.length, 18);
    assert.equal(balanceAt(ds, ds.meta.today), 20586.44);
    assert.equal(ds.transactions.filter((t) => t.status === 'planned').length, 4);
    assert.equal(ds.transactions.find((t) => t.label.startsWith('Lohnabgaben August')).label, 'Lohnabgaben August; L, DB, DZ');
    assert.ok(r.warnings.some((w) => /marketing/.test(w)));
    assertContract(ds);
    assert.equal(forecastSeries(ds, 'base').at(-1).date, '2026-12-28');
  });
});

describe('JSON import', () => {
  test('a full Dataset keeps its meta dates and opening balance', () => {
    const r = parseDataset(fixture('sample.json'), 'sample.json');
    const ds = ok(r);
    assert.deepEqual(ds.meta, {
      source: 'local', currency: 'EUR', today: '2026-12-02', openingBalance: 9000, openingDate: '2026-10-01', label: 'Lokale Daten',
    });
    assert.equal(ds.transactions.length, 14);
    assert.equal(balanceAt(ds, '2026-12-02'), 8963.1);
    const svs = ds.transactions.find((t) => t.id === 'm-07');
    assert.equal(svs.date, '2026-11-15', 'TT.MM.JJJJ in JSON is accepted');
    assert.equal(svs.amount, -1050, 'string amount with decimal comma is accepted');
    assert.deepEqual(r.warnings, []);
    assertContract(ds);
  });

  test('a demo Dataset round-trips through JSON', () => {
    const demo = createDemoData();
    const ds = ok(parseDataset(JSON.stringify(demo), 'demo.json'));
    assert.equal(ds.meta.source, 'local');
    assert.equal(ds.meta.label, 'Lokale Daten');
    assert.equal(ds.meta.today, demo.meta.today);
    assert.equal(ds.meta.openingBalance, demo.meta.openingBalance);
    assert.deepEqual(ds.transactions, demo.transactions);
    assert.equal(balanceAt(ds, ds.meta.today), 18000);
    assert.deepEqual(kpis(ds), kpis(demo));
  });

  test('a bare Transaction[] gets meta from the data only', () => {
    const rows = [
      { date: '2026-11-20', amount: -300, category: 'steuer', label: 'UVA', status: 'booked' },
      { date: '2026-11-02', amount: 2500, category: 'kunden', label: 'Rechnung', status: 'booked' },
      { date: '2026-12-15', amount: -800, category: 'personal', label: 'Freelancer', status: 'planned' },
      { date: '2026-11-25', amount: 40, category: 'kunden', label: 'Ohne Status' },
    ];
    const r = parseDataset(JSON.stringify(rows), 'liste.json');
    const ds = ok(r);
    assert.deepEqual(ds.meta, {
      source: 'local', currency: 'EUR', today: '2026-11-20', openingBalance: 0, openingDate: '2026-11-02', label: 'Lokale Daten',
    });
    assert.deepEqual(ds.transactions.map((t) => t.id), ['imp-0002', 'imp-0001', 'imp-0004', 'imp-0003']);
    // today is the latest *booked* date, so the undated-status row after it is planned
    assert.equal(ds.transactions.find((t) => t.label === 'Ohne Status').status, 'planned');
    assert.equal(balanceAt(ds, ds.meta.today), 2200);
    assertContract(ds);
  });

  test('a bare array may carry an opening row', () => {
    const rows = [
      { date: '2026-10-01', amount: 7000, category: 'opening', label: 'Saldo' },
      { date: '2026-10-03', amount: -1000, category: 'personal', label: 'X', status: 'booked' },
    ];
    const ds = ok(parseDataset(JSON.stringify(rows), 'a.json'));
    assert.equal(ds.meta.openingBalance, 7000);
    assert.equal(balanceAt(ds, ds.meta.today), 6000);
  });

  test('JSON is detected by content when the filename has no extension', () => {
    const ds = ok(parseDataset('[{"date":"2026-11-01","amount":5,"category":"kunden","label":"A"}]', ''));
    assert.equal(ds.transactions.length, 1);
  });

  test('contradicting statuses are repaired with warnings', () => {
    const data = {
      meta: { today: '2026-11-10', openingBalance: 100, openingDate: '2026-11-01', currency: 'USD' },
      transactions: [
        { id: 'late', date: '2026-11-20', amount: -10, category: 'buero', label: 'Gebucht in der Zukunft', status: 'booked' },
        { id: 'over', date: '2026-11-05', amount: 50, category: 'kunden', label: 'Überfällig', status: 'planned' },
        { id: 'dup', date: '2026-11-02', amount: 1, category: 'kunden', label: 'A', status: 'booked' },
        { id: 'dup', date: '2026-11-03', amount: 2, category: 'kunden', label: 'B', status: 'booked' },
        { date: '2026-10-15', amount: 5, category: 'kunden', label: 'Vor Eröffnung', status: 'booked' },
      ],
    };
    const r = parseDataset(JSON.stringify(data), 'd.json');
    const ds = ok(r);
    assert.equal(ds.transactions.find((t) => t.id === 'late').status, 'planned');
    const over = ds.transactions.find((t) => t.id === 'over');
    assert.equal(over.status, 'planned');
    assert.equal(over.date, '2026-11-11');
    assert.deepEqual(ds.transactions.filter((t) => t.id.startsWith('dup')).map((t) => t.id), ['dup', 'dup-2']);
    assert.equal(r.warnings.length, 5, r.warnings.join(' | '));
    assert.ok(r.warnings.some((w) => /als geplant übernommen/.test(w)));
    assert.ok(r.warnings.some((w) => /überfällig/.test(w)));
    assert.ok(r.warnings.some((w) => /doppelte ID/.test(w)));
    assert.ok(r.warnings.some((w) => /vor dem Eröffnungsdatum 01\.11\.2026/.test(w)));
    assert.ok(r.warnings.some((w) => /Währung „USD“/.test(w)));
    assert.equal(balanceAt(ds, ds.meta.today), 103);
    assertContract(ds);
  });
});

describe('German error messages for broken input', () => {
  test('empty or non-text input', () => {
    assert.deepEqual(failed(parseDataset('', 'a.csv')), ['Die Datei ist leer.']);
    assert.deepEqual(failed(parseDataset('  \n\n ', 'a.json')), ['Die Datei ist leer.']);
    assert.deepEqual(failed(parseDataset(null, 'a.csv')), ['Die Datei ist leer.']);
  });

  test('invalid JSON reports the position in German', () => {
    const errors = failed(parseDataset('{\n  "meta": {,\n}', 'kaputt.json'));
    assert.equal(errors.length, 1);
    assert.match(errors[0], /^Die Datei ist kein gültiges JSON/);
    assert.match(errors[0], /Zeile 2/);
  });

  test('JSON with an unknown structure', () => {
    assert.match(failed(parseDataset('{"foo": 1}', 'x.json'))[0], /Unbekannte JSON-Struktur/);
    assert.match(failed(parseDataset('{"meta": 3, "transactions": []}', 'x.json'))[0], /„meta“ muss ein Objekt sein/);
    assert.deepEqual(failed(parseDataset('[]', 'x.json')), ['Die Datei enthält keine Buchungen.']);
    assert.match(failed(parseDataset('[1, 2]', 'x.json'))[0], /^Buchung 1: Eintrag ist kein Objekt\.$/);
  });

  test('invalid dates and amounts name the row', () => {
    const csv = 'date;amount;category;label;status\n31.02.2026;100;kunden;A;booked\n2026-13-01;100;kunden;B;booked\n2026-11-01;abc;kunden;C;booked\n2026-11-02;;kunden;D;booked\n;5;kunden;E;booked\n12/01/2026;5;kunden;F;booked';
    const errors = failed(parseDataset(csv, 'f.csv'));
    assert.deepEqual(errors, [
      'Zeile 2: Ungültiges Datum „31.02.2026“ (erwartet JJJJ-MM-TT oder TT.MM.JJJJ).',
      'Zeile 3: Ungültiges Datum „2026-13-01“ (erwartet JJJJ-MM-TT oder TT.MM.JJJJ).',
      'Zeile 4: Ungültiger Betrag „abc“ (Beispiele: 1234,56 · -1.234,56 · 1234.56).',
      'Zeile 5: Betrag fehlt.',
      'Zeile 6: Datum fehlt.',
      'Zeile 7: Ungültiges Datum „12/01/2026“ (erwartet JJJJ-MM-TT oder TT.MM.JJJJ).',
    ]);
  });

  test('JSON rows name the entry number and meta fields are validated', () => {
    const errors = failed(parseDataset('[{"date":"2026-02-30","amount":"1,2,3","category":"kunden","label":"x"}]', 'a.json'));
    assert.deepEqual(errors, [
      'Buchung 1: Ungültiges Datum „2026-02-30“ (erwartet JJJJ-MM-TT oder TT.MM.JJJJ).',
      'Buchung 1: Ungültiger Betrag „1,2,3“ (Beispiele: 1234,56 · -1.234,56 · 1234.56).',
    ]);
    const meta = failed(parseDataset(JSON.stringify({ meta: { today: 'gestern', openingBalance: 'viel' }, transactions: [{ date: '2026-11-01', amount: 1, category: 'kunden', label: 'a' }] }), 'm.json'));
    assert.ok(meta.some((e) => e.startsWith('meta.today: Ungültiges Datum „gestern“')));
    assert.ok(meta.some((e) => e.startsWith('meta.openingBalance: Ungültiger Betrag „viel“')));
  });

  test('a CSV without the required header columns', () => {
    const errors = failed(parseDataset('2026-11-01;100;kunden;A;booked\n2026-11-02;100;kunden;B;booked', 'ohne-kopf.csv'));
    assert.match(errors[0], /^CSV-Kopfzeile unvollständig: Spalte „date“ und Spalte „amount“ fehlen\./);
    assert.match(failed(parseDataset('date;betrag_x\n2026-11-01;1', 'a.csv'))[0], /Spalte „amount“ fehlt/);
  });

  test('too many fields, unclosed quotes and unknown file types', () => {
    assert.match(failed(parseDataset('date,amount,category,label,status\n2026-11-01,5,kunden,A,B,booked,x', 'a.csv'))[0], /^Zeile 2: 7 Felder statt 5/);
    assert.match(failed(parseDataset('date;amount;category;label\n2026-11-01;5;kunden;"offen', 'a.csv'))[0], /Anführungszeichen wird nicht geschlossen/);
    assert.deepEqual(failed(parseDataset('irgendwas', 'tabelle.xlsx')), ['Unbekanntes Dateiformat „.xlsx“ \u2013 bitte eine .json- oder .csv-Datei wählen.']);
  });

  test('a CSV with only a header has no transactions', () => {
    assert.deepEqual(failed(parseDataset('date;amount;category;label;status\n', 'a.csv')), ['Die Datei enthält keine Buchungen.']);
  });

  test('error lists are capped', () => {
    const lines = ['date;amount;category;label;status'];
    for (let i = 0; i < 30; i++) lines.push(`kein-datum;1;kunden;x;booked`);
    const errors = failed(parseDataset(lines.join('\n'), 'viele.csv'));
    assert.equal(errors.length, 21);
    assert.equal(errors[20], '… und 10 weitere Fehler.');
  });
});

describe('CSV quotes inside unquoted fields', () => {
  test('a stray inch mark mid-field is a literal character and swallows no rows', () => {
    const csv = 'date;amount;category;label;status\n2026-01-02;-300,00;buero;Monitor 27";booked\n2026-01-03;-200,00;buero;Kabel 2";booked\n2026-01-04;1000;kunden;A;booked';
    const r = parseDataset(csv, 'zoll.csv');
    const ds = ok(r);
    assert.deepEqual(ds.transactions.map((t) => [t.amount, t.label]), [[-300, 'Monitor 27"'], [-200, 'Kabel 2"'], [1000, 'A']]);
    assert.equal(balanceAt(ds, ds.meta.today), 500);
    assert.deepEqual(r.warnings, []);
  });

  test('a single stray quote no longer breaks the whole file', () => {
    const ds = ok(parseDataset('date;amount;category;label;status\n2026-01-02;-300,00;buero;Monitor 27";booked\n2026-01-04;1000;kunden;A;booked', 'a.csv'));
    assert.equal(ds.transactions.length, 2);
  });

  test('proper quoted fields still work: separators, "" escapes and leading blanks', () => {
    const ds = ok(parseDataset('date;amount;category;label;status\n2026-01-02;-5;buero; "Text; mit ""Zitat""";booked', 'a.csv'));
    assert.equal(ds.transactions[0].label, 'Text; mit "Zitat"');
  });

  test('a quoted field that spans lines and holds the separator is flagged', () => {
    const r = parseDataset('date;amount;category;label;status\n2026-01-02;-5;buero;"offen;booked\n2026-01-03;-7;buero;zu";booked\n2026-01-04;9;kunden;B;booked', 'a.csv');
    ok(r);
    assert.ok(r.warnings.some((w) => /^Zeile 2: Ein Feld in Anführungszeichen reicht über mehrere Zeilen/.test(w)), JSON.stringify(r.warnings));
  });
});

describe('ambiguous and sub-cent amounts', () => {
  test('a leading "0" is never a thousands group', () => {
    assert.deepEqual(amountsOf(['0.250', '-0.500', '00.500', '0,500']), [0.25, -0.5, 0.5, 0.5]);
  });

  test('one comma + exactly three digits is read as decimals, with a German warning', () => {
    const r = parseDataset('date;amount;category;label\n2026-01-02;2,500;kunden;x\n2026-01-03;1,234;kunden;y', 'a.csv');
    const ds = ok(r);
    assert.deepEqual(ds.transactions.map((t) => t.amount), [2.5, 1.23]);
    assert.equal(r.warnings.length, 1);
    assert.match(r.warnings[0], /^2 mehrdeutige Beträge, z\. B\. Zeile 2: „2,500“ → 2,50 €: /);
    assert.match(r.warnings[0], /Sind 2\.500,00 € gemeint, bitte „2500“ oder „2\.500,00“ schreiben\./);
  });

  test('more than two decimals are rounded to cents with a warning', () => {
    const r = parseDataset('date;amount;category;label\n2026-01-02;1,2345;kunden;x\n2026-01-03;1234.567;kunden;y\n2026-01-04;1.234,560;kunden;z', 'a.csv');
    const ds = ok(r);
    assert.deepEqual(ds.transactions.map((t) => t.amount), [1.23, 1234.57, 1234.56]);
    assert.deepEqual(r.warnings, ['2 Beträge mit mehr als zwei Nachkommastellen auf Cent gerundet, z. B. Zeile 2: „1,2345“ → 1,23 €.']);
  });

  test('JSON amounts: a string "2,500" and a number with sub-cent digits are flagged too', () => {
    const r = parseDataset(JSON.stringify([
      { date: '2026-01-02', amount: '2,500', category: 'kunden', label: 'x' },
      { date: '2026-01-03', amount: 12.345, category: 'kunden', label: 'y' },
    ]), 'a.json');
    const ds = ok(r);
    assert.deepEqual(ds.transactions.map((t) => t.amount), [2.5, 12.35]);
    assert.ok(r.warnings.some((w) => /^Mehrdeutiger Betrag \(Buchung 1: „2,500“ → 2,50 €\)/.test(w)), JSON.stringify(r.warnings));
    assert.ok(r.warnings.some((w) => /^Betrag mit mehr als zwei Nachkommastellen auf Cent gerundet \(Buchung 2: „12,345“ → 12,35 €\)\.$/.test(w)), JSON.stringify(r.warnings));
  });

  test('unambiguous formats stay silent', () => {
    const r = parseDataset('date;amount;category;label\n2026-01-02;1.234;kunden;x\n2026-01-03;1.234,56;kunden;y\n2026-01-04;"1,234.56";kunden;z\n2026-01-05;12,5;kunden;w', 'a.csv');
    assert.deepEqual(ok(r).transactions.map((t) => t.amount), [1234, 1234.56, 1234.56, 12.5]);
    assert.deepEqual(r.warnings, []);
  });
});
