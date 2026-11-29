import { DEMO_MODE } from '@app/demo/mode';
import { isTauri } from '@core/util/platform';

/**
 * Tauri and demo builds route in the URL hash: their page is served from the
 * app bundle (or a file), where only `index.html` exists.
 */
export const HASH_ROUTING = isTauri() || DEMO_MODE;

export const ROUTER_BASE = HASH_ROUTING ? '/' : '/app';

export const ROUTER_BASE_CONCAT = HASH_ROUTING ? '/' : '/app/';

/**
 * Strip the router base from a `location.pathname` (which includes it, e.g.
 * `/app/home`) so it can be compared to — and reused with — the
 * base-relative paths that `navigate()` and route definitions use.
 */
export const toBaseRelative = (pathname: string): string => {
  if (ROUTER_BASE === '/') return pathname;
  if (pathname === ROUTER_BASE) return '/';
  if (pathname.startsWith(`${ROUTER_BASE}/`)) {
    return pathname.slice(ROUTER_BASE.length);
  }
  return pathname;
};
