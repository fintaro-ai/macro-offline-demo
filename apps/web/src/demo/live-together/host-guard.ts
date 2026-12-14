/**
 * A host link's page loads its lazy chunks from the private host
 * (`live-host.mjs`). Once the host stops, the next chunk fails, and the app's
 * usual recovery (`recoverFromFailedLoad` in `index.tsx`) reloads into a page
 * nobody serves any more: the browser's error page, with the session and its
 * lost notice gone.
 *
 * Once this tab has seen a host session, a failed chunk first asks whether the
 * page's origin still answers. If it does, the app's recovery runs as always;
 * if not, the tab stays where it is and says so calmly, once per burst of
 * failed chunks. Every other page keeps the app's behaviour: the guard is
 * installed only by a host session.
 */
import { fireAndForget } from '@core/util/fireAndForget';
import { recoverFromFailedLoad } from '@core/util/reloadForNewerBuild';
import { ResultAsync } from 'neverthrow';
import { takeFailedLoads } from './failed-load';

/** How long the origin may take to answer before it counts as gone. */
const PROBE_MS = 4000;
/** One notice per burst of failed chunks: about as long as it stays on screen. */
const NOTICE_GAP_MS = 8000;

export type HostGuardDeps = {
  /** Whether the page's origin still answers. */
  reachable: () => Promise<boolean>;
  /** The app's own recovery, for an origin that still answers. */
  recover: () => void;
  /** Says the host is gone; at most once every few seconds. */
  unreachable: () => void;
};

/** A HEAD request for this page, without the cache. */
export async function pageReachable(timeoutMs = PROBE_MS): Promise<boolean> {
  // Any answer counts, even an error status: only a refused or silent origin
  // is gone. This is the page's own origin, not a service client (FE-41).
  const answer = await ResultAsync.fromPromise(
    fetch(location.href.split('#')[0], {
      method: 'HEAD',
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    }),
    () => undefined
  );
  return answer.isOk();
}

const DEFAULT_DEPS: Omit<HostGuardDeps, 'unreachable'> = {
  reachable: () => pageReachable(),
  recover: () => recoverFromFailedLoad(),
};

/**
 * Takes over `vite:preloadError` for this tab, through the seat the demo
 * installer put in front of the app's listener (`failed-load.ts`); a burst of
 * failed chunks shares one check of the origin.
 */
export function installHostGuard(
  deps: Pick<HostGuardDeps, 'unreachable'> & Partial<HostGuardDeps>
): () => void {
  const { reachable, recover, unreachable } = { ...DEFAULT_DEPS, ...deps };
  let checking = false;
  let toldAt = Number.NEGATIVE_INFINITY;
  const check = async () => {
    checking = true;
    let up: boolean;
    try {
      up = await reachable();
    } finally {
      // A probe that throws must not leave every later failed chunk swallowed.
      checking = false;
    }
    if (up) {
      recover();
      return;
    }
    if (Date.now() - toldAt < NOTICE_GAP_MS) return;
    toldAt = Date.now();
    unreachable();
  };
  return takeFailedLoads(() => {
    if (!checking) fireAndForget(check(), 'live-together-host-guard');
  });
}
