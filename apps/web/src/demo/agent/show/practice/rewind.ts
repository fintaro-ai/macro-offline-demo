/**
 * Puts the demo's data back to a moment that was marked: a tutorial shows a
 * case from its beginning however often, and leaving it gives the visitor's
 * own state back. Only rows that differ from the mark are written, and the
 * app reads them again as after another window's write.
 */

import { DOCS_TABLES } from '../../../handlers/documents-editors/model';
import {
  loadedRooms,
  type RoomMoment,
  type SyncRoom,
} from '../../../handlers/documents-editors/sync/rooms';
import { forgetDeviceDraft } from '../../../handlers/email/device-draft';
import {
  EMAIL_TABLES,
  type EmailMessageRow,
} from '../../../handlers/email/model';
import {
  applyBridgeChange,
  type WorldBridgeChange,
} from '../../../runtime/world-bridge';
import type { DemoStore } from '../../../store/store';
import type { DemoRows, DemoWorld } from '../../../store/types';

/**
 * Not put back as rows: the page's own session, and what documents hold,
 * which goes back as an edit of its own (`restoreDocuments`).
 */
const LEFT_ALONE: ReadonlySet<string> = new Set(['session', DOCS_TABLES.sync]);

/** The rows by table, as they were. A write replaces a row, never changes it. */
export type WorldMark = {
  tables: DemoRows;
  kv: Readonly<DemoWorld['kv']>;
  /** What the documents held that were open by then, by id. */
  documents: ReadonlyMap<string, RoomMoment>;
};

/** Reaches app modules, which this file must not pull in. */
const loadRefresh = () =>
  Promise.all([
    import('../../../variants/bridge-refresh'),
    import('../../../variants/soup-patches'),
  ]);

export async function markWorld(store: DemoStore): Promise<WorldMark> {
  // Loaded before anything changes: the way back must not fail for it.
  await loadRefresh();
  const { world } = store;
  const rooms = await loadedRooms(store);
  const documents = new Map(rooms.map((room) => [room.id, room.at]));
  const tables = Object.entries(world.tables)
    .filter(([name]) => !LEFT_ALONE.has(name))
    .map(([name, rows]) => [name, { ...rows }]);
  return {
    tables: Object.fromEntries(tables),
    kv: { ...world.kv },
    documents,
  };
}

/** The keys whose values are not the same in both. */
function differing(then: object, now: object): string[] {
  const before = new Map(Object.entries(then));
  const after = new Map(Object.entries(now));
  const keys = new Set([...before.keys(), ...after.keys()]);
  return [...keys].filter((key) => before.get(key) !== after.get(key));
}

/** What brings the world back to `then`, compared row by row. */
export function changesBack(
  then: WorldMark,
  { world }: DemoStore
): WorldBridgeChange[] {
  const names = new Set([
    ...Object.keys(then.tables),
    ...Object.keys(world.tables),
  ]);
  const rows = [...names]
    .filter((name) => !LEFT_ALONE.has(name))
    .flatMap((table) => {
      const before = then.tables[table] ?? {};
      const now = world.tables[table] ?? {};
      return differing(before, now).map((id): WorldBridgeChange => {
        const row = before[id];
        return row
          ? { kind: 'row', table, op: 'update', id, row }
          : { kind: 'row', table, op: 'remove', id };
      });
    });
  const kv = differing(then.kv, world.kv).map(
    (id): WorldBridgeChange =>
      id in then.kv
        ? { kind: 'kv', op: 'update', id, value: then.kv[id] }
        : { kind: 'kv', op: 'remove', id }
  );
  return [...rows, ...kv];
}

/** The mail drafts among the messages written: the device has a copy of them. */
function draftIds(
  changes: readonly WorldBridgeChange[],
  { world }: DemoStore
): string[] {
  const messages = world.tables[EMAIL_TABLES.messages] ?? {};
  // The table is untyped JSON; its rows are the mail domain's.
  const isDraft = (row: unknown) =>
    (row as EmailMessageRow | undefined)?.isDraft ?? false;
  return changes.flatMap((change) => {
    if (change.kind !== 'row' || change.table !== EMAIL_TABLES.messages) {
      return [];
    }
    const { id, row } = change;
    return isDraft(row) || isDraft(messages[id]) ? [id] : [];
  });
}

const sameMoment = (then: RoomMoment, now: RoomMoment) =>
  then.length === now.length &&
  then.every(({ peer, counter }) =>
    now.some((end) => end.peer === peer && end.counter === counter)
  );

/** Every document as it was: then, or as the page opened it since. */
async function restoreDocuments(
  store: DemoStore,
  { documents }: WorldMark
): Promise<void> {
  const goBack = (room: SyncRoom) => {
    const then = documents.get(room.id) ?? room.opened;
    if (room.initialized && !sameMoment(then, room.at)) room.goBackTo(then);
  };
  (await loadedRooms(store)).forEach(goBack);
}

export async function restoreWorld(
  store: DemoStore,
  then: WorldMark
): Promise<void> {
  await restoreDocuments(store, then);
  const changes = changesBack(then, store);
  if (changes.length === 0) return;
  const [{ refreshAfterRemoteWrites }, { createRemovalRecorder }] =
    await loadRefresh();
  const drafts = draftIds(changes, store);
  const removals = createRemovalRecorder(store);
  for (const change of changes) {
    removals.beforeApply(change);
    applyBridgeChange(store, change);
  }
  await Promise.all(drafts.map(forgetDeviceDraft));
  refreshAfterRemoteWrites(store, changes, removals.take());
}
