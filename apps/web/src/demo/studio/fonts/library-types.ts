import type { LibraryCategory } from './library-list';

/** One woff2 file of a library family, as `scripts/build-font-library.ts` wrote it. */
export type LibraryFontFile = {
  /** File name inside `library/<id>/`. */
  file: string;
  subset: 'latin' | 'latin-ext';
  /** CSS `font-weight` descriptor: a range (`'100 900'`) for variable files. */
  weight: string;
  bytes: number;
};

/** A library family as generated into `library-data.ts`. */
export type LibraryFontRecord = {
  id: string;
  family: string;
  category: LibraryCategory;
  license: 'OFL-1.1' | 'Apache-2.0';
  /** The licence file's opening lines (its copyright notice). */
  copyright: string;
  /** The npm package and version the files are copied from. */
  source: string;
  variable: boolean;
  weightRange: readonly [number, number];
  weights: readonly number[];
  files: readonly LibraryFontFile[];
};
