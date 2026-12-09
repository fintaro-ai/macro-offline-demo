/**
 * Web links in the Drive: files of the type `url` (an internet shortcut,
 * `[InternetShortcut]` with a `URL=` line), which the original app has no
 * viewer for. Demo builds open them in a small card with an Open website
 * button (`web-link/web-link-preview.tsx`); the page itself is never fetched.
 * The Drive item keys (`catalog.ts`) point at the target here, and the
 * shortcut's bytes are generated from it
 * (`handlers/documents-editors/generate/web-links.ts`).
 */

/** The file type of a web link in the Drive. */
export const WEB_LINK_FILE_TYPE = 'url';

/** Drive item key → the page it links to (public, no customer data). */
export const WEB_LINK_TARGETS: Readonly<Record<string, string>> = {
  'link-produktseite': 'https://macro.com/',
  'link-dokumentation': 'https://docs.macro.com/',
};

/** The bytes of a web link file. */
export function internetShortcut(url: string): string {
  return `[InternetShortcut]\r\nURL=${url}\r\n`;
}

/**
 * The page a web link file points at, or undefined when the text holds no
 * `URL=` line with an http(s) address (anything else, a `javascript:` URL
 * included, is never opened).
 */
export function parseInternetShortcut(text: string): URL | undefined {
  const match = /^\s*url\s*=\s*(.*?)\s*$/im.exec(text);
  if (!match) return undefined;
  try {
    const url = new URL(match[1] ?? '');
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url
      : undefined;
  } catch {
    return undefined;
  }
}
