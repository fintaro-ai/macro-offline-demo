import { fireAndForget } from '@core/util/fireAndForget';
import type { BrandKit } from '../engine/types';
import { findBundledFont, getBundledFont } from './index';
import { BUNDLED_FONTS_BY_ID } from './registry-data';
import type { BundledFont } from './types';

// Vite emits every woff2 as its own asset; the browser downloads one only
// when text set in that family (and in that unicode-range) renders, or when
// the font browser loads it (`loader.ts`). The font library's files and
// licences are registered by `library.ts` when it loads.
const CORE_FILE_URLS = import.meta.glob<string>('./*/*.woff2', {
  query: '?url',
  import: 'default',
  eager: true,
});

const CORE_LICENSE_TEXTS = import.meta.glob<string>(
  ['./*/OFL.txt', './*/LICENSE.txt'],
  { query: '?raw', import: 'default' }
);

/** The font library's families and files, once `library.ts` has loaded. */
export type LibraryAssets = {
  fonts: readonly BundledFont[];
  fileUrls: Readonly<Record<string, string>>;
  licenses: Readonly<Record<string, () => Promise<string>>>;
};

let library: LibraryAssets | undefined;

/** Called once by `library.ts` as it loads. */
export function registerLibraryAssets(assets: LibraryAssets): void {
  library = assets;
}

/** The folder of a family's files, relative to this module. */
function fontDir(font: BundledFont): string {
  return font.tier === 'library' ? `./library/${font.id}` : `./${font.id}`;
}

function fileUrl(path: string): string | undefined {
  return CORE_FILE_URLS[path] ?? library?.fileUrls[path];
}

const STYLE_ELEMENT_ID = 'branding-studio-fonts';
const LIBRARY_STYLE_ELEMENT_ID = 'branding-studio-library-fonts';

/** The `@font-face` rules for one bundled family; empty for app-provided ones. */
export function bundledFontFaceCss(font: BundledFont): string {
  return font.files
    .map((file) => {
      const url = fileUrl(`${fontDir(font)}/${file.file}`);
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

function appendStyle(
  doc: Document,
  id: string,
  fonts: readonly BundledFont[]
): void {
  if (doc.getElementById(id)) return;
  const style = doc.createElement('style');
  style.id = id;
  style.textContent = fonts.map(bundledFontFaceCss).filter(Boolean).join('\n');
  doc.head.append(style);
}

/**
 * Registers every bundled family the page knows, once per document: the
 * core faces always, the font library once it has loaded. Registering costs
 * no download: the browser fetches a file only when text uses that face.
 */
export function ensureBundledFontFaces(doc: Document): void {
  appendStyle(doc, STYLE_ELEMENT_ID, Object.values(BUNDLED_FONTS_BY_ID));
  if (library) appendStyle(doc, LIBRARY_STYLE_ELEMENT_ID, library.fonts);
}

/** Whether `kit` names a bundled family that is not a core face. */
function namesLibraryFont(kit: BrandKit): boolean {
  const { heading, body, mono } = kit.typography;
  return [heading, body, mono].some(
    (ref) =>
      ref.source === 'bundled' &&
      !getBundledFont(ref.fileIds?.[0] ?? '') &&
      !findBundledFont(ref.family)
  );
}

/**
 * `ensureBundledFontFaces` for a kit about to be shown. When the kit names
 * a font library family that has not loaded yet, the library loads (a local
 * chunk) and its rules follow; the text shows the fallback until then, as it
 * does while any woff2 downloads.
 */
export function ensureKitFontFaces(doc: Document, kit: BrandKit): void {
  ensureBundledFontFaces(doc);
  if (library || !namesLibraryFont(kit)) return;
  fireAndForget(
    import('./library').then(() => ensureBundledFontFaces(doc)),
    'branding-font-library'
  );
}

/** The family's licence text, for the licence list and brand-kit exports. */
export async function loadBundledFontLicense(
  font: BundledFont
): Promise<string | undefined> {
  const path = `${fontDir(font)}/${font.license.file}`;
  const load = CORE_LICENSE_TEXTS[path] ?? library?.licenses[path];
  if (!load) return undefined;
  return await load();
}

/** The emitted URL of one bundled file, for exports that copy the woff2. */
export function bundledFontFileUrl(
  font: BundledFont,
  fileName: string
): string | undefined {
  return fileUrl(`${fontDir(font)}/${fileName}`);
}
