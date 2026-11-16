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
 */
export const createTabLeaderSignal = (
  namespace: string,
  options?: TabLeaderOptions
): Accessor<boolean> => {
  const [isLeader, setIsLeader] = createSignal<boolean>(false);
  const tab = new Tab(namespace);
  const preferVisibleTab = options?.preferVisibleTab === true;

  const locksMissing = () =>
    typeof navigator === 'undefined' || navigator.locks == null;

  const lead = (steal: boolean) => {
    tab
      .waitForLeadership(
        () => {
          setIsLeader(true);
          return () => {
            setIsLeader(false);
          };
        },
        steal ? { steal: true } : undefined
      )
      .catch((error: unknown) => {
        // A webview without Web Locks would otherwise never show a popup.
        if (preferVisibleTab && locksMissing()) {
          setIsLeader(true);
          return;
        }
        Telemetry.error(error, { surface: 'tab-leader', namespace });
      });
  };

  lead(false);
  if (preferVisibleTab) {
    const takeVisibleLeadership = () => {
      if (document.visibilityState !== 'visible') return;
      if (tab.isLeader) return;
      lead(true);
    };
    document.addEventListener('visibilitychange', takeVisibleLeadership);
    queueMicrotask(takeVisibleLeadership);
    onCleanup(() => {
      document.removeEventListener('visibilitychange', takeVisibleLeadership);
    });
  }

  onCleanup(() => {
    tab.close();
  });

  return isLeader;
};
