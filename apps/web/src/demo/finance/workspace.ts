import { PROPERTY_OPTION_IDS } from '@property/constants';
import { teamOf } from '../handlers/auth/model';
import { SYS } from '../handlers/tasks-projects-databases/model';
import { V } from '../handlers/tasks-projects-databases/properties';
import {
  isTaskDone,
  tasksTable,
} from '../handlers/tasks-projects-databases/tasks';
import { createTask } from '../handlers/tasks-projects-databases/tasks-rest';
import type { DemoStore } from '../store/store';
import {
  type Booking,
  bookings,
  emptyLedger,
  type Ledger,
  linkTask,
  type Quarter,
  unresolved,
} from './ledger';

export function financeKey(store: DemoStore, quarter: Quarter) {
  const viewer = store.session.userId;
  if (!store.session.signedIn || !viewer) return;
  const team = teamOf(store, viewer)?.id ?? 'personal';
  return ['finance', 'v1', team, viewer, quarter].join(':');
}

export function readLedger(store: DemoStore, quarter: Quarter) {
  const key = financeKey(store, quarter);
  return (key && store.kv.get<Ledger>(key)) || emptyLedger();
}

export function openTask(store: DemoStore, ledger: Ledger, booking: string) {
  const id = ledger.tasks[booking];
  const row = id && tasksTable(store).get(id);
  if (!row || row.deletedAt || isTaskDone(store, id)) return;
  return row;
}

/** Only an explicit user action writes to the actual demo task table. */
export function followUp(store: DemoStore, quarter: Quarter, booking: Booking) {
  const key = financeKey(store, quarter);
  const ownerId = store.session.userId;
  if (!key || !ownerId) return;
  const current = readLedger(store, quarter);
  const existing = openTask(store, current, booking.id);
  if (existing) return existing.id;
  const row = bookings(quarter, current).find((r) => r.id === booking.id);
  if (!row || !unresolved(row)) return;
  const de = store.locale === 'de';
  const task = createTask(store, {
    name:
      (de ? 'Beleg prüfen · ' : 'Review receipt · ') +
      row.name +
      ' · ' +
      row.id,
    markdown: [
      row.date +
        ' · ' +
        row.name +
        ' · ' +
        (-row.cents / 100).toFixed(2) +
        ' EUR',
      de
        ? 'Beleg zur Buchung ' + row.id + ' im Finanzbereich prüfen.'
        : 'Review the receipt for ' + row.id + ' in Finance.',
      quarter,
    ].join('\n\n'),
    ownerId,
    propertyValues: [
      { definitionId: SYS.ASSIGNEES, value: V.refs('USER', ownerId) },
      {
        definitionId: SYS.STATUS,
        value: V.select(PROPERTY_OPTION_IDS.STATUS.NOT_STARTED),
      },
    ],
  });
  store.kv.set(
    key,
    linkTask(current, row, task.id, de ? 'Aufgabe erstellt' : 'Task created')
  );
  return task.id;
}
