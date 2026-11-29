import { DEMO_HOST } from '../mode';

/**
 * Where a URL would go: `demo` (the in-page backend), `local` (the page's
 * own assets: same origin, blob:, data:), or `external` (anything else,
 * which the demo never contacts).
 */
export type UrlKind = 'demo' | 'local' | 'external';

const LOCAL_PROTOCOLS = new Set([
  'about:',
  'blob:',
  'data:',
  'file:',
  'javascript:',
  'chrome-extension:',
  'moz-extension:',
  'safari-web-extension:',
]);

function pageHost(): string {
  return typeof location === 'undefined' ? '' : location.host;
}

export function toUrl(input: string | URL): URL | undefined {
  try {
    return new URL(String(input), document.baseURI);
  } catch {
    return undefined;
  }
}

export function classifyUrl(input: string | URL): {
  kind: UrlKind;
  url: URL | undefined;
} {
  const url = toUrl(input);
  if (!url) return { kind: 'local', url };
  if (LOCAL_PROTOCOLS.has(url.protocol)) return { kind: 'local', url };
  if (url.hostname === DEMO_HOST) return { kind: 'demo', url };

  // http(s) and ws(s) to the page's own host:port are its assets and the
  // dev server's hot-reload socket.
  if (url.host === pageHost()) return { kind: 'local', url };
  return { kind: 'external', url };
}
