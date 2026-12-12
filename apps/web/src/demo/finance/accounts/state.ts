import type { TaskRow } from '../../handlers/tasks-projects-databases/tasks';
import type { PropsRow } from '../../handlers/tasks-projects-databases/properties';
import { ABTEILUNGEN } from '../../handlers/workspace/lib/dashboard/abteilungen';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { type Entry, initialEntries } from './ledger';

export type Role = 'office' | 'gf';
export type Block =
  | 'b_rechnungen'
  | 'b_umsatz'
  | 'b_freigaben'
  | 'b_aufgaben'
  | 'b_post'
  | 'b_termine';
export const blockLabels: Record<Block, string> = {
  b_rechnungen: 'Offene Posten',
  b_umsatz: 'Liquidität',
  b_freigaben: 'Zu prüfen',
  b_aufgaben: 'Abschluss',
  b_post: 'Posteingang',
  b_termine: 'Termine',
};

export function preset(role: Role): Block[] {
  const template = ABTEILUNGEN.find((d) => d.id === role);
  const supported = (template?.bloecke ?? []).filter((id): id is Block =>
    Object.hasOwn(blockLabels, id)
  );
  const order: Block[] =
    role === 'office' ? ['b_freigaben', 'b_umsatz'] : ['b_umsatz', 'b_rechnungen'];
  return [...new Set([...order, ...supported])];
}

export type HistoryItem = { at: string; label: string; id?: string; task?: string };
export type State = {
  entries: Entry[];
  history: HistoryItem[];
  blocks: Record<Role, Block[]>;
  role: Role;
  closed: boolean;
  sources: string[];
  delay: number;
};
export function start(): State {
  return {
    entries: initialEntries.slice(),
    history: [],
    blocks: { office: preset('office'), gf: preset('gf') },
    role: 'office',
    closed: false,
    sources: ['Wise', 'Erste Bank', 'Postfach', 'Drive'],
    delay: 3,
  };
}

export const pending = (r: Entry) =>
  ['suggested', 'missing', 'review'].includes(r.status);
export const sum = (rows: Entry[]) => rows.reduce((total, row) => total + row.amount, 0);
export const opening: Record<string, number> = {
  Wise: 3_720_000,
  'Erste Bank': 5_180_000,
};
export function accounts(rows: Entry[]) {
  const balances = new Map(Object.entries(opening));
  for (const row of rows) {
    if (row.status !== 'receivable')
      balances.set(row.account, (balances.get(row.account) ?? 0) + row.amount);
  }
  return balances;
}
export function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]/g, '');
}

// The activity log can be cleared independently of Macro tasks. Resolve the
// relationship in the task store. Imported rows may reuse IDs after a reset.
function receiptKey(entry: Entry) {
  if (initialEntries.some((seed) => seed.id === entry.id)) return 'finance-' + entry.id;
  const identity = JSON.stringify([
    entry.id, entry.name, entry.reference, entry.date, entry.amount, entry.account,
  ]);
  return 'finance-import-' + ids.uuid(identity);
}
export function linkedReceipt(store: DemoStore, entry: Entry, previous?: string) {
  const key = previous ?? receiptKey(entry);
  const task = store.table<TaskRow>('tpd_tasks').get(ids.uuid('tpd:task:' + key));
  return task && !task.deletedAt ? key : undefined;
}

// Reuse the seeded closing project's receipt task as the assignment template.
// A second writer must never report an unsaved draft as a successful edit.
export function receiptTask(store: DemoStore, entry: Entry, body: string) {
  const tasks = store.table<TaskRow>('tpd_tasks');
  const props = store.table<PropsRow>('tpd_entity_properties');
  const key = receiptKey(entry);
  const id = ids.uuid('tpd:task:' + key);
  const existing = tasks.get(id);
  if (existing && !existing.deletedAt)
    throw new Error('Eine Aufgabe ist bereits vorhanden. Dein Entwurf bleibt geöffnet.');
  if (existing)
    throw new Error('Die Aufgabe liegt im Papierkorb. Bitte dort wiederherstellen.');
  const templateId = ids.uuid('tpd:task:ja-belege');
  const template = tasks.get(templateId);
  const source = props.get(templateId);
  if (!template || !source || template.deletedAt || !store.session.userId) {
    throw new Error(
      'Die Vorlage für den Jahresabschluss ist in diesem Arbeitsbereich nicht verfügbar.'
    );
  }
  const now = new Date().toISOString();
  const number =
    Math.max(
      store.kv.get<number>('tpd:task-counter') ?? 0,
      ...tasks.list().map((t) => t.number)
    ) + 1;
  const values = Object.fromEntries(
    Object.entries(source.values).map(([field, assignment]) => [
      field,
      { ...assignment, aid: ids.uuid('tpd:assignment:' + id + ':' + field) },
    ])
  );
  const name =
    (entry.status === 'receivable' ? 'Zahlung klären' : 'Beleg anfordern') +
    ' · ' +
    entry.name +
    ' · ' +
    entry.reference;
  props.upsert({ id, entityType: 'DOCUMENT', values });
  tasks.insert({
    id,
    name,
    markdown: body,
    ownerId: store.session.userId,
    teamId: template.teamId,
    number,
    createdAt: now,
    updatedAt: now,
    viewedAt: now,
    deletedAt: null,
  });
  store.kv.set('tpd:task-counter', number);
  return key;
}
