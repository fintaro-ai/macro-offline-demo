import { createRoot } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTabLeaderSignal } from './tab-leader';

/**
 * Runs the real `tab-election` Tab against an in-memory Web Locks manager and
 * BroadcastChannel. `tab-leader.test.ts` mocks Tab, so it can only prove that
 * this module follows the Tab contract it assumes. These tests check the
 * invariant that matters: with several tabs, exactly one leads once the
 * election settles, and a tab that loses the lock queues again.
 */

vi.mock('@macro-inc/observability', () => ({
  Telemetry: { error: vi.fn() },
}));

type LockOptions = {
  steal?: boolean;
  signal?: AbortSignal;
  ifAvailable?: boolean;
};

type Holder = {
  release: () => void;
  stolen: (error: unknown) => void;
};

type Waiter = {
  grant: () => void;
  options: LockOptions;
  cancel: (reason: unknown) => void;
};

/** The parts of navigator.locks that tab-election uses, with spec semantics. */
class FakeLockManager {
  private holders = new Map<string, Holder>();
  private queues = new Map<string, Waiter[]>();

  request(
    name: string,
    optionsOrCallback: LockOptions | ((lock: unknown) => unknown),
    maybeCallback?: (lock: unknown) => unknown
  ): Promise<unknown> {
    const options =
      typeof optionsOrCallback === 'function' ? {} : optionsOrCallback;
    const callback =
      typeof optionsOrCallback === 'function'
        ? optionsOrCallback
        : (maybeCallback as (lock: unknown) => unknown);

    return new Promise((resolve, reject) => {
      const run = () => {
        let settled = false;
        const finish = (settle: () => void) => {
          if (settled) return;
          settled = true;
          if (this.holders.get(name) === holder) this.holders.delete(name);
          settle();
          this.drain(name);
        };
        const holder: Holder = {
          release: () => undefined,
          // A stolen holder's request rejects while its callback keeps running.
          stolen: (error) => {
            if (settled) return;
            settled = true;
            reject(error);
          },
        };
        this.holders.set(name, holder);
        // The spec runs the callback in a later task, after the promise
        // reactions of any request that was just aborted or stolen.
        setTimeout(() => {
          Promise.resolve()
            .then(() => callback({ name }))
            .then(
              (value) => finish(() => resolve(value)),
              (error) => finish(() => reject(error))
            );
        }, 0);
      };

      if (options.ifAvailable) {
        if (this.holders.has(name)) {
          Promise.resolve()
            .then(() => callback(null))
            .then(resolve, reject);
        } else run();
        return;
      }
      if (options.steal) {
        const current = this.holders.get(name);
        this.holders.delete(name);
        current?.stolen(new DOMException('The lock was stolen.', 'AbortError'));
        run();
        return;
      }
      if (!this.holders.has(name)) {
        run();
        return;
      }
      const waiter: Waiter = {
        options,
        grant: run,
        cancel: (reason) => reject(reason),
      };
      const queue = this.queues.get(name) ?? [];
      queue.push(waiter);
      this.queues.set(name, queue);
      options.signal?.addEventListener('abort', () => {
        const index = queue.indexOf(waiter);
        if (index === -1) return;
        queue.splice(index, 1);
        waiter.cancel(options.signal?.reason);
      });
    });
  }

  private drain(name: string) {
    if (this.holders.has(name)) return;
    this.queues.get(name)?.shift()?.grant();
  }
}

class FakeBroadcastChannel {
  static channels = new Map<string, Set<FakeBroadcastChannel>>();
  onmessage: ((event: MessageEvent) => void) | null = null;

  constructor(readonly name: string) {
    const peers = FakeBroadcastChannel.channels.get(name) ?? new Set();
    peers.add(this);
    FakeBroadcastChannel.channels.set(name, peers);
  }

  postMessage(data: unknown) {
    const cloned = structuredClone(data);
    for (const peer of FakeBroadcastChannel.channels.get(this.name) ?? []) {
      if (peer === this) continue;
      queueMicrotask(() =>
        peer.onmessage?.(new MessageEvent('message', { data: cloned }))
      );
    }
  }

  close() {
    FakeBroadcastChannel.channels.get(this.name)?.delete(this);
  }
}

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state,
  });
}

async function settle() {
  for (let step = 0; step < 40; step += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

type TabHandle = {
  isLeader: () => boolean;
  dispose: () => void;
  /** Fire this tab's own visibilitychange handler, as its renderer would. */
  show: () => void;
  hide: () => void;
};

function mountTab(
  namespace: string,
  options?: { preferVisibleTab?: boolean }
): TabHandle {
  let isLeader: () => boolean = () => false;
  let dispose = () => {};
  // Every tab here shares one `document`. Capture this tab's listener so a
  // test can reveal one tab without waking all the others in the same tick.
  const captured: EventListener[] = [];
  const addEventListener = document.addEventListener.bind(document);
  const spy = vi
    .spyOn(document, 'addEventListener')
    .mockImplementation((type, listener, opts) => {
      if (type === 'visibilitychange' && typeof listener === 'function') {
        captured.push(listener as EventListener);
        return;
      }
      addEventListener(type, listener, opts);
    });
  try {
    createRoot((rootDispose) => {
      dispose = rootDispose;
      isLeader = createTabLeaderSignal(namespace, options);
    });
  } finally {
    spy.mockRestore();
  }
  const fire = (state: DocumentVisibilityState) => {
    setVisibility(state);
    for (const listener of captured) listener(new Event('visibilitychange'));
  };
  return {
    isLeader: () => isLeader(),
    dispose,
    show: () => fire('visible'),
    hide: () => fire('hidden'),
  };
}

const leaders = (tabs: TabHandle[]) =>
  tabs.filter((tab) => tab.isLeader()).length;

describe('createTabLeaderSignal against tab-election', () => {
  const mounted: TabHandle[] = [];
  const mount = (...args: Parameters<typeof mountTab>) => {
    const tab = mountTab(...args);
    mounted.push(tab);
    return tab;
  };

  beforeEach(() => {
    FakeBroadcastChannel.channels.clear();
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: new FakeLockManager(),
    });
    setVisibility('visible');
  });

  afterEach(() => {
    for (const tab of mounted.splice(0)) tab.dispose();
    vi.unstubAllGlobals();
    setVisibility('visible');
  });

  it('first-come: one leader, and the next tab takes over when it closes', async () => {
    const a = mount('election-first-come');
    await settle();
    const b = mount('election-first-come');
    const c = mount('election-first-come');
    await settle();
    expect([a, b, c].map((tab) => tab.isLeader())).toEqual([
      true,
      false,
      false,
    ]);

    a.dispose();
    await settle();
    expect(leaders([b, c])).toBe(1);
  });

  it('visible tab takes the lock from a hidden leader: never two leaders, loser requeues', async () => {
    setVisibility('hidden');
    const a = mount('election-visible', { preferVisibleTab: true });
    await settle();
    const b = mount('election-visible', { preferVisibleTab: true });
    await settle();
    expect(a.isLeader()).toBe(true);
    expect(leaders([a, b])).toBe(1);

    // B is revealed: it steals. A's stolen request rejects with AbortError.
    b.show();
    await settle();
    expect(b.isLeader()).toBe(true);
    expect(a.isLeader()).toBe(false);
    expect(leaders([a, b])).toBe(1);

    // The loser must be back in the queue: closing the new leader hands the
    // lock to it. A tab that stayed out of the queue would leave no leader.
    b.dispose();
    await settle();
    expect(a.isLeader()).toBe(true);
  });

  it('hands the lock to whichever tab is revealed, one leader at every step', async () => {
    setVisibility('hidden');
    const a = mount('election-flip', { preferVisibleTab: true });
    const b = mount('election-flip', { preferVisibleTab: true });
    const c = mount('election-flip', { preferVisibleTab: true });
    const all = [a, b, c];
    await settle();
    expect(leaders(all)).toBe(1);

    for (const tab of [b, c, a, c, b, a]) {
      tab.show();
      await settle();
      expect(leaders(all)).toBe(1);
      expect(tab.isLeader()).toBe(true);
      tab.hide();
      await settle();
      expect(leaders(all)).toBe(1);
    }

    // Whoever leads can disappear and the others still elect exactly one.
    const leader = all.find((tab) => tab.isLeader());
    leader?.dispose();
    await settle();
    expect(leaders(all.filter((tab) => tab !== leader))).toBe(1);
  });

  it('does not trade the lock between two tabs that are both visible', async () => {
    const a = mount('election-both-visible', { preferVisibleTab: true });
    await settle();
    // Mounting visible next to a visible leader must not steal.
    const b = mount('election-both-visible', { preferVisibleTab: true });
    await settle();
    expect([a.isLeader(), b.isLeader()]).toEqual([true, false]);
  });
});
