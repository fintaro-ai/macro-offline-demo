/**
 * In-app URLs for navigations a handler answers with: checkout success URLs,
 * OAuth `authorization_url`s, connector `openUrl`s. Demo builds route in the
 * URL hash, so `/onboarding?step=plan` is `<this page>#/onboarding?step=plan`,
 * and the page's own query (`?demo-fast`) stays.
 */
export function demoAppUrl(path: string): string {
  const page = new URL(location.href);
  page.hash = '';
  // Web builds put routes under /app; the demo's hash routes have no base.
  const route = path.replace(/^\/app(?=\/|\?|$)/, '') || '/';
  return `${page.href}#${route.startsWith('/') ? route : `/${route}`}`;
}

// Only these absolute file paths are generated as app returns by billing and
// onboarding. Other file URLs can refer to actual files on disk.
const FILE_RETURN_PATHS = new Set([
  '/app',
  '/app/settings/billing',
  '/app/onboarding',
  '/onboarding',
]);

// App routes the app links to from its origin and never real files: a form's
// respond page and its Preview (`${origin}/app/form/<id>/respond`).
const FILE_APP_ROUTE = /^\/app\/form\//;

/**
 * The demo form of an absolute app URL the app built for the web
 * (`${origin}/onboarding?subscriptionSuccess=true`); other URLs are returned
 * unchanged. Keep the local page filename
 * and query when a web-oriented caller supplies a root-relative return URL.
 */
export function toDemoAppUrl(url: string): string {
  if (location.protocol === 'file:') {
    // Chromium exposes file:// as location.origin; other engines return null.
    if (location.origin === 'file://' && url.startsWith('file:///')) {
      const route = url.slice('file://'.length);
      if (
        FILE_RETURN_PATHS.has(route.split(/[?#]/, 1)[0]) ||
        FILE_APP_ROUTE.test(route)
      ) {
        return demoAppUrl(route);
      }
      return url;
    }

    const route = url.replace(/^null(?=\/)/, '');
    if (/^\/(?![\/\\])/.test(route)) return demoAppUrl(route);
    if (url.startsWith('#/')) return new URL(url, location.href).href;
    return url;
  }

  let parsed: URL;
  try {
    parsed = new URL(url, location.href);
  } catch {
    return url;
  }
  if (parsed.origin !== location.origin) return url;
  if (parsed.hash.startsWith('#/')) return parsed.href;
  return demoAppUrl(`${routePath(parsed.pathname)}${parsed.search}`);
}

/**
 * The folder the page is served from: `/app/` for the web build's base,
 * `/<repository>/` on a static project site, `/` at a domain root.
 */
export function demoPageFolder(): string {
  return location.pathname.replace(/[^/]*$/, '');
}

/** A served path without the page's folder (or the page itself: `/`). */
function routePath(pathname: string): string {
  if (pathname === location.pathname) return '/';
  const folder = demoPageFolder();
  return folder !== '/' && pathname.startsWith(folder)
    ? pathname.slice(folder.length - 1)
    : pathname;
}

const FILE_NAME = /\.[a-z0-9]{1,8}$/i;

/**
 * Where a same-origin URL that leaves the served page belongs. The app links
 * to itself with web paths (`/app/settings/billing`), which a static host
 * answers with another site or a 404: the demo page is one HTML file in any
 * folder and routes in the hash. Returns the hash route in this page, or
 * `undefined` for the page itself, a file of the build, another origin and
 * pages opened from disk.
 */
export function strayAppUrl(url: string): string | undefined {
  if (location.protocol !== 'http:' && location.protocol !== 'https:')
    return undefined;
  let parsed: URL;
  try {
    parsed = new URL(url, location.href);
  } catch {
    return undefined;
  }
  // A blob: URL carries the page's origin too.
  if (parsed.protocol !== location.protocol) return undefined;
  if (parsed.origin !== location.origin) return undefined;
  const folder = demoPageFolder();
  if (parsed.pathname === location.pathname || parsed.pathname === folder)
    return undefined;
  if (parsed.pathname.startsWith(folder) && FILE_NAME.test(parsed.pathname))
    return undefined;
  return toDemoAppUrl(parsed.href);
}

/**
 * Where a window or tab the app opens on `url` belongs: a stray app path's
 * hash route in this page (`strayAppUrl`) and, on a page opened from disk,
 * an app URL built from the file origin (`file:///app/form/<id>/respond`,
 * or `null/app/…` where that origin is `null`). `undefined` leaves the URL
 * as it is.
 */
export function demoWindowUrl(url: string): string | undefined {
  if (location.protocol !== 'file:') return strayAppUrl(url);
  const next = toDemoAppUrl(url);
  return next === url ? undefined : next;
}

/**
 * `url` (a demo app URL) marked so that navigating to it loads the page
 * again, as a return from an outside page (a checkout, an OAuth consent)
 * does. The app's flows that hand the page away keep their "leaving" state
 * until that load. `lifecycle.ts` drops the marker on boot.
 */
export function withPageLoad(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url, location.href);
  } catch {
    return url;
  }
  parsed.searchParams.set('demo-return', Date.now().toString(36));
  return parsed.href;
}
