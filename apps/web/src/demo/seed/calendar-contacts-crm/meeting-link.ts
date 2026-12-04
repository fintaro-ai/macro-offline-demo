import { DEMO_ORIGIN } from '../../mode';

/**
 * A video-meeting link for seeded and booked events: the demo's own invalid
 * host, so it is plainly fictional and a click never leaves the page (the
 * network layer finds no route there and reports the navigation as blocked).
 * `code` only varies the link; letters and digits are kept, grouped 3-4-3.
 */
export function demoMeetingUrl(code: string): string {
  const letters = code
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .padEnd(10, 'x');
  return `${DEMO_ORIGIN}/video-meeting/${letters.slice(0, 3)}-${letters.slice(3, 7)}-${letters.slice(7, 10)}`;
}
