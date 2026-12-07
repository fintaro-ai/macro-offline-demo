import { LIBRARY_FONT_RECORDS, LIBRARY_UNICODE_RANGES } from './library-data';
import type { LibraryFontRecord } from './library-types';
import type { BundledFont, BundledFontRole } from './types';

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
