/**
 * Sends a loaded booking simulator frame to another booking link, colour
 * scheme or guest zone. The page around the frames posts its choice, and the
 * frame follows a new path as a click on a link would: through the app's
 * router, in place of its history entry. A new scheme switches the theme in
 * place; a new zone opens the booking page again, as a guest in that zone
 * would open the link, because its views read the zone when they open.
 *
 * Changing the frame's address from outside would add an entry to the
 * history the frames share with the page, which the app's router answers by
 * going back (see `frame-env.ts`).
 */
import { schedulingKeys } from '@app/features/scheduling/queries/keys';
import { queryClient } from '@app/lib/queries/client';
import { setFrameScheme, setFrameTimeZone } from './frame-env';
import { ownOrigin } from './frame-ready';

/** The message that sends a loaded frame to another booking page (`path`). */
const FRAME_PATH = 'macro:demo-frame-path';

const BOOKING_LINK = /^\/book\/([^/?#]+)/;

/** What a frame shows: the booking page, its colour scheme and zone. */
export type SimulatorFrameChoice = {
  path: string;
  scheme: 'light' | 'dark';
  timeZone: string;
};

/** Sends the loaded frame `target` to the page's current choice. */
export function sendSimulatorFrameTo(
  target: Window,
  choice: SimulatorFrameChoice
): void {
  target.postMessage({ type: FRAME_PATH, ...choice }, ownOrigin());
}

/** The booking link (profile) a booking page path belongs to. */
export function bookingLinkOf(path: string): string | undefined {
  const profile = BOOKING_LINK.exec(path)?.[1];
  return profile ? decodeURIComponent(profile) : undefined;
}

/**
 * The booking page keeps the link it opened with for as long as it stays on
 * screen, and it stays when the next link is already loaded. Forgetting the
 * next link first makes the page load it and start over, as a visitor
 * opening that link would see it.
 */
function forgetOtherLink(current: string, next: string): void {
  const from = bookingLinkOf(current);
  const to = bookingLinkOf(next);
  if (!from || !to || from === to) return;
  queryClient.removeQueries({
    queryKey: schedulingKeys.publicProfile(to).queryKey,
  });
}

/** Opens `path` through the app's router, in place of the current entry. */
function openInPlace(path: string): void {
  const current = window.location.hash.slice(1);
  if (current === path) return;
  forgetOtherLink(current, path);
  openRouteInPlace(path);
}

/**
 * Opens `path` as a click on a link would, through the app's router and in
 * place of the current history entry. Also used by the UI kit variants'
 * frames (`variants/frame-runtime.ts`).
 */
export function openRouteInPlace(path: string): void {
  if (window.location.hash.slice(1) === path) return;
  const link = document.createElement('a');
  link.href = `#${path}`;
  // The router's own link attributes: replace the entry, an explicit link.
  link.setAttribute('replace', '');
  link.setAttribute('link', '');
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
}

/** How long the frame shows the link's profile before opening it again. */
const REOPEN_MS = 150;

/**
 * Opens `path` afresh: the link's profile first, then the path, so the
 * booking page mounts again and reads the zone anew.
 */
function reopen(path: string): void {
  const profile = bookingLinkOf(path);
  if (!profile) {
    openInPlace(path);
    return;
  }
  openInPlace(`/book/${encodeURIComponent(profile)}`);
  setTimeout(() => openInPlace(path), REOPEN_MS);
}

/** Follows the booking link, scheme and zone the page around this frame chooses. */
export function followSimulatorPath(): void {
  if (typeof window === 'undefined' || window.parent === window) return;
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent) return;
    if (event.origin !== window.location.origin) return;
    const data = event.data as {
      type?: string;
      path?: unknown;
      scheme?: unknown;
      timeZone?: unknown;
    } | null;
    if (data?.type !== FRAME_PATH || typeof data.path !== 'string') return;
    if (data.scheme === 'light' || data.scheme === 'dark')
      setFrameScheme(data.scheme);
    const zoneChanged =
      typeof data.timeZone === 'string' && setFrameTimeZone(data.timeZone);
    if (zoneChanged) reopen(data.path);
    else openInPlace(data.path);
  });
}
