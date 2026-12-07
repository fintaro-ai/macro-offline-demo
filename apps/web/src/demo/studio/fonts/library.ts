/**
 * The font library: ~150 families in `library/<id>/` (`library-list.ts`,
 * generated into `library-data.ts`). Importing this module registers them
 * with the lookups in `index.ts` and the `@font-face` rules in
 * `font-faces.ts`. Only the studio imports it, and boot loads it lazily for
 * a kit that names one of its families, so the startup bundle stays free of
 * it.
 */
import { registerLibraryAssets } from './font-faces';
import { BUNDLED_FONTS, registerLibraryFonts } from './index';
import { LIBRARY_FONT_RECORDS, LIBRARY_UNICODE_RANGES } from './library-data';
import type { LibraryFontRecord } from './library-types';
import type { BundledFont, BundledFontRole } from './types';

const FILE_URLS = import.meta.glob<string>('./library/*/*.woff2', {
  query: '?url',
  import: 'default',
  eager: true,
});

const LICENSE_TEXTS = import.meta.glob<string>(
  ['./library/*/OFL.txt', './library/*/LICENSE.txt'],
  { query: '?raw', import: 'default' }
);

function rolesOf(record: LibraryFontRecord): readonly BundledFontRole[] {
  if (record.category === 'monospace') return ['mono'];
  if (record.category === 'display' || record.category === 'handwriting') {
    return ['heading'];
  }
  return ['heading', 'body'];
}

function toBundledFont(record: LibraryFontRecord): BundledFont {
  return {
    id: record.id,
    tier: 'library',
    source: record.source,
    family: record.family,
    cssFamily: record.family,
    provider: 'studio',
    category: record.category,
    roles: rolesOf(record),
    variable: record.variable,
    axes: record.variable ? ['wght'] : [],
    weightRange: record.weightRange,
    weights: record.weights,
    italic: false,
    files: record.files.map((file) => ({
      file: file.file,
      subset: file.subset,
      style: 'normal',
      weight: file.weight,
      unicodeRange: LIBRARY_UNICODE_RANGES[file.subset],
      bytes: file.bytes,
    })),
    designers: [],
    license: {
      spdx: record.license,
      // The notice is in the licence file beside the woff2.
      file: record.license === 'OFL-1.1' ? 'OFL.txt' : 'LICENSE.txt',
    },
    bytes: record.files
      .filter((file) => file.subset === 'latin')
      .reduce((sum, file) => sum + file.bytes, 0),
    aliases: [],
  };
}

/** The font library (`library-list.ts`), in its generated order. */
export const LIBRARY_FONTS: readonly BundledFont[] =
  LIBRARY_FONT_RECORDS.map(toBundledFont);

/** Every family the studio can apply offline: the core faces and the font library. */
export const ALL_BUNDLED_FONTS: readonly BundledFont[] = [
  ...BUNDLED_FONTS,
  ...LIBRARY_FONTS,
];

registerLibraryFonts(LIBRARY_FONTS);
registerLibraryAssets({
  fonts: LIBRARY_FONTS,
  fileUrls: FILE_URLS,
  licenses: LICENSE_TEXTS,
});
