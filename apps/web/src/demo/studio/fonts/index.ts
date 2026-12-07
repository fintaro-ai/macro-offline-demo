import type { FontRef } from '../engine/types';
import { BUNDLED_FONTS_BY_ID } from './registry-data';
import type { BundledFont, BundledFontCategory } from './types';

export type BundledFontId = keyof typeof BUNDLED_FONTS_BY_ID;

/** The core families (importer lookalikes, logo and Create brand pickers), sorted by name. */
export const BUNDLED_FONTS: readonly BundledFont[] =
  Object.values(BUNDLED_FONTS_BY_ID);

/**
 * The app's own fallback stacks (`--font-sans`, `--font-serif`, `--font-mono`
 * in `src/index.css`) without their first choice, so a kit's font degrades
 * the way the app's default does.
 */
export const FONT_FALLBACKS: Readonly<Record<BundledFontCategory, string>> = {
  'sans-serif':
    '-apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"',
  serif: 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
  slab: 'ui-serif, Rockwell, "Roboto Slab", Georgia, serif',
  monospace:
    'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
  display:
    '-apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Arial, sans-serif',
  handwriting:
    '"Segoe Print", "Bradley Hand", -apple-system, BlinkMacSystemFont, Roboto, cursive',
};

// The core faces are always known. The font library (`library.ts`, ~150
// families) registers itself when it loads: in the studio, or at boot for a
// kit that names one of its families (`ensureKitFontFaces`), so the startup
// bundle carries none of it.
const CORE_BY_ID = new Map(BUNDLED_FONTS.map((font) => [font.id, font]));
const LIBRARY_BY_ID = new Map<string, BundledFont>();

/**
 * Lower-case letters and digits only, so `Plus Jakarta Sans`, `PlusJakartaSans`
 * and `plus-jakarta-sans` compare equal. Also undoes the names next/font
 * generates (`__Plus_Jakarta_Sans_1a2b3c`, `__Inter_Fallback_aaf875`) and the
 * `Variable` / `var` suffixes packages add.
 */
export function normalizeFontName(name: string): string {
  const unquoted = name.trim().replace(/^['"]|['"]$/g, '');
  const nextFont = unquoted.match(/^__(.+?)(?:_Fallback)?_[0-9a-f]{6}$/i);
  const base = nextFont ? nextFont[1].replace(/_/g, ' ') : unquoted;

  return base
    .toLowerCase()
    .replace(/\b(variable|var|vf)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function namesOf(fonts: readonly BundledFont[]): Map<string, BundledFont> {
  const byName = new Map<string, BundledFont>();
  for (const font of fonts) {
    for (const name of [
      font.family,
      font.cssFamily,
      font.id,
      ...font.aliases,
    ]) {
      byName.set(normalizeFontName(name), font);
    }
  }
  return byName;
}

const CORE_BY_NAME = namesOf(BUNDLED_FONTS);
let LIBRARY_BY_NAME = new Map<string, BundledFont>();

/** Called once by `library.ts` as it loads. */
export function registerLibraryFonts(fonts: readonly BundledFont[]): void {
  for (const font of fonts) LIBRARY_BY_ID.set(font.id, font);
  LIBRARY_BY_NAME = namesOf(fonts);
}

/** Whether the font library has loaded. */
export function libraryFontsRegistered(): boolean {
  return LIBRARY_BY_ID.size > 0;
}

/** A family the code names by id; the id type rules out typos. */
export function bundledFont(id: BundledFontId): BundledFont {
  return BUNDLED_FONTS_BY_ID[id];
}

/** The family a kit's `FontRef.fileIds` entry names, if it is bundled. */
export function getBundledFont(id: string): BundledFont | undefined {
  return CORE_BY_ID.get(id) ?? LIBRARY_BY_ID.get(id);
}

/** The bundled family a CSS family name refers to, if the studio ships it. */
export function findBundledFont(name: string): BundledFont | undefined {
  const normalized = normalizeFontName(name);
  if (!normalized) return undefined;
  // A core face keeps a name both answer to.
  return CORE_BY_NAME.get(normalized) ?? LIBRARY_BY_NAME.get(normalized);
}

/** A CSS `font-family` value: the family, then the app's fallbacks. */
export function fontStack(font: BundledFont): string {
  return `"${font.cssFamily}", ${FONT_FALLBACKS[font.category]}`;
}

/** The kit reference for a bundled family (`FontRef.fileIds` holds its id). */
export function bundledFontRef(font: BundledFont): FontRef {
  return {
    family: font.cssFamily,
    source: 'bundled',
    fileIds: [font.id],
    weights: [...font.weights],
    fallback: FONT_FALLBACKS[font.category],
  };
}
