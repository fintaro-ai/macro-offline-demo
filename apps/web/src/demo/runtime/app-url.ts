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
      if (FILE_RETURN_PATHS.has(route.split(/[?#]/, 1)[0])) {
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
  return demoAppUrl(`${parsed.pathname}${parsed.search}`);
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
