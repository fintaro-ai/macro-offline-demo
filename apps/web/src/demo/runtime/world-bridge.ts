/**
 * Keeps several documents of one origin on one demo world. Each document
 * has its own store (`store/store.ts`), loaded from the same saved world but
 * written separately and saved whole (the last writer wins), so a write made
 * in one document would otherwise only show in another after a reload and
 * could be lost when the other saves. While a bridge runs, every store write
 * is posted on a same-origin BroadcastChannel and the other documents on the
 * same channel apply it without posting it again; then they refresh their
 * views, as the server's push would.
 *
 * Used by the booking simulator (`booking/bridge.ts`), the UI kit variants
 * (`variants/frame-env.ts`) and a form's builder with the respond tab it
 * opens (`handlers/tasks-projects-databases/forms-bridge.ts`). A bridge only
 * runs where one of them starts it, never in other tabs, so unrelated demo
 * tabs stay independent.
 *
 * A bridge may start before the store has loaded (a frame opens its channel
 * as early as it can): writes from other documents wait until `store.ready`
 * and are applied after the saved world, because they are newer.
 */
import type { DemoStore } from '../store/store';
import type { DemoChange, DemoRow } from '../store/types';

/** One write as it crosses the channel. */
export type WorldBridgeChange =
  | {
      kind: 'row';
      table: string;
      op: DemoChange['op'];
      id: string;
      row?: DemoRow;
    }
  | {
      kind: 'kv';
      op: DemoChange['op'];
      id: string;
      value?: unknown;
    };

type BridgeMessage = WorldBridgeChange & { origin: string };

export type WorldBridgeOptions = {
  /** The channel name; documents on the same name share their writes. */
  channel: string;
  /**
   * Runs after writes from another document were applied, debounced, with
   * the writes in the order they arrived.
   */
  refresh: (changes: readonly WorldBridgeChange[]) => void;
  /** Runs just before a write from another document is applied. */
  beforeApply?: (change: WorldBridgeChange) => void;
};

export type WorldBridge = {
  /** Listens to writes another document applied here. */
  onApplied(listener: () => void): () => void;
  /** Closes the channel; later writes stay in this document. */
  stop(): void;
};

/** Tables that belong to one document only. */
const LOCAL_TABLES = new Set(['session']);

/** How long applied writes gather before the views refresh. */
export const WORLD_BRIDGE_DEBOUNCE_MS = 120;

const running = new Map<string, WorldBridge>();
const storeIds = new WeakMap<DemoStore, string>();

/**
 * Writes this document applies from any bridge: no bridge posts them again,
 * so two bridges in one document never send a write back and forth.
 */
let applyingDepth = 0;

function storeId(store: DemoStore): string {
  let id = storeIds.get(store);
  if (!id) {
    id = crypto.randomUUID();
    storeIds.set(store, id);
  }
  return id;
}

/** The message for a local write, or undefined for a document-only table. */
export function bridgeChangeFor(
  store: DemoStore,
  change: DemoChange
): WorldBridgeChange | undefined {
  if (LOCAL_TABLES.has(change.table)) return undefined;
  if (change.table === 'kv') {
    return {
      kind: 'kv',
      op: change.op,
      id: change.id,
      value: change.op === 'remove' ? undefined : store.kv.get(change.id),
    };
  }
  return {
    kind: 'row',
    table: change.table,
    op: change.op,
    id: change.id,
    row:
      change.op === 'remove'
        ? undefined
        : store.table<DemoRow>(change.table).get(change.id),
  };
}

/** Applies a write from another document to this document's store. */
export function applyBridgeChange(
  store: DemoStore,
  change: WorldBridgeChange
): void {
  if (change.kind === 'kv') {
    if (change.op === 'remove') store.kv.delete(change.id);
    // Rows and values cross the channel as structured clones already.
    else store.kv.set(change.id, change.value);
    return;
  }
  const table = store.table<DemoRow>(change.table);
  if (change.op === 'remove' || !change.row) table.remove(change.id);
  else table.upsert(change.row);
}

/**
 * Starts the bridge for this document's store on `options.channel` (once
 * per store and channel; a second call returns the running bridge).
 */
export function startWorldBridge(
  store: DemoStore,
  options: WorldBridgeOptions
): WorldBridge {
  const key = `${storeId(store)}:${options.channel}`;
  const existing = running.get(key);
  if (existing) return existing;

  const origin = crypto.randomUUID();
  const listeners = new Set<() => void>();
  let channel: BroadcastChannel | undefined;
  let unsubscribe: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let loaded = false;
  let stopped = false;
  /** Writes that arrived before the store loaded, then before the refresh. */
  const waiting: WorldBridgeChange[] = [];
  const applied: WorldBridgeChange[] = [];

  const bridge: WorldBridge = {
    onApplied(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      running.delete(key);
      unsubscribe?.();
      channel?.close();
      if (timer !== undefined) clearTimeout(timer);
    },
  };
  running.set(key, bridge);
  if (typeof BroadcastChannel === 'undefined') return bridge;
  channel = new BroadcastChannel(options.channel);

  const scheduleRefresh = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      if (stopped) return;
      const changes = applied.splice(0);
      options.refresh(changes);
      for (const listener of listeners) listener();
    }, WORLD_BRIDGE_DEBOUNCE_MS);
  };

  const applyNow = (change: WorldBridgeChange) => {
    applyingDepth += 1;
    try {
      options.beforeApply?.(change);
      applyBridgeChange(store, change);
      applied.push(change);
    } catch (error) {
      console.error('[demo] world bridge could not apply a write', error);
    } finally {
      applyingDepth -= 1;
    }
  };

  channel.onmessage = (event: MessageEvent<BridgeMessage>) => {
    const message = event.data;
    if (!message || message.origin === origin || stopped) return;
    const { origin: _origin, ...change } = message;
    if (!loaded) {
      waiting.push(change);
      return;
    }
    applyNow(change);
    scheduleRefresh();
  };

  const listen = () => {
    if (stopped) return;
    unsubscribe = store.on((change) => {
      if (applyingDepth > 0 || stopped) return;
      const message = bridgeChangeFor(store, change);
      if (message) channel?.postMessage({ ...message, origin });
    });
    loaded = true;
    if (waiting.length === 0) return;
    for (const change of waiting.splice(0)) applyNow(change);
    scheduleRefresh();
  };

  const whenLoaded = async () => {
    try {
      await store.ready;
    } catch {
      bridge.stop();
      return;
    }
    listen();
  };
  whenLoaded().catch((error: unknown) =>
    console.error('[demo] world bridge could not start', error)
  );
  return bridge;
}
