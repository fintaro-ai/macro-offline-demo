/**
 * The page a person is on, as a route pattern (`/channel/:id`), never the URL.
 * The router registers the source; without one every page reports `/(other)`.
 */
type RoutePatternSource = () => string | undefined;

/** Reported when no route pattern is known; carries nothing from the URL. */
export const UNKNOWN_ROUTE_PATTERN = '/(other)';

let source: RoutePatternSource | undefined;

export function setRoutePatternSource(next: RoutePatternSource | undefined) {
  source = next;
}

export function currentRoutePattern(): string {
  try {
    return source?.() ?? UNKNOWN_ROUTE_PATTERN;
  } catch {
    return UNKNOWN_ROUTE_PATTERN;
  }
}
