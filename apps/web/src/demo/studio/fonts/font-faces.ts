import { LIBRARY_FONTS } from './library';
import { BUNDLED_FONTS_BY_ID } from './registry-data';
import type { BundledFont } from './types';

// Vite emits every woff2 as its own asset; the browser downloads one only
// when text set in that family (and in that unicode-range) renders, or when
// the font browser loads it (`loader.ts`).
const FONT_FILE_URLS = import.meta.glob<string>(
  ['./*/*.woff2', './library/*/*.woff2'],
  {
    query: '?url',
    import: 'default',
    eager: true,
  }
);

const LICENSE_TEXTS = import.meta.glob<string>(
  [
    './*/OFL.txt',
    './*/LICENSE.txt',
    './library/*/OFL.txt',
    './library/*/LICENSE.txt',
  ],
  {
    query: '?raw',
    import: 'default',
  }
);

/** The folder of a family's files, relative to this module. */
function fontDir(font: BundledFont): string {
  return font.tier === 'library' ? `./library/${font.id}` : `./${font.id}`;
}

const STYLE_ELEMENT_ID = 'branding-studio-fonts';

/** The `@font-face` rules for one bundled family; empty for app-provided ones. */
export function bundledFontFaceCss(font: BundledFont): string {
  return font.files
    .map((file) => {
      const url = FONT_FILE_URLS[`${fontDir(font)}/${file.file}`];
      if (!url) return '';
      return [
        '@font-face {',
        `  font-family: "${font.cssFamily}";`,
        `  font-style: ${file.style};`,
        `  font-weight: ${file.weight};`,
        '  font-display: swap;',
        `  src: url("${url}") format("woff2");`,
        `  unicode-range: ${file.unicodeRange};`,
        '}',
      ].join('\n');
    })
    .filter(Boolean)
    .join('\n');
}

/**
 * Registers every bundled family, core and library, once per document.
 * Registering costs no download: the browser fetches a file only when text
 * uses that face.
 */
export function ensureBundledFontFaces(doc: Document): void {
  if (doc.getElementById(STYLE_ELEMENT_ID)) return;

  const style = doc.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = [...Object.values(BUNDLED_FONTS_BY_ID), ...LIBRARY_FONTS]
    .map(bundledFontFaceCss)
    .filter(Boolean)
    .join('\n');
  doc.head.append(style);
}

/** The family's licence text, for the licence list and brand-kit exports. */
export async function loadBundledFontLicense(
  font: BundledFont
): Promise<string | undefined> {
  const load = LICENSE_TEXTS[`${fontDir(font)}/${font.license.file}`];
  if (!load) return undefined;
  return await load();
}

/** The emitted URL of one bundled file, for exports that copy the woff2. */
export function bundledFontFileUrl(
  font: BundledFont,
  fileName: string
): string | undefined {
  return FONT_FILE_URLS[`${fontDir(font)}/${fileName}`];
}
