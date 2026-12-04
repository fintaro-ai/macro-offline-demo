/**
 * Sends a loaded booking simulator frame to another booking link. The page
 * around the frames posts the new path, and the frame follows it as a click
 * on a link would: through the app's router, in place of its history entry.
 *
 * Changing the frame's address from outside would add an entry to the
 * history the frames share with the page, which the app's router answers by
 * going back (see `frame-env.ts`).
 */
import { schedulingKeys } from '@app/features/scheduling/queries/keys';
import { queryClient } from '@app/lib/queries/client';
import { ownOrigin } from './frame-ready';

/** The message that sends a loaded frame to another booking page (`path`). */
const FRAME_PATH = 'macro:demo-frame-path';

const BOOKING_LINK = /^\/book\/([^/?#]+)/;

/** Sends the loaded frame `target` to the booking page at `path`. */
export function sendSimulatorFrameTo(target: Window, path: string): void {
  target.postMessage({ type: FRAME_PATH, path }, ownOrigin());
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

/** Follows the booking link the page around this frame chooses. */
export function followSimulatorPath(): void {
  if (typeof window === 'undefined' || window.parent === window) return;
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent) return;
    if (event.origin !== window.location.origin) return;
    const data = event.data as { type?: string; path?: unknown } | null;
    if (data?.type !== FRAME_PATH || typeof data.path !== 'string') return;
    openInPlace(data.path);
  });
}
