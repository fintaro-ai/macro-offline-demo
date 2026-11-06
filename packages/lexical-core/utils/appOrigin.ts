/**
 * The origin Macro links should point at: the page the editor runs on, so a
 * self-hosted deployment never exports links to a host that is not its own.
 * Only environments without a page (server-side transforms) fall back to the
 * hosted product origin.
 */
const FALLBACK_APP_ORIGIN = 'https://macro.com';

/** The current page's http(s) origin, or null when there is no page. */
export function browserAppOrigin(): string | null {
  const origin = globalThis.location?.origin;
  return origin && /^https?:\/\//.test(origin) ? origin : null;
}

/** The origin to build app links with. */
export function appOrigin(): string {
  return browserAppOrigin() ?? FALLBACK_APP_ORIGIN;
}
