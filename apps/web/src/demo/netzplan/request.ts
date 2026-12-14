/**
 * `?demo-map=1` in a link: the demo opens its Netzplan (`#/netzplan`,
 * `netzplan-view.tsx`) without the demo's tools, the way `?demo-gallery`
 * opens the gallery; the README publishes that link. The parameter stays in
 * the address (the demo's hash routes never change the query), so a reload
 * opens the Netzplan again, also after leaving it. With `?demo-tools` the
 * route also opens from the demo overview's card. The plain URL never shows
 * it.
 * Import-free, so the installer runs it at boot.
 */

export const DEMO_MAP_PARAM = 'demo-map';

/** The split content id and the route's path segment. */
export const NETZPLAN_VIEW_ID = 'netzplan';

/** The Netzplan's hash route. */
export const NETZPLAN_ROUTE_PATH = `/${NETZPLAN_VIEW_ID}`;

/** Whether this page was opened with `?demo-map`. */
export function netzplanLinked(): boolean {
  try {
    return new URLSearchParams(location.search).has(DEMO_MAP_PARAM);
  } catch {
    return false;
  }
}

/** Puts a `?demo-map` page on the Netzplan's route; the parameter stays. */
export function applyNetzplanBootParam(): void {
  if (!netzplanLinked()) return;
  const url = new URL(location.href);
  const hash = `#${NETZPLAN_ROUTE_PATH}`;
  if (url.hash === hash) return;
  url.hash = hash;
  history.replaceState(history.state, '', url.href);
}

/** The rule for opening the route, over its inputs (`request.test.ts`). */
export function netzplanAllowed(input: {
  demoMode: boolean;
  tools: boolean;
  linked: boolean;
}): boolean {
  return input.demoMode && (input.tools || input.linked);
}
