import { Telemetry } from '@macro-inc/observability';
import { createRoot } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTabLeaderSignal } from './tab-leader';

type LeadershipOptions = { steal?: boolean } | undefined;

const tabs = vi.hoisted(() => {
  class MockTab {
    isLeader = false;
    calls: LeadershipOptions[] = [];
    closed = false;
    private settle: ((mode: 'grant' | 'reject') => void) | undefined;

    constructor(readonly name: string) {
      instances.push(this);
    }

    waitForLeadership = vi.fn(
      (
        onLeadership: (relinquish: () => void) => void,
        options?: LeadershipOptions
      ) => {
        this.calls.push(options);
        return new Promise<boolean>((resolve, reject) => {
          this.settle = (mode) => {
            if (mode === 'reject') {
              reject(new Error('locks unavailable'));
              return;
            }
            this.isLeader = true;
            onLeadership(() => {
              this.isLeader = false;
            });
            resolve(true);
          };
        });
      }
    );

    resolveLeadership() {
      this.settle?.('grant');
    }

    rejectLeadership() {
      this.settle?.('reject');
    }

    close() {
      this.closed = true;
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
      await Promise.resolve();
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
      await Promise.resolve();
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
      await Promise.resolve();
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
      await Promise.resolve();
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
      await Promise.resolve();
      expect(tab.calls).toEqual([undefined]);
    } finally {
      dispose();
    }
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
      await Promise.resolve();
      await Promise.resolve();
      expect(isLeader()).toBe(true);
      expect(Telemetry.error).not.toHaveBeenCalled();
    } finally {
      dispose();
    }
  });
});
