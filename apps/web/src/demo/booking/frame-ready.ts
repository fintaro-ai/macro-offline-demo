/**
 * Lets the booking simulator load its frames one after the other. Three
 * copies of the app loading at once, next to the page's own files, ask for
 * more than a browser allows one page (it fails the requests with
 * "insufficient resources" and the frames stay empty). So the page waits
 * until its own files have arrived, and each frame tells it when it has
 * loaded before the next one starts.
 *
 * A frame counts as loaded once it shows something, the demo backend has
 * answered and gone quiet, and no file has arrived for a moment.
 */
import { demoActivity } from '../runtime/activity';
import { detach } from '../runtime/timing';

/** The message a loaded simulator frame posts to the page around it. */
export const FRAME_READY = 'macro:demo-frame-ready';

/** The origin to post to: a demo opened as a file has none to name. */
export function ownOrigin(): string {
  return window.location.origin === 'null' ? '*' : window.location.origin;
}

const POLL_MS = 250;
/** No file for this long means the document's code has arrived. */
const QUIET_MS = 1200;
/** A frame that never settles stops holding the others back. */
const FRAME_LIMIT_MS = 60_000;
/** The page around the frames waits at most this long for its own files. */
const PAGE_LIMIT_MS = 20_000;

/**
 * Resolves once `settled()` holds and no file has arrived for `QUIET_MS`,
 * or after `limitMs`.
 */
function whenFilesArrived(
  settled: () => boolean,
  limitMs: number
): Promise<void> {
  return new Promise((resolve) => {
    const started = performance.now();
    let lastFile = started;
    const observer =
      typeof PerformanceObserver === 'undefined'
        ? undefined
        : new PerformanceObserver(() => {
            lastFile = performance.now();
          });
    observer?.observe({ type: 'resource', buffered: false });

    const check = () => {
      const now = performance.now();
      const arrived = settled() && now - lastFile >= QUIET_MS;
      if (!arrived && now - started < limitMs) {
        setTimeout(check, POLL_MS);
        return;
      }
      observer?.disconnect();
      resolve();
    };
    setTimeout(check, POLL_MS);
  });
}

/** Resolves when the page around the frames has its own files. */
export function whenSimulatorPageLoaded(): Promise<void> {
  return whenFilesArrived(() => demoActivity().inFlight === 0, PAGE_LIMIT_MS);
}

function frameShowsBookingPage(): boolean {
  const text = document.body?.innerText ?? '';
  const activity = demoActivity();
  return (
    text.trim().length > 0 && activity.answered > 0 && activity.inFlight === 0
  );
}

async function announceWhenLoaded(): Promise<void> {
  await whenFilesArrived(frameShowsBookingPage, FRAME_LIMIT_MS);
  window.parent.postMessage({ type: FRAME_READY }, ownOrigin());
}

/** Posts `FRAME_READY` to the page around this frame once it has loaded. */
export function announceSimulatorFrameReady(): void {
  if (typeof window === 'undefined' || window.parent === window) return;
  detach(announceWhenLoaded(), 'booking simulator frame ready');
}
