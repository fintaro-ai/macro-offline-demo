import { SERVER_HOSTS } from '../constant/servers';
import { isTauri } from '../util/platform';

/**
 * Content-Security-Policy for the web app: `img-src`, `font-src` and
 * `style-src`.
 *
 * The hosting layer is not part of this repository, so the app sets the policy
 * itself, as one `<meta http-equiv="Content-Security-Policy">`. Without it, any
 * markup that reaches the DOM (a Mermaid diagram, pasted HTML, a markdown
 * image) could load an image, a font or a stylesheet (`<link>`, `@import`)
 * from a foreign URL and so tell that server the reader's IP address and when
 * they read.
 *
 * Remote images therefore have to go through the image proxy
 * (`proxyImageUrl`) or the unfurl proxy (`proxyResource`). Add an origin here
 * only for a fixed provider the app itself chooses, never for a URL that comes
 * from a user, a document, an email, or an external service. Every source
 * names where in the repository it is used.
 *
 * `connect-src` and `media-src` are a second policy that needs the backend's
 * storage and call-server origins first: `connect-media-csp.ts`.
 *
 * The policy applies to the whole document, so it also covers `srcdoc`
 * previews (HtmlPreview) and email HTML: foreign web fonts and stylesheets are
 * blocked there on purpose.
 */

/**
 * The GIF picker's CDN. A fixed provider that the picker itself queries, so the
 * URL is never user-supplied; its images also send CORS headers and are not
 * proxied (see `displayImageUrl`).
 */
const KLIPY_IMAGE_ORIGIN = 'https://static.klipy.com';

export type ImageCspOptions = {
  /** The origin the app is served from; it becomes `'self'`. */
  appOrigin: string;
  /**
   * Service URLs that serve images to this app. Only their origin is used, so
   * a path such as `/image-proxy` is dropped.
   */
  remoteHosts: readonly string[];
  /** The desktop and mobile app also show local files via the asset protocol. */
  tauri: boolean;
};

function httpOrigin(url: string): string | undefined {
  try {
    const { protocol, origin } = new URL(url);
    return protocol === 'http:' || protocol === 'https:' ? origin : undefined;
  } catch {
    return undefined;
  }
}

/** The origins, besides `'self'`, that images may load from. */
function remoteImageOrigins(options: ImageCspOptions): string[] {
  const origins = new Set<string>();
  for (const host of [...options.remoteHosts, KLIPY_IMAGE_ORIGIN]) {
    const origin = httpOrigin(host);
    if (origin && origin !== options.appOrigin) origins.add(origin);
  }
  return [...origins];
}

/** The `img-src` policy for the given app origin and image hosts. */
export function buildImageSrcPolicy(options: ImageCspOptions): string {
  const sources = ["'self'", 'data:', 'blob:', ...remoteImageOrigins(options)];
  // `convertFileSrc` yields `asset://localhost`, or `http://asset.localhost` on
  // Windows and Android.
  if (options.tauri) sources.push('asset:', 'http://asset.localhost');
  return `img-src ${sources.join(' ')}`;
}

/**
 * Whether the policy lets `src` load. A URL that is not allowed is loaded
 * through the image proxy instead, or the browser blocks it.
 */
export function isImageOriginAllowed(
  src: string,
  options: ImageCspOptions
): boolean {
  if (src.startsWith('data:') || src.startsWith('blob:')) return true;
  let url: URL;
  try {
    url = new URL(src, options.appOrigin);
  } catch {
    // Not a URL the browser can load either; treat it as foreign.
    return false;
  }
  if (
    options.tauri &&
    (url.protocol === 'asset:' || url.host === 'asset.localhost')
  )
    return true;
  const origin = httpOrigin(url.href);
  if (!origin) return false;
  return (
    origin === options.appOrigin || remoteImageOrigins(options).includes(origin)
  );
}

/**
 * The `font-src` policy.
 *
 * - `'self'`: the fonts the app ships, which the bundler emits next to the
 *   code: `@fontsource-variable/{inter,playfair-display,roboto-mono}`
 *   (`package.json`), the `@font-face` for Roboto Slab in `src/index.css` and
 *   the KaTeX fonts of `katex/dist/katex.min.css`
 *   (`LexicalMarkdown/component/decorator/Equation.tsx`). In Tauri the bundle
 *   is served from the app's own origin (`tauri://localhost`).
 * - `data:`: fonts the bundler inlines as a data URL (small files, see
 *   `assetsInlineLimit` in `vite.base.ts`).
 * - `https://fonts.gstatic.com`: the WOFF2 files that
 *   `new FontFace(name, 'url(...)')` loads for the design editor's and the
 *   AI editor's font pickers (`block-fig/primitives/create-font-registry.ts`,
 *   `block-ai/primitives/create-font-loader.ts`; the host comes from the css2
 *   answers described in `block-fig/queries/font-source.ts`). The stylesheet
 *   host `fonts.googleapis.com` is only fetched as text, so it belongs to
 *   `connect-src`, not here or in `style-src`.
 *
 * Fonts the design editor reads from this computer
 * (`queryLocalFonts`) are passed to `FontFace` as bytes and are not subject to
 * `font-src`.
 */
export function buildFontSrcPolicy(_options: ImageCspOptions): string {
  return "font-src 'self' data: https://fonts.gstatic.com";
}

/**
 * The `style-src` policy: the app's own stylesheets and inline styles.
 *
 * - `'self'`: the stylesheets the bundler emits (`src/index.css`, the PDF
 *   viewer's `@import`s of `pdfjs-dist`, KaTeX), served from the app origin.
 * - `'unsafe-inline'`: the `<style>` of the boot shell in `index.html` and
 *   the `style` attributes and injected `<style>` elements of Solid, Lexical,
 *   Mermaid and the other libraries. A nonce is not possible for these.
 *
 * No foreign stylesheet host is allowed: nothing in the repository loads a
 * `<link rel="stylesheet">` or `@import` from another origin.
 */
export function buildStyleSrcPolicy(_options: ImageCspOptions): string {
  return "style-src 'self' 'unsafe-inline'";
}

/** The whole policy: `img-src`, `font-src` and `style-src`. */
export function buildContentSecurityPolicy(options: ImageCspOptions): string {
  return [
    buildImageSrcPolicy(options),
    buildFontSrcPolicy(options),
    buildStyleSrcPolicy(options),
  ].join('; ');
}

/** The options for this page: the app origin, its service hosts, the platform. */
export function currentImageCspOptions(): ImageCspOptions {
  return {
    appOrigin: window.location.origin,
    remoteHosts: [
      // Remote images load through these two proxies.
      SERVER_HOSTS['image-proxy-service'],
      SERVER_HOSTS['unfurl-service'],
      // Uploaded files: pictures, avatars, attachments and thumbnails.
      SERVER_HOSTS['static-file'],
    ],
    tauri: isTauri(),
  };
}

/**
 * Installs the policy once. Call it before anything renders: a policy in
 * a `<meta>` tag only covers requests made after the tag is parsed. The
 * options are for tests that need an extra allowed origin.
 */
export function installImageCsp(
  options: ImageCspOptions = currentImageCspOptions()
): void {
  const selector = 'meta[http-equiv="Content-Security-Policy"][data-image-csp]';
  if (document.head.querySelector(selector)) return;
  const meta = document.createElement('meta');
  meta.httpEquiv = 'Content-Security-Policy';
  meta.content = buildContentSecurityPolicy(options);
  meta.dataset.imageCsp = '';
  document.head.prepend(meta);
}
