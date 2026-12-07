/** One woff2 file of a bundled family: one subset in one style. */
export type BundledFontFile = {
  /** File name inside `fonts/<id>/`. */
  file: string;
  subset: 'latin' | 'latin-ext';
  style: 'normal' | 'italic';
  /** CSS `font-weight` descriptor: a range (`'200 800'`) for variable files. */
  weight: string;
  unicodeRange: string;
  /** Compressed size, when the generator recorded it (library files). */
  bytes?: number;
};

export type BundledFontCategory =
  | 'sans-serif'
  | 'serif'
  | 'slab'
  | 'monospace'
  | 'display'
  | 'handwriting';

export type BundledFontRole = 'heading' | 'body' | 'mono';

/**
 * A font the studio can apply without the network. `provider: 'studio'`
 * families ship their files in `fonts/<id>/`; `provider: 'app'` families are
 * the faces the app already loads globally (`@fontsource-variable/*` in
 * `src/index.tsx`, Roboto Slab in `src/index.css`), so they need no
 * `@font-face` of their own.
 */
export type BundledFont = {
  /** Directory slug; also the id a kit's `FontRef.fileIds` names. */
  id: string;
  /**
   * `core` (default): the faces in `fonts/<id>/` the importer and pickers
   * offer. `library`: the font library in `fonts/library/<id>/`
   * (`library-list.ts`), offered by the font browser.
   */
  tier?: 'core' | 'library';
  /** Library families: the npm package and version the files come from. */
  source?: string;
  /** Display name, e.g. `Plus Jakarta Sans`. */
  family: string;
  /** The CSS family name to put in `font-family` (and `FontRef.family`). */
  cssFamily: string;
  provider: 'studio' | 'app';
  category: BundledFontCategory;
  /** Where the family suits a kit; pickers list it under these roles. */
  roles: readonly BundledFontRole[];
  variable: boolean;
  /** Variation axes kept in the files (`wght`, and `opsz` for display faces). */
  axes: readonly string[];
  weightRange: readonly [number, number];
  /** The 100-steps available (every step inside the range for variable files). */
  weights: readonly number[];
  italic: boolean;
  files: readonly BundledFontFile[];
  /** What loads an `app` family: its npm package, or `src/index.css`. */
  loadedBy?: string;
  designers: readonly string[];
  /** Roboto Slab is the one Apache-2.0 family (the app's own onboarding face). */
  license: {
    spdx: 'OFL-1.1' | 'Apache-2.0';
    file: 'OFL.txt' | 'LICENSE.txt';
    /** Core faces; a library family's notice is in its licence file. */
    copyright?: string;
  };
  /** Library families: compressed bytes of the latin files, for the browser. */
  bytes?: number;
  /** Other names sites use for this family (`Source Sans Pro`, `Inter var`). */
  aliases: readonly string[];
};
