/**
 * Keeps the booking simulator's frames and the page around them on one
 * demo world. Each document has its own store (`store/store.ts`), loaded
 * from the same saved world but written separately, so a booking made in a
 * frame would otherwise only show after a reload. While the bridge runs,
 * every store write is posted on a same-origin BroadcastChannel and the
 * other documents apply it without posting it again; then they refresh the
 * scheduling queries and the calendar, as the server's push would.
 *
 * It runs in the frames (`?demo-sim`, from `frame-env.ts`) and in the page
 * once the simulator opens, never in an ordinary tab, so two demo tabs stay
 * independent as before.
 */
import type { DemoStore } from '../store/store';
import type { DemoChange, DemoRow } from '../store/types';

/** The frame parameter that turns the bridge on inside a simulator frame. */
export const SIMULATOR_FRAME_PARAM = 'demo-sim';

type BridgeMessage =
  | {
      kind: 'row';
      origin: string;
      table: string;
      op: DemoChange['op'];
      id: string;
      row?: DemoRow;
    }
  | {
      kind: 'kv';
      origin: string;
      op: DemoChange['op'];
      id: string;
      value?: unknown;
    };

/** Tables that belong to one document only. */
const LOCAL_TABLES = new Set(['session']);

/** How long applied writes gather before the views refresh. */
const REFRESH_DEBOUNCE_MS = 120;

type Bridge = {
  /** Listens to writes another document applied here. */
  onApplied(listener: () => void): () => void;
};

const running = new Map<DemoStore, Bridge>();

function channelName(store: DemoStore): string {
  return `macro-demo-booking:${store.locale}`;
}

function documentId(): string {
  return crypto.randomUUID();
}

function messageFor(
  store: DemoStore,
  origin: string,
  change: DemoChange
): BridgeMessage | undefined {
  if (LOCAL_TABLES.has(change.table)) return undefined;
  if (change.table === 'kv') {
    return {
      kind: 'kv',
      origin,
      op: change.op,
      id: change.id,
      value: change.op === 'remove' ? undefined : store.kv.get(change.id),
    };
  }
  return {
    kind: 'row',
    origin,
    table: change.table,
    op: change.op,
    id: change.id,
    row:
      change.op === 'remove'
        ? undefined
        : store.table<DemoRow>(change.table).get(change.id),
  };
}

function apply(store: DemoStore, message: BridgeMessage): void {
  if (message.kind === 'kv') {
    if (message.op === 'remove') store.kv.delete(message.id);
    // Rows and values cross the channel as structured clones already.
    else store.kv.set(message.id, message.value);
    return;
  }
  const table = store.table<DemoRow>(message.table);
  if (message.op === 'remove' || !message.row) table.remove(message.id);
  else table.upsert(message.row);
}

/**
 * Starts the bridge for this document's store (once); `refresh` runs after
 * writes from another document were applied, debounced.
 */
export function startBookingBridge(
  store: DemoStore,
  refresh: () => void
): Bridge {
  const existing = running.get(store);
  if (existing) return existing;
  const origin = documentId();
  const listeners = new Set<() => void>();
  const bridge: Bridge = {
    onApplied(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  running.set(store, bridge);
  if (typeof BroadcastChannel === 'undefined') return bridge;

  const channel = new BroadcastChannel(channelName(store));
  let applying = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  store.on((change) => {
    if (applying) return;
    const message = messageFor(store, origin, change);
    if (message) channel.postMessage(message);
  });

  channel.onmessage = (event: MessageEvent<BridgeMessage>) => {
    const message = event.data;
    if (!message || message.origin === origin) return;
    applying = true;
    try {
      apply(store, message);
    } catch (error) {
      console.error('[demo] booking bridge could not apply a write', error);
    } finally {
      applying = false;
    }
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      refresh();
      for (const listener of listeners) listener();
    }, REFRESH_DEBOUNCE_MS);
  };
  return bridge;
}

/** Whether this document is a simulator frame. */
export function isSimulatorFrame(): boolean {
  if (typeof window === 'undefined' || window.parent === window) return false;
  return new URLSearchParams(location.search).has(SIMULATOR_FRAME_PARAM);
}
