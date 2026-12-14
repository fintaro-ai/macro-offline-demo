import { due, gross, invoice, vat } from '../../seed/email/invoice.ts';

// Synthetic Alpenblick ledger. Monetary values, including VAT, are signed cents.
export type Status =
  | 'missing'
  | 'suggested'
  | 'review'
  | 'approved'
  | 'private'
  | 'exempt'
  | 'receivable';

export type Entry = {
  id: string;
  date: string;
  name: string;
  reference: string;
  amount: number;
  vat: number;
  category: string;
  account: string;
  status: Status;
  doc?: string;
  company?: string;
  due?: string;
  note?: string;
};

// The three PDF keys and company keys refer to the existing offline demo world.
// Receivables have an expected account but do not change the bank balance yet.
export const initialEntries: Entry[] = [
  {
    id: 'B-1048',
    date: '2026-12-11',
    name: 'Bürobedarf Donau GmbH',
    reference: 'RE-8042',
    amount: -48_000,
    vat: -8_000,
    category: 'Büromaterial',
    account: 'Wise',
    status: 'suggested',
    note: 'Rechnungsnummer, Betrag und Lieferant stimmen mit der Zahlung überein.',
  },
  {
    id: 'B-1047',
    date: '2026-12-10',
    name: 'Druckerei Prater OG',
    reference: 'DP-2641',
    amount: -32_400,
    vat: 0,
    category: 'Druckkosten',
    account: 'Erste Bank',
    status: 'missing',
    note: 'Zur Kartenzahlung fehlt die Rechnung für die Produktfolder.',
  },
  {
    id: 'AR-9480',
    date: '2026-12-09',
    name: 'Stadtwerke Feldkirch',
    reference: 'AR-2026-1247',
    amount: 948_000,
    vat: 158_000,
    category: 'Integration',
    account: 'Erste Bank',
    status: 'receivable',
    company: 'feldkirch',
    due: '2026-12-23',
  },
  {
    id: 'B-1046',
    date: '2026-12-09',
    name: 'Bäckerei Steinbauer GmbH',
    reference: 'ST-6593',
    amount: -2_180,
    vat: 0,
    category: 'Privat',
    account: 'Wise',
    status: 'private',
    company: 'steinbauer',
    note: 'Persönlicher Einkauf mit der Firmenkarte.',
  },
  {
    id: 'B-1045',
    date: '2026-12-07',
    name: 'Kanzlei Pichler & Partner',
    reference: 'HP-26-311',
    amount: -108_000,
    vat: -18_000,
    category: 'Rechtsberatung',
    account: 'Erste Bank',
    status: 'approved',
    company: 'pichler',
  },
  {
    id: 'B-1044',
    date: '2026-12-04',
    name: 'Bergwerk Outdoor GmbH',
    reference: 'AR-2026-1229',
    amount: 676_800,
    vat: 112_800,
    category: 'Lizenzen',
    account: 'Wise',
    status: 'approved',
    company: 'bergwerk',
  },
  {
    id: 'AR-12000',
    date: '2026-12-04',
    name: 'Donautal Logistik AG',
    reference: 'AR-2026-1241',
    amount: 1_200_000,
    vat: 200_000,
    category: 'Projektumsatz',
    account: 'Erste Bank',
    status: 'receivable',
    company: 'donautal',
    due: '2026-12-18',
    note: 'Zweite Teilrechnung für die Einführung der Dispositionssoftware.',
  },
  {
    id: 'B-1043',
    date: '2026-12-03',
    name: 'Nordlicht Energie GmbH',
    reference: 'NE-612',
    amount: -46_800,
    vat: -7_800,
    category: 'Energie',
    account: 'Erste Bank',
    status: 'approved',
    company: 'nordlicht',
  },
  {
    id: 'B-1042',
    date: '2026-12-01',
    name: 'Donaublick Immobilien GmbH',
    reference: 'MI-2026-12',
    amount: -270_000,
    vat: -45_000,
    category: 'Miete',
    account: 'Erste Bank',
    status: 'approved',
  },
  {
    id: 'B-1041',
    date: '2026-11-30',
    name: 'Rechenzentrum Süd GmbH',
    reference: 'RZS-2026-11-0847',
    amount: -2_535_200,
    vat: 0,
    category: 'Hosting',
    account: 'Wise',
    status: 'review',
    doc: 'rechnung-rz-sued',
    company: 'rzsued',
    due: '2026-12-14',
    note: 'Reverse Charge. Bitte die Zuordnung zum Hosting-Vertrag prüfen.',
  },
  {
    id: 'B-1040',
    date: '2026-11-30',
    name: 'Erste Bank',
    reference: 'EK-2026-11',
    amount: -1_950,
    vat: 0,
    category: 'Bankspesen',
    account: 'Erste Bank',
    status: 'exempt',
    note: 'Kontoführung laut Kontoauszug.',
  },
  {
    id: 'B-1039',
    date: '2026-11-27',
    name: 'Alpenblick Software GmbH',
    reference: 'GE-2026-11',
    amount: -1_640_000,
    vat: 0,
    category: 'Gehälter',
    account: 'Erste Bank',
    status: 'exempt',
    note: 'Sammelüberweisung November.',
  },
  {
    id: 'AR-8760',
    date: '2026-11-25',
    name: 'Hofmann Maschinenbau GmbH',
    reference: 'AR-2026-1232',
    amount: 876_000,
    vat: 146_000,
    category: 'Projektumsatz',
    account: 'Wise',
    status: 'receivable',
    company: 'hofmann',
    due: '2026-12-09',
    note: 'Zahlungstermin überschritten. Der Eingang ist in der Planung noch nicht berücksichtigt.',
  },
  {
    id: 'B-1038',
    date: '2026-11-24',
    name: 'Westbahn Reisebüro GmbH',
    reference: 'WB-7912',
    amount: -12_870,
    vat: 0,
    category: 'Reisekosten',
    account: 'Wise',
    status: 'missing',
    note: 'Fahrt zur Kundenschulung in Linz.',
  },
  {
    id: 'B-1037',
    date: '2026-11-20',
    name: 'Zirbenholz Möbelmanufaktur',
    reference: 'ZM-6022',
    amount: -154_800,
    vat: -25_800,
    category: 'Büroausstattung',
    account: 'Erste Bank',
    status: 'approved',
    company: 'zirbenholz',
  },
  {
    id: 'B-1036',
    date: '2026-11-18',
    name: 'Donautal Logistik AG',
    reference: 'AR-2026-1215',
    amount: 1_800_000,
    vat: 300_000,
    category: 'Projektumsatz',
    account: 'Erste Bank',
    status: 'approved',
    company: 'donautal',
  },
  {
    id: 'B-1035',
    date: '2026-11-13',
    name: 'Bürobedarf Donau GmbH',
    reference: 'GS-420',
    amount: 21_600,
    vat: 3_600,
    category: 'Büromaterial',
    account: 'Wise',
    status: 'approved',
    note: 'Gutschrift zur Retoure aus RE-7908.',
  },
  {
    id: 'B-1034',
    date: '2026-11-10',
    name: 'Bürobedarf Donau GmbH',
    reference: 'RE-7908',
    amount: -69_600,
    vat: -11_600,
    category: 'Büromaterial',
    account: 'Wise',
    status: 'approved',
  },
  {
    id: 'B-1033',
    date: '2026-11-05',
    name: 'Praxisgemeinschaft Dr. Weber',
    reference: 'AR-2026-1202',
    amount: 403_200,
    vat: 67_200,
    category: 'Wartung',
    account: 'Erste Bank',
    status: 'approved',
    company: 'weber',
  },
  {
    id: 'B-1032',
    date: '2026-11-02',
    name: 'Donaublick Immobilien GmbH',
    reference: 'MI-2026-11',
    amount: -270_000,
    vat: -45_000,
    category: 'Miete',
    account: 'Erste Bank',
    status: 'approved',
  },
  {
    id: 'B-1024',
    date: invoice.date,
    name: 'Brauerei Kaltenbach KG',
    reference: invoice.number,
    amount: gross * 100,
    vat: vat * 100,
    category: 'Lizenzen',
    account: 'Erste Bank',
    status: 'receivable',
    doc: invoice.document,
    company: 'kaltenbach',
    due,
  },
  {
    id: 'B-1031',
    date: '2026-10-30',
    name: 'Erste Bank',
    reference: 'EK-2026-10',
    amount: -1_950,
    vat: 0,
    category: 'Bankspesen',
    account: 'Erste Bank',
    status: 'exempt',
    note: 'Kontoführung laut Kontoauszug.',
  },
  {
    id: 'B-1030',
    date: '2026-10-28',
    name: 'Alpenblick Software GmbH',
    reference: 'GE-2026-10',
    amount: -1_640_000,
    vat: 0,
    category: 'Gehälter',
    account: 'Erste Bank',
    status: 'exempt',
    note: 'Sammelüberweisung Oktober.',
  },
  {
    id: 'B-1029',
    date: '2026-10-21',
    name: 'Stadtwerke Feldkirch',
    reference: 'AR-2026-1193',
    amount: 1_411_200,
    vat: 235_200,
    category: 'Integration',
    account: 'Erste Bank',
    status: 'approved',
    company: 'feldkirch',
  },
  {
    id: 'B-1028',
    date: '2026-10-19',
    name: 'Wiener Lichtbild OG',
    reference: 'WL-1437',
    amount: -102_000,
    vat: -17_000,
    category: 'Marketing',
    account: 'Wise',
    status: 'approved',
  },
  {
    id: 'B-1027',
    date: '2026-10-15',
    name: 'Moser Steuerberatung',
    reference: '2026/0311',
    amount: -928_800,
    vat: -154_800,
    category: 'Steuerberatung',
    account: 'Erste Bank',
    status: 'approved',
    doc: 'honorarnote-moser',
    company: 'moser',
    due: '2026-10-29',
  },
  {
    id: 'B-1026',
    date: '2026-10-09',
    name: 'Bergwerk Outdoor GmbH',
    reference: 'AR-2026-1183',
    amount: 592_800,
    vat: 98_800,
    category: 'Lizenzen',
    account: 'Wise',
    status: 'approved',
    company: 'bergwerk',
  },
  {
    id: 'B-1025',
    date: '2026-10-05',
    name: 'Kopierwerk Wien KG',
    reference: 'KW-2568',
    amount: -16_200,
    vat: -2_700,
    category: 'Druckkosten',
    account: 'Wise',
    status: 'approved',
  },
  {
    id: 'B-1023',
    date: '2026-10-01',
    name: 'Donaublick Immobilien GmbH',
    reference: 'MI-2026-10',
    amount: -270_000,
    vat: -45_000,
    category: 'Miete',
    account: 'Erste Bank',
    status: 'approved',
  },
];

const currency = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'EUR',
});

export function euro(cents: number): string {
  return currency.format(cents / 100);
}

const columns = [
  'ID',
  'Datum',
  'Partner',
  'Referenz',
  'Betrag (EUR)',
  'USt (EUR)',
  'Kategorie',
  'Konto',
  'Status',
  'Beleg',
  'Firma',
  'Fällig',
  'Notiz',
];

export const statuses: Record<Status, string> = {
  missing: 'Beleg fehlt',
  suggested: 'Vorschlag',
  review: 'Zu prüfen',
  approved: 'Freigegeben',
  private: 'Privat',
  exempt: 'Kein Beleg nötig',
  receivable: 'Forderung',
};

// Keep formula-like data literal in spreadsheets, even after leading whitespace.
// Double a leading apostrophe as well so the importer can reverse the escape.
// biome-ignore lint/suspicious/noControlCharactersInRegex: CSV formula detection must cover every leading C0 character, including NUL.
const unsafeCell = /^(?:[\t\r\n']|[\s\u0000-\u001f]*[=+@\-＝＋＠－])/u;
function quote(value = ''): string {
  const literal = unsafeCell.test(value) ? "'" + value : value;
  return '"' + literal.replaceAll('"', '""') + '"';
}

function decimal(cents: number): string {
  const abs = Math.abs(cents);
  return (
    (cents < 0 ? '-' : '') +
    Math.floor(abs / 100) +
    ',' +
    String(abs % 100).padStart(2, '0')
  );
}

export function csv(entries: Entry[]): string {
  const lines = entries.map((row) =>
    [
      quote(row.id),
      quote(row.date),
      quote(row.name),
      quote(row.reference),
      decimal(row.amount),
      decimal(row.vat),
      quote(row.category),
      quote(row.account),
      quote(statuses[row.status]),
      quote(row.doc),
      quote(row.company),
      quote(row.due),
      quote(row.note),
    ].join(';')
  );
  return '\uFEFF' + [columns.join(';'), ...lines, ''].join('\r\n');
}

// A cell may contain semicolons, doubled quotes and line breaks.
function records(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let closed = false;
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === undefined)
        throw new Error('Das letzte Anführungszeichen fehlt.');
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
        closed = true;
      } else field += ch;
    } else if (ch === ';' || ch === '\n' || ch === '\r' || ch === undefined) {
      row.push(
        field.startsWith("'") && unsafeCell.test(field.slice(1))
          ? field.slice(1)
          : field
      );
      field = '';
      closed = false;
      if (ch === ';') continue;
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      if (ch === '\r' && text[i + 1] === '\n') i++;
    } else if (closed || (ch === '"' && field)) {
      throw new Error(
        'Ungültige Anführungszeichen in Datensatz ' + (rows.length + 1) + '.'
      );
    } else if (ch === '"') quoted = true;
    else field += ch;
  }
  return rows;
}

function parseCents(value: string): number {
  const parts = /^([+-]?)(\d+)(?:[,.](\d{1,2}))?$/.exec(value.trim());
  if (!parts) return NaN;
  const magnitude = Number(parts[2] + (parts[3] ?? '').padEnd(2, '0'));
  return parts[1] === '-' ? -magnitude : magnitude;
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function identity(row: Pick<Entry, 'name' | 'reference'>): string {
  return JSON.stringify(
    [row.name, row.reference].map((s) => s.trim().toLowerCase())
  );
}

export function parseCsv(
  text: string,
  existing: Entry[]
): {
  entries: Entry[];
  duplicates: number;
  errors: string[];
} {
  const entries: Entry[] = [];
  const errors: string[] = [];
  let duplicates = 0;
  let rows: string[][];
  try {
    rows = records(text.replace(/^\uFEFF/, ''));
  } catch (error) {
    errors.push(error instanceof Error ? error.message : 'CSV nicht lesbar.');
    return { entries, duplicates, errors };
  }
  const header = rows.shift();
  if (
    !header ||
    header.length !== columns.length ||
    columns.some((c, i) => c !== header[i].trim())
  ) {
    errors.push('Bitte die Kopfzeile aus dem Fintaro-CSV-Export übernehmen.');
    return { entries, duplicates, errors };
  }

  const ids = new Set(existing.map((e) => e.id.trim().toLowerCase()));
  const references = new Set(existing.map(identity));
  const keys = Object.keys(statuses) as Status[];
  rows.forEach((row, i) => {
    const fail = (why: string) =>
      errors.push('Datensatz ' + (i + 2) + ': ' + why);
    if (row.length !== columns.length)
      return fail('Die Spaltenzahl stimmt nicht.');
    const [
      id,
      date,
      name,
      reference,
      total,
      tax,
      category,
      account,
      label,
      doc,
      company,
      due,
      note,
    ] = row;
    const status = keys.find((k) => k === label || statuses[k] === label);
    if (![id, name, reference, category, account].every((v) => v.trim())) {
      return fail(
        'ID, Partner, Referenz, Kategorie und Konto sind Pflichtfelder.'
      );
    }
    if (!status) return fail('Unbekannter Status.');
    if (!validDate(date) || (due && !validDate(due)))
      return fail('Datum bitte als JJJJ-MM-TT angeben.');
    const amount = parseCents(total);
    const vat = parseCents(tax);
    if (
      !Number.isSafeInteger(amount) ||
      !Number.isSafeInteger(vat) ||
      Math.abs(vat) > Math.abs(amount) ||
      (vat && Math.sign(amount) !== Math.sign(vat))
    ) {
      return fail(
        'Betrag und USt mit höchstens zwei Nachkommastellen und gleichem Vorzeichen angeben.'
      );
    }
    if (status === 'receivable' && (!due || amount <= 0)) {
      return fail(
        'Forderungen brauchen einen positiven Betrag und einen Fälligkeitstag.'
      );
    }
    const idKey = id.trim().toLowerCase();
    const referenceKey = identity({ name, reference });
    if (ids.has(idKey) || references.has(referenceKey)) {
      duplicates++;
      return;
    }
    ids.add(idKey);
    references.add(referenceKey);
    entries.push({
      id,
      date,
      name,
      reference,
      amount,
      vat,
      category,
      account,
      status,
      ...(doc && { doc }),
      ...(company && { company }),
      ...(due && { due }),
      ...(note && { note }),
    });
  });
  return { entries, duplicates, errors };
}

const day = 86_400_000;
const cutoff = Date.UTC(2026, 11, 11);

/** Friday closing balances. Overdue invoices have no confirmed payment date. */
export function forecast(
  balance: number,
  entries: Entry[],
  delay: number
): {
  date: string;
  normal: number;
  scenario: number;
}[] {
  const weeks = Number.isFinite(delay)
    ? Math.min(8, Math.max(0, Math.trunc(delay)))
    : 0;
  const receipts = entries
    .filter((e) => e.status === 'receivable' && e.due && validDate(e.due))
    .map((e) => ({
      amount: e.amount,
      week: Math.ceil((Date.parse(e.due!) - cutoff) / (7 * day)),
      offset: e.id === 'AR-12000' ? weeks : 0,
    }))
    .filter((r) => r.week > 0);
  let normal = balance;
  let scenario = balance;
  return Array.from({ length: 13 }, (_, index) => {
    const week = index + 1;
    const end = cutoff + week * 7 * day;
    // Weekly support revenue €1,800, operations €1,200. Rent on the 1st,
    // payroll on the 28th. Neither recurring line includes open invoices.
    let recurring = 180_000 - 120_000;
    for (let j = 0; j < 7; j++) {
      const dom = new Date(end - j * day).getUTCDate();
      if (dom === 1) recurring -= 270_000;
      if (dom === 28) recurring -= 1_640_000;
    }
    normal += recurring;
    scenario += recurring;
    for (const receipt of receipts) {
      if (receipt.week === week) normal += receipt.amount;
      if (receipt.week + receipt.offset === week) scenario += receipt.amount;
    }
    return { date: new Date(end).toISOString().slice(0, 10), normal, scenario };
  });
}
