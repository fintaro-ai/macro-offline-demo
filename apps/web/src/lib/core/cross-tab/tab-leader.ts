import { Telemetry } from '@macro-inc/observability';
import { type Accessor, createSignal, onCleanup } from 'solid-js';
import { Tab } from 'tab-election';

export type TabLeaderOptions = {
  /**
   * The visible tab takes this lock from a background leader. Without the
   * Locks API this tab leads, so one embedded view still notifies. Several
   * tabs without locks can each show a popup. Off by default: calendar and
   * soup backfill keep the first tab that won the lock.
   */
  preferVisibleTab?: boolean;
};

type LeaderState = {
  visible?: boolean;
};

/**
 * Long-lived cross-tab leader election, backed by `tab-election` (Web Locks
 * API + BroadcastChannel). At most one tab per `namespace` is leader at a
 * time, and leadership fails over automatically when the leader tab closes
 * or crashes.
 *
 * The default is first-come. It cannot rank candidates or displace a live
 * leader, and it requires the Locks API. An election that needs either
 * property for something other than notification popups builds its own
 * protocol (`features/channel/Call/ring-coordination.ts`).
 *
 * tab-election 4.6.2 stores the `onLeadership` return value as `_api` and
 * never calls it. `waitForLeadership` clears `tab.isLeader` in a `finally`
 * and emits `leadershipchange`. A stolen holder rejects with `AbortError`
 * and drops out of the lock queue, so the signal joins again without steal.
 */
export const createTabLeaderSignal = (
  namespace: string,
  options?: TabLeaderOptions
): Accessor<boolean> => {
  const [isLeader, setIsLeader] = createSignal<boolean>(false);
  const tab = new Tab(namespace);
  const preferVisibleTab = options?.preferVisibleTab === true;
  let disposed = false;
  let requestGeneration = 0;

  const locksMissing = () =>
    typeof navigator === 'undefined' || navigator.locks == null;

  const syncFromTab = () => {
    if (disposed) return;
    setIsLeader(tab.isLeader);
  };
  tab.addEventListener('leadershipchange', syncFromTab);

  const publishVisibility = () => {
    if (disposed || !tab.isLeader) return;
    try {
      tab.setState({ visible: document.visibilityState === 'visible' });
    } catch {
      // setState throws once this tab is no longer the leader.
    }
  };

  const lead = (steal: boolean) => {
    if (disposed) return;
    const generation = ++requestGeneration;
    tab
      .waitForLeadership(
        () => {
          publishVisibility();
        },
        steal ? { steal: true } : undefined
      )
      .catch((error: unknown) => {
        if (disposed || generation !== requestGeneration) return;
        // Queued requests abort with the string 'Aborted' and resolve
        // false. Ignore that reason if it ever arrives as a rejection.
        if (error === 'Aborted') return;
        if (isLockStolen(error)) {
          lead(false);
          return;
        }
        if (preferVisibleTab && locksMissing()) {
          setIsLeader(true);
          return;
        }
        Telemetry.error(error, { surface: 'tab-leader', namespace });
      });
  };

  const leaderVisibility = (): boolean | undefined => {
    const state = tab.getState() as LeaderState;
    return typeof state?.visible === 'boolean' ? state.visible : undefined;
  };

  const stealIfVisible = () => {
    if (disposed || document.visibilityState !== 'visible') return;
    if (tab.isLeader) return;
    lead(true);
  };

  const onLeaderState = () => {
    if (leaderVisibility() === false) stealIfVisible();
  };

  const onVisibilityChange = () => {
    if (document.visibilityState !== 'visible') {
      publishVisibility();
      return;
    }
    if (tab.isLeader) {
      publishVisibility();
      return;
    }
    stealIfVisible();
  };

  // Mount must not steal from a leader that is already visible, or two
  // visible windows trade the lock. A hidden leader still loses it. A
  // visibility change is an explicit reveal and may steal.
  const maybeStealOnMount = () => {
    if (disposed || document.visibilityState !== 'visible' || tab.isLeader) {
      return;
    }
    void tab.hasLeader().then((exists) => {
      if (disposed || document.visibilityState !== 'visible' || tab.isLeader) {
        return;
      }
      if (!exists || leaderVisibility() === false) lead(true);
    });
  };

  lead(false);
  if (preferVisibleTab) {
    tab.addEventListener('state', onLeaderState);
    document.addEventListener('visibilitychange', onVisibilityChange);
    queueMicrotask(maybeStealOnMount);
  }

  onCleanup(() => {
    disposed = true;
    setIsLeader(false);
    tab.removeEventListener('state', onLeaderState);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    tab.removeEventListener('leadershipchange', syncFromTab);
    tab.close();
  });

  return isLeader;
};

const isLockStolen = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) return false;
  return 'name' in error && error.name === 'AbortError';
};
