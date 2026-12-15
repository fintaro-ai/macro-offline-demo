import { rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';
import {
  installStorageScope,
  laneStoragePrefix,
} from './runtime/storage-scope';

/**
 * The page's sources in demo builds: the page itself, files next to it (a
 * build opened from disk), and data:/blob: URLs the page makes. The in-page
 * backend answers every API, so nothing else is ever needed; the policy is a
 * second safety net under the network patches in `runtime/network.ts`.
 */
const LOCAL = "'self' file: data: blob:";

/**
 * The one remote origin a page may connect to: the model provider's API, used
 * only after a presenter enters a key for the live agent (`?demo-tools`,
 * `agent/backend/`). Without a key the page sends nothing there.
 */
const MODEL_PROVIDER = 'https://api.anthropic.com';

/**
 * The Branding Studio's optional font catalog (`studio/fonts/catalog.ts`):
 * the family list and the font files, fetched only after a presenter turns
 * the catalog on behind `?demo-tools`. Without that the page sends nothing
 * there; `runtime/network.ts` allows only the exact catalog addresses.
 */
const FONT_CATALOG = 'https://api.fontsource.org https://cdn.jsdelivr.net';

export const DEMO_CONTENT_SECURITY_POLICY = [
  `default-src ${LOCAL}`,
  // The boot-shell script in index.html is inline; WebAssembly needs its own grant.
  `script-src ${LOCAL} 'unsafe-inline' 'wasm-unsafe-eval'`,
  `style-src ${LOCAL} 'unsafe-inline'`,
  `img-src ${LOCAL}`,
  `font-src ${LOCAL}`,
  `media-src ${LOCAL}`,
  `connect-src ${LOCAL} ${MODEL_PROVIDER} ${FONT_CATALOG}`,
  `worker-src ${LOCAL}`,
  `frame-src ${LOCAL} about:`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const PRECONNECT = /<link\s+rel="preconnect"[^>]*>/g;

/** The page's `<meta>` that names a model folder the site hosts (`ai/local/folder.ts`). */
const MODELS_META = 'macro-demo-models';

/** The preview image, in the folder only the demo ships (`DEMO_PUBLIC_FOLDERS`). */
const SOCIAL_PREVIEW_IMAGE = 'demo-gallery/social-preview.png';
const SOCIAL_PREVIEW_TITLE = 'Macro Offline-Demo';
const SOCIAL_PREVIEW_TEXT =
  'Der Macro-Webclient im Browser, ohne Server: E-Mail, Aufgaben, Dokumente, Chat, Kalender und Agenten mit erfundenen Daten, auf Deutsch und Englisch.';

/**
 * The `<meta>` tags that give a shared link its card (title, text, 1200x630
 * image) on LinkedIn, chat apps and the like. Those fetchers read absolute
 * addresses only, so the site's own address is needed.
 */
function socialPreview(siteUrl: string): string[] {
  const site = `${siteUrl.replace(/\/+$/, '')}/`;
  const image = `${site}${SOCIAL_PREVIEW_IMAGE}`;
  const meta = (attribute: string, name: string, content: string) =>
    `<meta ${attribute}="${name}" content="${content.replace(/"/g, '&quot;')}" />`;
  return [
    meta('property', 'og:type', 'website'),
    meta('property', 'og:url', site),
    meta('property', 'og:title', SOCIAL_PREVIEW_TITLE),
    meta('property', 'og:description', SOCIAL_PREVIEW_TEXT),
    meta('property', 'og:image', image),
    meta('property', 'og:image:width', '1200'),
    meta('property', 'og:image:height', '630'),
    meta('name', 'twitter:card', 'summary_large_image'),
    meta('name', 'twitter:title', SOCIAL_PREVIEW_TITLE),
    meta('name', 'twitter:description', SOCIAL_PREVIEW_TEXT),
    meta('name', 'twitter:image', image),
  ];
}

/**
 * Demo builds' `index.html`: no preconnect to the API gateway (a DNS lookup
 * and TLS handshake to a real host), a strict Content-Security-Policy, and,
 * with `modelsUrl` (`VITE_DEMO_MODELS_URL`, e.g. `./models/`), the folder of
 * the site that holds the local AI's models.
 */
export function demoHtml(options: {
  contentSecurityPolicy: boolean;
  modelsUrl?: string;
  /** The site's public address (`VITE_DEMO_SITE_URL`), for the link preview. */
  siteUrl?: string;
  /** A lane's name (`VITE_DEMO_STORAGE_SCOPE`): its storage gets its own names. */
  storageScope?: string;
}): Plugin[] {
  const head = [
    options.storageScope && storageScopeScript(options.storageScope),
    options.contentSecurityPolicy &&
      `<meta http-equiv="Content-Security-Policy" content="${DEMO_CONTENT_SECURITY_POLICY}" />`,
    options.modelsUrl &&
      `<meta name="${MODELS_META}" content="${options.modelsUrl.replace(/"/g, '&quot;')}" />`,
    ...(options.siteUrl ? socialPreview(options.siteUrl) : []),
  ].filter(Boolean);
  return [
    {
      name: 'macro-demo-html',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          const withoutPreconnect = html.replace(PRECONNECT, '');
          if (!head.length) return withoutPreconnect;
          return withoutPreconnect.replace(
            /<meta charset="utf-8" \/>/,
            ['<meta charset="utf-8" />', ...head].join('\n    ')
          );
        },
      },
    },
    {
      // The icons are `%ASSETS_PATH%/…` with the path `/`: under a relative
      // base that reads `.//macro-favicon.svg`, which a static host need not
      // answer like `./macro-favicon.svg`.
      name: 'macro-demo-html-relative',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler: (html) => html.replace(/(\s(?:href|src)=")\.\/\/+/g, '$1./'),
      },
    },
    demoLiveScripts(),
  ];
}

/**
 * The inline script that scopes a lane's storage (`runtime/storage-scope.ts`).
 * It comes first in `<head>`, ahead of the boot shell's script and every
 * module, so nothing reads storage under the unscoped names.
 */
export function storageScopeScript(lane: string): string {
  const prefix = laneStoragePrefix(lane);
  return `<script data-demo-storage-scope>(${installStorageScope.toString()})(window, ${JSON.stringify(prefix)});</script>`;
}

/**
 * "Zusammen live" (src/demo/live-together, docs/demo/LIVE.md): the plain
 * transport (`public/demo-live/client.js`) as a classic script ahead of the
 * app module, in the dev server and in builds, so it takes a `?demo-connect`
 * link out of the address before the app routes. It draws nothing and sends
 * no request until a session is started; the UI loads only then
 * (`live-together/request.ts`). Builds use `./` so the site runs from any
 * folder; `scripts/offline-html/pack.cjs` inlines the tag and
 * `scripts/demo-pages/live-host.mjs` refuses a site without it.
 */
function demoLiveScripts(): Plugin {
  let prefix = './';
  return {
    name: 'macro-demo-live',
    configResolved(config) {
      // The dev server serves `public/` at its base, whatever route is open.
      if (config.command === 'serve') prefix = config.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler: (html) =>
        html.replace(
          '</head>',
          `<script data-demo-live src="${prefix}demo-live/client.js"></script>\n  </head>`
        ),
    },
  };
}

/**
 * The folders of `public/` only the demo reads: the gallery's screenshots and
 * manifest (`gallery/manifest.ts`, written by `scripts/gallery-shots.ts`).
 */
export const DEMO_PUBLIC_FOLDERS = ['demo-gallery'] as const;

/**
 * Non-demo builds: removes `DEMO_PUBLIC_FOLDERS` from the output after Vite
 * copied `public/` into it, so the web app and the native bundles never ship
 * or serve them.
 */
export function stripDemoPublic(): Plugin {
  let root = process.cwd();
  let outDir = 'dist';
  return {
    name: 'macro-strip-demo-public',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = config.build.outDir;
    },
    writeBundle(options) {
      const dir = options.dir ?? resolve(root, outDir);
      for (const folder of DEMO_PUBLIC_FOLDERS) {
        rmSync(join(dir, folder), { recursive: true, force: true });
      }
    },
  };
}
