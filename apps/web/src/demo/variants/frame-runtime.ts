/**
 * A variant's live frame once its world has loaded: it follows the route the
 * page around it picks (`macro:demo-variant-route`), opened as a click on a
 * link would, in place of its history entry; it reports the route it shows
 * (`macro:demo-variant-location`), so the page can name the window after it;
 * and it says when its first view has drawn (`VARIANT_PAINTED`) and when it
 * has settled (`FRAME_READY`, `frame-readiness.ts`). Messages from anything
 * but the page around the frame, or from another origin, are ignored.
 *
 * A floating frame (`demoFrameFloating`) shows several windows in one
 * address, so it leaves both to the windows: `FrameNavBridge` opens a route
 * in the window in front, and `FloatingSplits` reports that window's route.
 */

import { openRouteInPlace } from '../booking/frame-path';
import { ownOrigin } from '../booking/frame-ready';
import { demoFrameFloating } from '../mode';
import { VARIANT_LOCATION, VARIANT_ROUTE } from './frame-messages';
import { announceVariantFrame } from './frame-readiness';

const LOCATION_POLL_MS = 400;

/** Whether a message's origin is this document's own. */
export function sameOrigin(origin: string): boolean {
  return origin === window.location.origin || ownOrigin() === '*';
}

function followRoutes(): void {
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || !sameOrigin(event.origin)) return;
    const data = event.data as { type?: unknown; path?: unknown } | null;
    if (data?.type !== VARIANT_ROUTE || typeof data.path !== 'string') return;
    if (!data.path.startsWith('/')) return;
    openRouteInPlace(data.path);
  });
}

function reportLocation(): void {
  let last = '';
  const report = () => {
    const path = window.location.hash.slice(1) || '/';
    if (path === last) return;
    last = path;
    window.parent.postMessage({ type: VARIANT_LOCATION, path }, ownOrigin());
  };
  report();
  window.addEventListener('hashchange', report);
  setInterval(report, LOCATION_POLL_MS);
}

export function startVariantFrameRuntime(): void {
  if (window.parent === window) return;
  if (!demoFrameFloating()) {
    followRoutes();
    reportLocation();
  }
  announceVariantFrame();
}
