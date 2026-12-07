/**
 * The optional online catalog of every open-source family Fontsource hosts
 * (~1,800): its family list from the Fontsource API and each face's latin
 * woff2 from jsDelivr. The studio loads it only after a person turns it on
 * (`catalogEnabled`), per browser; the plain demo and the studio by default
 * never contact either host. Requests carry no cookies, referrer, query or
 * anything about the person or the workspace (`runtime/network.ts`,
 * `fetchFontCatalog`, refuses every other address). Pure apart from storage.
 */
import { z } from 'zod';
import type { LoadableFont } from './loader';
import type { BundledFontCategory } from './types';

export const FONT_CATALOG_API_ORIGIN = 'https://api.fontsource.org';
export const FONT_CATALOG_CDN_ORIGIN = 'https://cdn.jsdelivr.net';
export const FONT_CATALOG_LIST_URL = `${FONT_CATALOG_API_ORIGIN}/v1/fonts`;

const LIST_PATH = '/v1/fonts';
const FILE_PATH =
  /^\/fontsource\/fonts\/[a-z0-9][a-z0-9-]*@latest\/latin-[1-9]00-normal\.woff2$/;

/** Whether the browser may keep the catalog on (`localStorage`, per browser). */
export const CATALOG_STORAGE_KEY = 'macro-demo:studio-font-catalog';

export type CatalogFamily = {
  id: string;
  family: string;
  category: BundledFontCategory;
  license: string;
  weights: readonly number[];
};

/**
 * Whether `url` is one of the catalog's addresses, exactly: the family list,
 * or one latin face file of a family. https only, no port, credentials,
 * query or fragment.
 */
export function isFontCatalogUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    return false;
  }
  if (parsed.origin === FONT_CATALOG_API_ORIGIN) {
    return parsed.pathname === LIST_PATH;
  }
  return (
    parsed.origin === FONT_CATALOG_CDN_ORIGIN && FILE_PATH.test(parsed.pathname)
  );
}

/** The latin woff2 of one weight of a catalog family. */
export function catalogFileUrl(id: string, weight: number): string {
  return `${FONT_CATALOG_CDN_ORIGIN}/fontsource/fonts/${id}@latest/latin-${weight}-normal.woff2`;
}

const CATALOG_ROW = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  family: z.string().min(1).max(120),
  subsets: z.array(z.string()),
  weights: z.array(z.number().int().min(100).max(900)),
  styles: z.array(z.string()),
  category: z.string(),
  license: z.string(),
});

function categoryOf(id: string, category: string): BundledFontCategory {
  if (category === 'monospace') return 'monospace';
  if (category === 'handwriting') return 'handwriting';
  if (category === 'display' || category === 'other') return 'display';
  if (/(^|-)slab(-|$)/.test(id)) return 'slab';
  if (category === 'serif') return 'serif';
  return 'sans-serif';
}

/**
 * The catalog's families that the studio can show: a latin subset, a normal
 * style and at least one weight; `skip` lists ids the bundle already has
 * (the browser shows those from the bundle). Malformed rows are dropped.
 */
export function parseCatalog(
  json: unknown,
  skip: ReadonlySet<string>
): CatalogFamily[] {
  if (!Array.isArray(json)) return [];
  const families: CatalogFamily[] = [];
  for (const raw of json) {
    const row = CATALOG_ROW.safeParse(raw);
    if (!row.success) continue;
    const entry = row.data;
    if (skip.has(entry.id)) continue;
    if (!entry.subsets.includes('latin')) continue;
    if (!entry.styles.includes('normal') || entry.weights.length === 0) {
      continue;
    }
    families.push({
      id: entry.id,
      family: entry.family,
      category: categoryOf(entry.id, entry.category),
      license: entry.license,
      weights: [...entry.weights].sort((a, b) => a - b),
    });
  }
  return families;
}

/** The regular weight (400, else the nearest) and a bold one, if the family has it. */
export function catalogWeights(weights: readonly number[]): number[] {
  const nearest = (target: number) =>
    [...weights].sort(
      (a, b) => Math.abs(a - target) - Math.abs(b - target) || a - b
    )[0];
  const regular = nearest(400);
  if (regular === undefined) return [];
  const bold = [700, 600, 800, 500, 900].find(
    (weight) => weight !== regular && weights.includes(weight)
  );
  return bold ? [regular, bold] : [regular];
}

/** A catalog family as the loader loads it: regular first, then bold. */
export function catalogLoadable(family: CatalogFamily): LoadableFont {
  return {
    key: `catalog:${family.id}`,
    cssFamily: family.family,
    source: 'catalog',
    faces: catalogWeights(family.weights).map((weight) => ({
      weight: String(weight),
      url: catalogFileUrl(family.id, weight),
    })),
  };
}

/** Whether this browser turned the catalog on. */
export function readCatalogEnabled(): boolean {
  try {
    return localStorage.getItem(CATALOG_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

export function writeCatalogEnabled(on: boolean): void {
  try {
    if (on) localStorage.setItem(CATALOG_STORAGE_KEY, 'on');
    else localStorage.removeItem(CATALOG_STORAGE_KEY);
  } catch {
    // Storage blocked: the catalog stays on for this visit only.
  }
}
