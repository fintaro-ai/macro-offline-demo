// Bundled font files as data: URLs, for SVG files that must render with
// their font outside the app (downloads, PNG rendering through an image).
import { ResultAsync } from 'neverthrow';
import type { FontRef } from '../../engine/types';
import { findBundledFont, getBundledFont } from '../../fonts';
import { bundledFontFileUrl } from '../../fonts/font-faces';
import { bytesToBase64 } from '../../import/svg';

async function fileBytes(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * `@font-face` rules carrying the font's latin files inline; empty for
 * system fonts and the faces the app loads itself (they have no files here).
 */
export async function embeddedFontCss(ref: FontRef): Promise<string> {
  const font =
    getBundledFont(ref.fileIds?.[0] ?? '') ?? findBundledFont(ref.family);
  if (!font || font.provider !== 'studio') return '';

  const rules: string[] = [];
  for (const file of font.files) {
    if (file.style !== 'normal') continue;
    const url = bundledFontFileUrl(font, file.file);
    if (!url) continue;
    const bytes = await ResultAsync.fromPromise(
      fileBytes(url),
      () => undefined
    );
    if (bytes.isErr()) continue;
    rules.push(
      `@font-face{font-family:"${font.cssFamily}";font-weight:${file.weight};src:url(data:font/woff2;base64,${bytesToBase64(bytes.value)}) format("woff2");unicode-range:${file.unicodeRange};}`
    );
  }
  return rules.join('');
}
