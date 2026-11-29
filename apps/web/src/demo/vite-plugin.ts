import type { Plugin } from 'vite';

/**
 * The page's sources in demo builds: the page itself, files next to it (a
 * build opened from disk), and data:/blob: URLs the page makes. The in-page
 * backend answers every API, so nothing else is ever needed; the policy is a
 * second safety net under the network patches in `runtime/network.ts`.
 */
const LOCAL = "'self' file: data: blob:";

export const DEMO_CONTENT_SECURITY_POLICY = [
  `default-src ${LOCAL}`,
  // The boot-shell script in index.html is inline; WebAssembly needs its own grant.
  `script-src ${LOCAL} 'unsafe-inline' 'wasm-unsafe-eval'`,
  `style-src ${LOCAL} 'unsafe-inline'`,
  `img-src ${LOCAL}`,
  `font-src ${LOCAL}`,
  `media-src ${LOCAL}`,
  `connect-src ${LOCAL}`,
  `worker-src ${LOCAL}`,
  `frame-src ${LOCAL} about:`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const PRECONNECT = /<link\s+rel="preconnect"[^>]*>/g;

/**
 * Demo builds' `index.html`: no preconnect to the API gateway (a DNS lookup
 * and TLS handshake to a real host), and a strict Content-Security-Policy.
 */
export function demoHtml(options: { contentSecurityPolicy: boolean }): Plugin {
  return {
    name: 'macro-demo-html',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const withoutPreconnect = html.replace(PRECONNECT, '');
        if (!options.contentSecurityPolicy) return withoutPreconnect;
        return withoutPreconnect.replace(
          /<meta charset="utf-8" \/>/,
          `<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="${DEMO_CONTENT_SECURITY_POLICY}" />`
        );
      },
    },
  };
}
