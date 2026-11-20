import { Telemetry } from '@macro-inc/observability';
import { createRoot } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTabLeaderSignal } from './tab-leader';

type LeadershipOptions = { steal?: boolean } | undefined;

const tabs = vi.hoisted(() => {
  class MockTab extends EventTarget {
    isLeader = false;
    calls: LeadershipOptions[] = [];
    closed = false;
    /** Return value of onLeadership. tab-election stores this and never calls it. */
    api: unknown;
    calledApi = false;
    remoteLeader = false;
    remoteVisible: boolean | undefined = undefined;
    private state: { visible?: boolean } = {};
    private relinquish: () => void = () => {};
    private grantRequest: (() => void) | undefined;
    private failRequest: ((error: unknown) => void) | undefined;

    constructor(readonly name: string) {
      super();
      instances.push(this);
    }

    waitForLeadership = vi.fn(
      (
        onLeadership: (relinquish: () => void) => unknown,
        options?: LeadershipOptions
      ) => {
        this.calls.push(options);
        this.relinquish();

        let mode: 'queued' | 'holding' | 'done' = 'queued';
        let releaseHolding: (() => void) | undefined;
        let releaseAsRelinquish: () => void = () => {};

        return new Promise<boolean>((resolve, reject) => {
          const finish = (error?: unknown) => {
            if (mode === 'done') return;
            mode = 'done';
            this.isLeader = false;
            this.api = null;
            this.grantRequest = undefined;
            this.failRequest = undefined;
            if (this.relinquish === releaseAsRelinquish) {
              this.relinquish = () => {};
            }
            this.dispatchEvent(new Event('leadershipchange'));
            if (error === 'Aborted') resolve(false);
            else if (error !== undefined) reject(error);
            else resolve(true);
          };

          releaseAsRelinquish = () => {
            if (mode === 'queued') finish('Aborted');
            else if (mode === 'holding') releaseHolding?.();
          };
          this.relinquish = releaseAsRelinquish;

          this.grantRequest = () => {
            if (mode !== 'queued') return;
            mode = 'holding';
            this.isLeader = true;
            const returned = onLeadership(() => {
              releaseHolding?.();
            });
            this.api = returned;
            if (typeof returned === 'function') {
              const cleanup = returned as () => void;
              this.api = () => {
                this.calledApi = true;
                cleanup();
              };
            }
            this.dispatchEvent(new Event('leadershipchange'));
            releaseHolding = () => {
              if (mode !== 'holding') return;
              finish();
            };
          };

          this.failRequest = (error: unknown) => {
            if (mode === 'done') return;
            finish(error);
          };
        });
      }
    );

    resolveLeadership() {
      this.grantRequest?.();
    }

    rejectLeadership(error: unknown = new Error('locks unavailable')) {
      this.failRequest?.(error);
    }

    stealLeadership() {
      this.failRequest?.(
        new DOMException('The lock was stolen.', 'AbortError')
      );
    }

    hasLeader() {
      return Promise.resolve(this.isLeader || this.remoteLeader);
    }

    getState() {
      if (!this.isLeader && this.remoteLeader) {
        return { visible: this.remoteVisible };
      }
      return this.state;
    }

    setState(next: { visible?: boolean }) {
      if (!this.isLeader) throw new Error('Only the leader can set state');
      this.state = next;
      this.dispatchEvent(new MessageEvent('state', { data: next }));
    }

    emitLeaderState(visible: boolean) {
      this.remoteLeader = true;
      this.remoteVisible = visible;
      this.dispatchEvent(new MessageEvent('state', { data: { visible } }));
    }

    close() {
      this.closed = true;
      this.relinquish();
      this.isLeader = false;
    }
  }

  const instances: MockTab[] = [];
  return { instances, MockTab };
});

vi.mock('tab-election', () => ({
  Tab: tabs.MockTab,
}));

vi.mock('@macro-inc/observability', () => ({
  Telemetry: { error: vi.fn() },
}));

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state,
  });
}

async function flush() {
  for (let step = 0; step < 5; step += 1) await Promise.resolve();
}

describe('createTabLeaderSignal', () => {
  beforeEach(() => {
    tabs.instances.length = 0;
    setVisibility('visible');
    vi.mocked(Telemetry.error).mockClear();
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: {},
    });
  });

  afterEach(() => {
    setVisibility('visible');
  });

  it('keeps the first tab unless the caller prefers the visible one', async () => {
    let dispose = () => {};
    createRoot((rootDispose) => {
      dispose = rootDispose;
      createTabLeaderSignal('graphql-soup-backfill');
    });
    try {
      const tab = tabs.instances[0];
      expect(tab).toBeDefined();
      if (!tab) return;
      await flush();
      expect(tab.calls).toEqual([undefined]);
    } finally {
      dispose();
    }
  });

  it('stays a follower when election fails and the Locks API exists', async () => {
    let isLeader: () => boolean = () => false;
    let dispose = () => {};
    createRoot((rootDispose) => {
      dispose = rootDispose;
      isLeader = createTabLeaderSignal('graphql-soup-backfill');
    });
    try {
      const tab = tabs.instances[0];
      expect(tab).toBeDefined();
      if (!tab) return;
      tab.rejectLeadership();
      await flush();
      expect(isLeader()).toBe(false);
      expect(Telemetry.error).toHaveBeenCalledOnce();
    } finally {
      dispose();
    }
  });

  it('lets a visible tab take leadership from a background tab', async () => {
    let dispose = () => {};
    createRoot((rootDispose) => {
      dispose = rootDispose;
      createTabLeaderSignal('notification-provider', {
        preferVisibleTab: true,
      });
    });
    try {
      const tab = tabs.instances[0];
      expect(tab).toBeDefined();
      if (!tab) return;
      await flush();
      expect(tab.calls).toEqual([undefined, { steal: true }]);
      expect(tab.name).toBe('notification-provider');
    } finally {
      dispose();
    }
  });

  it('does not steal while this tab is hidden', async () => {
    setVisibility('hidden');
    let dispose = () => {};
    createRoot((rootDispose) => {
      dispose = rootDispose;
      createTabLeaderSignal('notification-provider', {
        preferVisibleTab: true,
      });
    });
    try {
      const tab = tabs.instances[0];
      expect(tab).toBeDefined();
      if (!tab) return;
      await flush();
      expect(tab.calls).toEqual([undefined]);

      setVisibility('visible');
      document.dispatchEvent(new Event('visibilitychange'));
      expect(tab.calls).toEqual([undefined, { steal: true }]);
    } finally {
      dispose();
    }
  });

  it('does not steal again once this tab already leads', async () => {
    let dispose = () => {};
    createRoot((rootDispose) => {
      dispose = rootDispose;
      createTabLeaderSignal('notification-provider', {
        preferVisibleTab: true,
      });
    });
    try {
      const tab = tabs.instances[0];
      expect(tab).toBeDefined();
      if (!tab) return;
      tab.isLeader = true;
      await flush();
      expect(tab.calls).toEqual([undefined]);
    } finally {
      dispose();
    }
  });

  it('does not steal on mount while another visible tab leads', async () => {
    let dispose = () => {};
    createRoot((rootDispose) => {
      dispose = rootDispose;
      createTabLeaderSignal('notification-provider', {
        preferVisibleTab: true,
      });
    });
    try {
      const tab = tabs.instances[0];
      expect(tab).toBeDefined();
      if (!tab) return;
      tab.remoteLeader = true;
      tab.remoteVisible = true;
      await flush();
      expect(tab.calls).toEqual([undefined]);

      tab.emitLeaderState(false);
      expect(tab.calls).toEqual([undefined, { steal: true }]);
    } finally {
      dispose();
    }
  });

  it('steals on mount when the current leader is hidden', async () => {
    let dispose = () => {};
    createRoot((rootDispose) => {
      dispose = rootDispose;
      createTabLeaderSignal('notification-provider', {
        preferVisibleTab: true,
      });
    });
    try {
      const tab = tabs.instances[0];
      expect(tab).toBeDefined();
      if (!tab) return;
      tab.remoteLeader = true;
      tab.remoteVisible = false;
      await flush();
      expect(tab.calls).toEqual([undefined, { steal: true }]);
    } finally {
      dispose();
    }
  });

  it('drops leadership when the lock is stolen and queues again', async () => {
    let isLeader: () => boolean = () => false;
    let dispose = () => {};
    createRoot((rootDispose) => {
      dispose = rootDispose;
      isLeader = createTabLeaderSignal('notification-provider', {
        preferVisibleTab: true,
      });
    });
    try {
      const tab = tabs.instances[0];
      expect(tab).toBeDefined();
      if (!tab) return;
      await flush();
      tab.resolveLeadership();
      expect(isLeader()).toBe(true);
      expect(tab.calledApi).toBe(false);

      tab.stealLeadership();
      expect(isLeader()).toBe(false);
      await flush();
      expect(Telemetry.error).not.toHaveBeenCalled();
      expect(tab.calledApi).toBe(false);
      expect(tab.calls).toEqual([undefined, { steal: true }, undefined]);

      tab.resolveLeadership();
      expect(isLeader()).toBe(true);
    } finally {
      dispose();
    }
  });

  it('requeues a stolen first-come leader without logging', async () => {
    let isLeader: () => boolean = () => false;
    let dispose = () => {};
    createRoot((rootDispose) => {
      dispose = rootDispose;
      isLeader = createTabLeaderSignal('graphql-soup-backfill');
    });
    try {
      const tab = tabs.instances[0];
      expect(tab).toBeDefined();
      if (!tab) return;
      tab.resolveLeadership();
      expect(isLeader()).toBe(true);
      tab.stealLeadership();
      await flush();
      expect(isLeader()).toBe(false);
      expect(Telemetry.error).not.toHaveBeenCalled();
      expect(tab.calls).toEqual([undefined, undefined]);
      tab.resolveLeadership();
      expect(isLeader()).toBe(true);
    } finally {
      dispose();
    }
  });

  it('does not queue again after dispose', async () => {
    let dispose = () => {};
    createRoot((rootDispose) => {
      dispose = rootDispose;
      createTabLeaderSignal('notification-provider', {
        preferVisibleTab: true,
      });
    });
    const tab = tabs.instances[0];
    expect(tab).toBeDefined();
    if (!tab) return;
    await flush();
    tab.resolveLeadership();
    const calls = tab.calls.length;
    tab.stealLeadership();
    dispose();
    await flush();
    expect(tab.calls).toHaveLength(calls);
    expect(tab.closed).toBe(true);
  });

  it('leads locally when the Locks API is missing', async () => {
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: undefined,
    });
    let isLeader: () => boolean = () => false;
    let dispose = () => {};
    createRoot((rootDispose) => {
      dispose = rootDispose;
      isLeader = createTabLeaderSignal('notification-provider', {
        preferVisibleTab: true,
      });
    });
    try {
      const tab = tabs.instances[0];
      expect(tab).toBeDefined();
      if (!tab) return;
      tab.rejectLeadership();
      await flush();
      expect(isLeader()).toBe(true);
      expect(Telemetry.error).not.toHaveBeenCalled();
    } finally {
      dispose();
    }
  });
});
