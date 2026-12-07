import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryPersistence } from '../store/persistence';
import { DemoStore } from '../store/store';
import type { DemoLocale, DemoRow, DemoWorld } from '../store/types';
import {
  applyBridgeChange,
  bridgeChangeFor,
  startWorldBridge,
  WORLD_BRIDGE_DEBOUNCE_MS,
  type WorldBridge,
  type WorldBridgeChange,
} from './world-bridge';

type Row = { id: string; title: string };

function seed(locale: DemoLocale, now: Date): DemoWorld {
  return {
    version: 1,
    locale,
    seededAt: now.toISOString(),
    session: { signedIn: true, userId: 'u1' },
    tables: { tasks: { t1: { id: 't1', title: 'One' } } },
    kv: {},
  };
}

async function loadedStore(): Promise<DemoStore> {
  const store = new DemoStore('en');
  await store.load({
    locale: 'en',
    version: 1,
    seed,
    hooks: [],
    persistence: memoryPersistence(),
  });
  return store;
}

const bridges: WorldBridge[] = [];
afterEach(() => {
  for (const bridge of bridges.splice(0)) bridge.stop();
});

let channelSeq = 0;
function channelName(): string {
  channelSeq += 1;
  return `test-world-bridge-${channelSeq}`;
}

/** Waits for the channel's messages and the bridge's debounce. */
function settle(): Promise<void> {
  return new Promise((resolve) =>
    setTimeout(resolve, WORLD_BRIDGE_DEBOUNCE_MS + 80)
  );
}

describe('bridgeChangeFor', () => {
  it('skips document-only tables and carries rows and values', async () => {
    const store = await loadedStore();
    expect(
      bridgeChangeFor(store, { table: 'session', op: 'update', id: 'session' })
    ).toBeUndefined();
    store.kv.set('a:b', 3);
    expect(
      bridgeChangeFor(store, { table: 'kv', op: 'update', id: 'a:b' })
    ).toEqual({ kind: 'kv', op: 'update', id: 'a:b', value: 3 });
    expect(
      bridgeChangeFor(store, { table: 'tasks', op: 'update', id: 't1' })
    ).toEqual({
      kind: 'row',
      table: 'tasks',
      op: 'update',
      id: 't1',
      row: { id: 't1', title: 'One' },
    });
    expect(
      bridgeChangeFor(store, { table: 'tasks', op: 'remove', id: 't1' })
    ).toMatchObject({ kind: 'row', op: 'remove', row: undefined });
  });
});

describe('applyBridgeChange', () => {
  it('upserts, removes and sets values', async () => {
    const store = await loadedStore();
    const tasks = store.table<Row>('tasks');
    applyBridgeChange(store, {
      kind: 'row',
      table: 'tasks',
      op: 'insert',
      id: 't2',
      row: { id: 't2', title: 'Two' } as DemoRow,
    });
    expect(tasks.get('t2')?.title).toBe('Two');
    applyBridgeChange(store, {
      kind: 'row',
      table: 'tasks',
      op: 'remove',
      id: 't1',
    });
    expect(tasks.get('t1')).toBeUndefined();
    applyBridgeChange(store, { kind: 'kv', op: 'update', id: 'k', value: 1 });
    expect(store.kv.get('k')).toBe(1);
    applyBridgeChange(store, { kind: 'kv', op: 'remove', id: 'k' });
    expect(store.kv.get('k')).toBeUndefined();
  });
});

describe('startWorldBridge', () => {
  it('shares writes between two stores without echo and refreshes once', async () => {
    const channel = channelName();
    const a = await loadedStore();
    const b = await loadedStore();
    const refreshA = vi.fn();
    const refreshB = vi.fn<(changes: readonly WorldBridgeChange[]) => void>();
    const removed: string[] = [];
    bridges.push(startWorldBridge(a, { channel, refresh: refreshA }));
    bridges.push(
      startWorldBridge(b, {
        channel,
        refresh: refreshB,
        beforeApply: (change) => {
          if (change.op === 'remove') removed.push(change.id);
        },
      })
    );
    await settle();

    a.table<Row>('tasks').upsert({ id: 't1', title: 'Done' });
    a.table<Row>('tasks').remove('t1');
    a.table<Row>('tasks').upsert({ id: 't3', title: 'Three' });
    await settle();

    expect(b.table<Row>('tasks').get('t1')).toBeUndefined();
    expect(b.table<Row>('tasks').get('t3')?.title).toBe('Three');
    expect(refreshB).toHaveBeenCalledTimes(1);
    expect(refreshB.mock.calls[0]?.[0].map((change) => change.id)).toEqual([
      't1',
      't1',
      't3',
    ]);
    expect(removed).toEqual(['t1']);
    // b applied the writes without posting them back.
    expect(refreshA).not.toHaveBeenCalled();
  });

  it('returns the running bridge for the same store and channel', async () => {
    const channel = channelName();
    const store = await loadedStore();
    const first = startWorldBridge(store, { channel, refresh: () => {} });
    bridges.push(first);
    expect(startWorldBridge(store, { channel, refresh: () => {} })).toBe(first);
  });

  it('keeps writes that arrive before the store has loaded', async () => {
    const channel = channelName();
    const a = await loadedStore();
    const late = new DemoStore('en');
    const refresh = vi.fn();
    bridges.push(startWorldBridge(a, { channel, refresh: () => {} }));
    bridges.push(startWorldBridge(late, { channel, refresh }));
    await settle();

    a.table<Row>('tasks').upsert({ id: 't9', title: 'Early' });
    await settle();
    await late.load({
      locale: 'en',
      version: 1,
      seed,
      hooks: [],
      persistence: memoryPersistence(),
    });
    await settle();

    expect(late.table<Row>('tasks').get('t9')?.title).toBe('Early');
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
