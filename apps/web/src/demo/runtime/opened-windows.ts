/**
 * Tells demo domains that this page sent another window or tab to a page of
 * the demo (`window.open`, or a tab opened empty and pointed later), with
 * the URL it lands on. A domain whose flow continues in that tab (a form's
 * Preview and respond page, `handlers/tasks-projects-databases/forms-bridge.ts`)
 * can then keep the two documents on one world.
 */
type OpenedWindowListener = (url: string) => void;

const listeners = new Set<OpenedWindowListener>();

/** Listens to demo pages this page opens in another window. */
export function onDemoWindowOpened(listener: OpenedWindowListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Called by the network guard (`network.ts`) for each such window. */
export function announceDemoWindow(url: string): void {
  for (const listener of listeners) {
    try {
      listener(url);
    } catch (error) {
      console.error('[demo] opened-window listener failed', error);
    }
  }
}
