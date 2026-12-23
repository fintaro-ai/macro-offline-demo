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
type Rows = { tables: DemoRows; kv: Readonly<DemoWorld['kv']> };

export type WorldMark = Rows & {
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
  const rooms = await loadedRooms(store);
  const documents = new Map(rooms.map((room) => [room.id, room.at]));
  return { ...rowsOf(store), documents };
}

function rowsOf({ world }: DemoStore): Rows {
  const tables = Object.entries(world.tables)
    .filter(([name]) => !LEFT_ALONE.has(name))
    .map(([name, rows]) => [name, { ...rows }]);
  return { tables: Object.fromEntries(tables), kv: { ...world.kv } };
}

/** The keys whose values are not the same in both. */
function differing(then: object, now: object): string[] {
  const before = new Map(Object.entries(then));
  const after = new Map(Object.entries(now));
  const keys = new Set([...before.keys(), ...after.keys()]);
  return [...keys].filter((key) => before.get(key) !== after.get(key));
}

/** What makes `from` into `to`, compared row by row. */
function changesTo(to: Rows, from: Rows): WorldBridgeChange[] {
  const names = new Set([
    ...Object.keys(to.tables),
    ...Object.keys(from.tables),
  ]);
  const rows = [...names]
    .filter((name) => !LEFT_ALONE.has(name))
    .flatMap((table) => {
      const wanted = to.tables[table] ?? {};
      const found = from.tables[table] ?? {};
      return differing(wanted, found).map((id): WorldBridgeChange => {
        const row = wanted[id];
        return row
          ? { kind: 'row', table, op: 'update', id, row }
          : { kind: 'row', table, op: 'remove', id };
      });
    });
  const kv = differing(to.kv, from.kv).map(
    (id): WorldBridgeChange =>
      id in to.kv
        ? { kind: 'kv', op: 'update', id, value: to.kv[id] }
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

/**
 * `given` changes the restored rows further before the app reads any of them:
 * told in between, it would keep what `given` takes away.
 */
export async function restoreWorld(
  store: DemoStore,
  then: WorldMark,
  given?: () => void | Promise<void>
): Promise<void> {
  const [{ refreshAfterRewind }, { soupTypes }] = await loadRefresh();
  const before = rowsOf(store);
  const types = soupTypes(store);
  await restoreDocuments(store, then);
  // Compared only now: rows may have changed while the documents went back.
  const back = changesTo(then, rowsOf(store));
  const drafts = draftIds(back, store);
  for (const change of back) applyBridgeChange(store, change);
  await Promise.all(drafts.map(forgetDeviceDraft));
  try {
    await given?.();
  } finally {
    const changes = changesTo(rowsOf(store), before);
    if (changes.length > 0) refreshAfterRewind(store, changes, types);
  }
}
