import { describe, expect, it } from 'vitest';
import { bundledEntries, catalogEntries, queryEntries } from './browse';
import {
  CATALOG_STORAGE_KEY,
  catalogFileUrl,
  catalogLoadable,
  catalogWeights,
  isFontCatalogUrl,
  parseCatalog,
  readCatalogEnabled,
  writeCatalogEnabled,
} from './catalog';

const ROW = {
  id: 'abel',
  family: 'Abel',
  subsets: ['latin'],
  weights: [400],
  styles: ['normal'],
  category: 'sans-serif',
  license: 'OFL-1.1',
};

describe('isFontCatalogUrl', () => {
  it('accepts the family list and latin face files only', () => {
    expect(isFontCatalogUrl('https://api.fontsource.org/v1/fonts')).toBe(true);
    expect(isFontCatalogUrl(catalogFileUrl('abel', 400))).toBe(true);
  });

  it.each([
    'https://api.fontsource.org/v1/fonts?subsets=latin',
    'https://api.fontsource.org/v1/fonts/abel',
    'https://api.fontsource.org/v1/fonts#x',
    'https://user:pw@api.fontsource.org/v1/fonts',
    'http://api.fontsource.org/v1/fonts',
    'https://cdn.jsdelivr.net/npm/anything',
    'https://cdn.jsdelivr.net/fontsource/fonts/abel@latest/cyrillic-400-normal.woff2',
    'https://cdn.jsdelivr.net/fontsource/fonts/../x@latest/latin-400-normal.woff2',
    'https://cdn.jsdelivr.net.example.com/fontsource/fonts/abel@latest/latin-400-normal.woff2',
    'not a url',
  ])('refuses %s', (url) => {
    expect(isFontCatalogUrl(url)).toBe(false);
  });
});

describe('parseCatalog', () => {
  it('keeps latin families with a normal style and maps categories', () => {
    const families = parseCatalog(
      [
        ROW,
        {
          ...ROW,
          id: 'josefin-slab',
          family: 'Josefin Slab',
          category: 'serif',
        },
        { ...ROW, id: 'odd', family: 'Odd', category: 'other' },
        { ...ROW, id: 'code', family: 'Code', category: 'monospace' },
        { ...ROW, id: 'hand', family: 'Hand', category: 'handwriting' },
        { ...ROW, id: 'cyr', family: 'Cyr', subsets: ['cyrillic'] },
        { ...ROW, id: 'ital', family: 'Ital', styles: ['italic'] },
        { ...ROW, id: 'BAD ID', family: 'Bad' },
        { id: 'missing' },
        'junk',
      ],
      new Set()
    );
    expect(families.map((family) => [family.id, family.category])).toEqual([
      ['abel', 'sans-serif'],
      ['josefin-slab', 'slab'],
      ['odd', 'display'],
      ['code', 'monospace'],
      ['hand', 'handwriting'],
    ]);
  });

  it('skips families the bundle already has, and non-arrays', () => {
    expect(parseCatalog([ROW], new Set(['abel']))).toEqual([]);
    expect(parseCatalog({ fonts: [ROW] }, new Set())).toEqual([]);
  });
});

describe('catalogWeights', () => {
  it('picks the regular weight and a bold one', () => {
    expect(catalogWeights([100, 400, 700, 900])).toEqual([400, 700]);
    expect(catalogWeights([300, 600])).toEqual([300, 600]);
    expect(catalogWeights([400])).toEqual([400]);
    expect(catalogWeights([])).toEqual([]);
  });
});

describe('catalogLoadable', () => {
  it('loads the regular face first from jsDelivr', () => {
    const [family] = parseCatalog([{ ...ROW, weights: [400, 700] }], new Set());
    if (!family) throw new Error('no family');
    expect(catalogLoadable(family)).toEqual({
      key: 'catalog:abel',
      cssFamily: 'Abel',
      source: 'catalog',
      faces: [
        { weight: '400', url: catalogFileUrl('abel', 400) },
        { weight: '700', url: catalogFileUrl('abel', 700) },
      ],
    });
  });
});

describe('catalog switch', () => {
  it('is off by default and remembered per browser', () => {
    localStorage.removeItem(CATALOG_STORAGE_KEY);
    expect(readCatalogEnabled()).toBe(false);
    writeCatalogEnabled(true);
    expect(readCatalogEnabled()).toBe(true);
    writeCatalogEnabled(false);
    expect(localStorage.getItem(CATALOG_STORAGE_KEY)).toBeNull();
  });
});

describe('queryEntries', () => {
  const entries = [
    ...bundledEntries(),
    ...catalogEntries(parseCatalog([ROW], new Set())),
  ];

  it('finds families by a folded name, names starting with it first', () => {
    const found = queryEntries(entries, {
      text: 'LORA',
      category: 'all',
      sort: 'popular',
    });
    expect(found[0]?.family).toBe('Lora');
    expect(
      found.every((entry) => entry.family.toLowerCase().includes('lora'))
    ).toBe(true);
  });

  it('filters by category', () => {
    const serif = queryEntries(entries, {
      text: '',
      category: 'serif',
      sort: 'popular',
    });
    expect(serif.length).toBeGreaterThan(10);
    expect(serif.every((entry) => entry.category === 'serif')).toBe(true);
  });

  it('sorts A–Z, and puts catalog families after bundled ones by popularity', () => {
    const byName = queryEntries(entries, {
      text: '',
      category: 'all',
      sort: 'name',
    });
    const names = byName.map((entry) => entry.family);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')));
    const popular = queryEntries(entries, {
      text: '',
      category: 'all',
      sort: 'popular',
    });
    expect(popular.at(-1)?.source).toBe('catalog');
    expect(popular[0]?.source).toBe('bundled');
  });
});

describe('bundledEntries', () => {
  it('gives library faces their recorded size, for the load span', () => {
    const garamond = bundledEntries().find(
      (entry) => entry.key === 'bundled:eb-garamond'
    );
    const faces = garamond?.loadable.faces ?? [];
    expect(faces.length).toBeGreaterThan(0);
    expect(faces.every((face) => (face.bytes ?? 0) > 0)).toBe(true);
  });
});
