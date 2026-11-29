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

/**
 * The demo form of an absolute app URL the app built for the web
 * (`${origin}/onboarding?subscriptionSuccess=true`); other URLs are returned
 * unchanged. A local file has an opaque origin. Keep its actual filename
 * and query when a web-oriented caller supplies a root-relative return URL.
 */
export function toDemoAppUrl(url: string): string {
  if (location.protocol === 'file:') {
    // Billing and onboarding build return URLs from location.origin, which
    // serializes to the literal "null" when the showcase is opened from disk.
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
