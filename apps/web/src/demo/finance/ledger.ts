/** Synthetic statements. Store only decisions, never passwords or file contents. */
import { DEMO_PACK } from '../seed/world';

export const quarters = ['Q4 2026', 'Q3 2026', 'Q2 2026', 'Q1 2026'] as const;
export type Quarter = (typeof quarters)[number];
export const sources = ['mail', 'portal', 'card'] as const;
export type Source = (typeof sources)[number];
export const sourceName = {
  /** Read when shown: the active world names the mailbox. */
  get mail() {
    return `${DEMO_PACK.team.shortName} Mail`;
  },
  portal: 'Formwerk Cloud',
  card: 'Alpenkarte •• 41',
};
export type Access = 'ready' | 'pending' | 'denied';
export type Status =
  | 'matched'
  | 'partial'
  | 'multiple'
  | 'missing'
  | 'private'
  | 'exempt'
  | 'income';
export type Decision =
  | { status: 'private' | 'exempt' }
  | { status: 'matched'; receipt: string }
  | { status: 'missing' };
export type Activity = {
  at: number;
  subject: string;
  action: string;
  booking?: string;
  source?: Source;
};
export type Ledger = {
  access: Record<Source, Access>;
  decisions: Record<string, Decision>;
  retrieved: Partial<Record<Source, number>>;
  tasks: Record<string, string>;
  events: Activity[];
};
export function emptyLedger(): Ledger {
  return {
    access: { mail: 'ready', portal: 'pending', card: 'denied' },
    decisions: {},
    retrieved: {},
    tasks: {},
    events: [],
  };
}

type Statement = [string, number, Source, Status];
// Amounts are cents, including one credit and non-receipt transactions.
const statement: Statement[] = [
  ['Formwerk Cloud', -8900, 'portal', 'missing'],
  ['Westufer Hotel', -24850, 'mail', 'multiple'],
  ['Büroatelier Linz', -12640, 'mail', 'partial'],
  ['Nordlicht Studio', 368000, 'card', 'income'],
  ['Alpenbahn', -4790, 'card', 'missing'],
  ['Papier & Form', -4280, 'mail', 'matched'],
  ['Stadtwerk Licht', -17460, 'mail', 'matched'],
  ['Poststelle West', -2360, 'card', 'matched'],
  ['Atelier am Kai', -168000, 'mail', 'matched'],
  ['Seeblick Markt', -3185, 'card', 'private'],
  ['Rotpunkt Druck', -28700, 'mail', 'matched'],
  ['Kontoführung', -990, 'card', 'exempt'],
  ['Raumzeit Technik', -10680, 'portal', 'matched'],
  ['Montis Mobil', -2990, 'mail', 'matched'],
  ['Werkzeugwerk', -6780, 'card', 'matched'],
  ['Sonnenhof', -8150, 'mail', 'matched'],
  ['Blaupunkt Hosting', -4900, 'portal', 'matched'],
  ['Bergblick Reisen', -7700, 'mail', 'matched'],
  ['Lichtung Design', -126000, 'mail', 'matched'],
  ['Salz & Stein', -3720, 'card', 'matched'],
];
export type Receipt = { id: string; amount: number; complete: boolean };
export type Booking = {
  id: string;
  date: string;
  name: string;
  cents: number;
  source: Source;
  status: Status;
  receipts: Receipt[];
  linked?: string;
};
export function bookings(quarter: Quarter, data: Ledger): Booking[] {
  const part = 4 - quarters.indexOf(quarter);
  return statement
    .slice(0, 12 + part * 2)
    .map(([name, value, source, original], i) => {
      const id = 'AB-' + part + '-' + String(120 - i);
      const date = new Date(Date.UTC(2026, part * 3 - 1, 10 - i * 3))
        .toISOString()
        .slice(0, 10);
      const cents = value + (4 - part) * (i + 1) * 20;
      const receipt: Receipt = {
        id: 'R-' + part + '-' + String(871 - i),
        amount: -cents,
        complete: true,
      };
      const receipts: Receipt[] = [];
      if (
        original === 'matched' ||
        original === 'multiple' ||
        (data.retrieved[source] && original === 'missing')
      )
        receipts.push(receipt);
      if (original === 'multiple')
        receipts.push({
          ...receipt,
          id: receipt.id + 'B',
          amount: receipt.amount + 1800,
        });
      if (original === 'partial') {
        receipts.push({ ...receipt, id: receipt.id + 'A', complete: false });
        if (data.retrieved[source]) receipts.push(receipt);
      }
      const choice = data.decisions[id];
      // Reopening removes a decision, not the existing receipt candidates.
      // Preserve the review category even for saved decisions from older demos.
      const restored =
        choice?.status === 'missing' &&
        (original === 'multiple' || original === 'partial');
      let linked = original === 'matched' ? receipt.id : undefined;
      if (choice)
        linked = choice.status === 'matched' ? choice.receipt : undefined;
      return {
        id,
        date,
        name,
        cents,
        source,
        status: restored ? original : (choice?.status ?? original),
        receipts,
        linked,
      };
    });
}
export function required(row: Booking) {
  return !['income', 'private', 'exempt'].includes(row.status);
}
export function unresolved(row: Booking) {
  return required(row) && row.status !== 'matched';
}
export function summarize(rows: Booking[]) {
  const expenses = rows.filter(required);
  const matched = expenses.filter((r) => r.status === 'matched').length;
  return {
    total: expenses.length,
    matched,
    open: expenses.length - matched,
    pendingCents: expenses.filter(unresolved).reduce((s, r) => s - r.cents, 0),
    percent: expenses.length
      ? Math.round((100 * matched) / expenses.length)
      : 100,
  };
}

function log(data: Ledger, entry: Omit<Activity, 'at'>): Ledger {
  return {
    ...data,
    events: [{ ...entry, at: Date.now() }, ...data.events].slice(0, 200),
  };
}

// Re-resolve the row on each action. A repeated click or a stale pane must
// not link the wrong amount, accept partial documents or duplicate the log.
export function decide(
  data: Ledger,
  quarter: Quarter,
  id: string,
  choice: Decision,
  action: string
): Ledger {
  const row = bookings(quarter, data).find((r) => r.id === id);
  if (!row || row.status === 'income' || row.status === choice.status)
    return data;
  if (choice.status === 'matched') {
    if (
      !unresolved(row) ||
      !row.receipts.some(
        (r) => r.id === choice.receipt && r.complete && r.amount === -row.cents
      )
    )
      return data;
  } else if (choice.status === 'missing') {
    if (unresolved(row)) return data;
  } else if (!unresolved(row)) return data;
  return log(
    { ...data, decisions: { ...data.decisions, [id]: choice } },
    { subject: row.name, booking: id, action }
  );
}
export function setAccess(
  data: Ledger,
  source: Source,
  access: Access,
  action: string
): Ledger {
  const before = data.access[source];
  if (before === access || (before !== 'pending' && access !== 'pending'))
    return data;
  return log(
    { ...data, access: { ...data.access, [source]: access } },
    { subject: sourceName[source], source, action }
  );
}
export function retrieve(data: Ledger, source: Source, action: string): Ledger {
  if (data.access[source] !== 'ready') return data;
  return log(
    { ...data, retrieved: { ...data.retrieved, [source]: Date.now() } },
    { subject: sourceName[source], source, action }
  );
}
export function linkTask(
  data: Ledger,
  row: Booking,
  taskId: string,
  action: string
): Ledger {
  if (data.tasks[row.id] === taskId) return data;
  return log(
    { ...data, tasks: { ...data.tasks, [row.id]: taskId } },
    { action, subject: row.name, booking: row.id }
  );
}
export function exportCsv(
  rows: Booking[],
  label: (s: Status) => string,
  headings: string[]
) {
  const lines = [
    headings,
    ...rows.map((row) => [
      row.id,
      row.date,
      row.name,
      (row.cents / 100).toFixed(2).replace('.', ','),
      label(row.status),
      row.linked ?? '',
    ]),
  ];
  return (
    '\uFEFF' +
    lines
      .map((line) =>
        line.map((field) => '"' + field.replaceAll('"', '""') + '"').join(';')
      )
      .join('\r\n') +
    '\r\n'
  );
}
