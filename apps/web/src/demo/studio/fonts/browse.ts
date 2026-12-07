/**
 * The font browser's model: one entry per family the studio can preview,
 * from the bundle (core faces and the library) and, once turned on, the
 * online catalog; search, category filter and sort. Pure.
 */
import { type CatalogFamily, catalogLoadable } from './catalog';
import { bundledFontFileUrl } from './font-faces';
import { BUNDLED_FONTS } from './index';
import { ALL_BUNDLED_FONTS } from './library';
import { LIBRARY_FAMILIES, POPULAR_FIRST } from './library-list';
import type { LoadableFace, LoadableFont } from './loader';
import type {
  BundledFont,
  BundledFontCategory,
  BundledFontRole,
} from './types';

export type FontCategoryFilter = 'all' | BundledFontCategory;
export type FontSort = 'popular' | 'name';

export const FONT_CATEGORY_FILTERS: readonly FontCategoryFilter[] = [
  'all',
  'sans-serif',
  'serif',
  'slab',
  'monospace',
  'display',
  'handwriting',
];

export type FontEntry = {
  /** Unique across sources (`bundled:<id>`, `catalog:<id>`). */
  key: string;
  family: string;
  category: BundledFontCategory;
  license: string;
  roles: readonly BundledFontRole[];
  /** Lower is more popular. */
  rank: number;
  loadable: LoadableFont;
} & (
  | { source: 'bundled'; font: BundledFont }
  | { source: 'catalog'; catalog: CatalogFamily }
);

/** Faces of a bundled family to load: the regular one, then a bold one. */
export function bundledFaces(font: BundledFont): LoadableFace[] {
  const latin = font.files.filter((file) => file.subset === 'latin');
  const byWeight = (weight: number) =>
    latin.find((file) => {
      const [low, high] = file.weight.split(' ').map(Number);
      return high === undefined
        ? low === weight
        : low <= weight && weight <= high;
    });
  const regular = byWeight(400) ?? latin[0];
  const bold = [700, 600, 800, 500]
    .map(byWeight)
    .find((file) => file !== undefined && file !== regular);
  if (!regular) {
    // An app-provided face (`provider: 'app'`): the app already loads it.
    return [{ weight: '400' }, { weight: '700' }];
  }
  const face = (file: (typeof latin)[number]): LoadableFace => ({
    weight: file.weight,
    url: bundledFontFileUrl(font, file.file),
    // Resource Timing is empty on file:// and once its buffer is full.
    bytes: file.bytes,
  });
  return bold ? [face(regular), face(bold)] : [face(regular)];
}

export function bundledLoadable(font: BundledFont): LoadableFont {
  return {
    key: `bundled:${font.id}`,
    cssFamily: font.cssFamily,
    source: 'bundled',
    faces: bundledFaces(font),
  };
}

/** Category order inside "Popular" after the explicit head of the list. */
function fallbackRanks(): Map<string, number> {
  const ranks = new Map<string, number>();
  POPULAR_FIRST.forEach((id, index) => {
    if (!ranks.has(id)) ranks.set(id, index);
  });
  let next = POPULAR_FIRST.length;
  for (const font of BUNDLED_FONTS) {
    if (!ranks.has(font.id)) ranks.set(font.id, next++);
  }
  // Interleave the library's categories, so "Popular" mixes them.
  const lists = Object.values(LIBRARY_FAMILIES);
  const longest = Math.max(...lists.map((list) => list.length));
  for (let index = 0; index < longest; index++) {
    for (const list of lists) {
      const id = list[index];
      if (id && !ranks.has(id)) ranks.set(id, next++);
    }
  }
  return ranks;
}

const RANKS = fallbackRanks();
const CATALOG_RANK = 100_000;

/** Every bundled family as a browser entry. */
export function bundledEntries(): FontEntry[] {
  return ALL_BUNDLED_FONTS.map((font) => ({
    key: `bundled:${font.id}`,
    family: font.family,
    category: font.id === 'roboto-slab' ? 'slab' : font.category,
    license: font.license.spdx,
    roles: font.roles,
    rank: RANKS.get(font.id) ?? CATALOG_RANK - 1,
    loadable: bundledLoadable(font),
    source: 'bundled',
    font,
  }));
}

/** Catalog families as browser entries, after every bundled one in "Popular". */
export function catalogEntries(
  families: readonly CatalogFamily[]
): FontEntry[] {
  return families.map((catalog) => ({
    key: `catalog:${catalog.id}`,
    family: catalog.family,
    category: catalog.category,
    license: catalog.license,
    roles: catalog.category === 'monospace' ? ['mono'] : ['heading', 'body'],
    rank: CATALOG_RANK,
    loadable: catalogLoadable(catalog),
    source: 'catalog',
    catalog,
  }));
}

/** Lower case, accents removed, so `Fira` finds `Fira Sans` and `Doré` `dore`. */
function fold(text: string): string {
  return text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export type FontQuery = {
  text: string;
  category: FontCategoryFilter;
  sort: FontSort;
};

/** The entries a query shows, in its order. Names starting with the text lead. */
export function queryEntries(
  entries: readonly FontEntry[],
  query: FontQuery
): FontEntry[] {
  const text = fold(query.text.trim());
  const matches = entries.filter(
    (entry) =>
      (query.category === 'all' || entry.category === query.category) &&
      (!text || fold(entry.family).includes(text))
  );
  const byName = (a: FontEntry, b: FontEntry) =>
    a.family.localeCompare(b.family, 'en');
  const order =
    query.sort === 'name'
      ? byName
      : (a: FontEntry, b: FontEntry) => a.rank - b.rank || byName(a, b);
  const startsWith = (entry: FontEntry) =>
    text && fold(entry.family).startsWith(text) ? 0 : 1;
  return matches.sort((a, b) => startsWith(a) - startsWith(b) || order(a, b));
}
