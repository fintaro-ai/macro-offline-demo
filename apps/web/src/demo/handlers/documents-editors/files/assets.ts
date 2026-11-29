/**
 * The bytes of seeded files, by catalog key and locale: generated in the
 * page (PDFs, see `generate/pdf.ts`) or shipped under
 * `src/demo/assets/documents-editors/<key>.<locale>.<ext>` (Word, PowerPoint,
 * Excel and image samples made with python-docx, python-pptx, openpyxl and
 * Pillow; `<key>.<ext>` serves both locales). Shipped files load through
 * their `?url` asset, so the packaging step can inline or serve them.
 */
import type { DemoLocale } from '../../../store/types';

type Generator = (locale: DemoLocale) => Promise<Blob> | Blob;

const GENERATORS = new Map<string, Generator>();

const SHIPPED = import.meta.glob<string>(
  '../../../assets/documents-editors/*',
  { query: '?url', import: 'default' }
);

const CACHE = new Map<string, Promise<Blob | undefined>>();

export function registerAssetGenerator(key: string, generate: Generator): void {
  GENERATORS.set(key, generate);
}

function shippedPath(key: string, locale: DemoLocale): (() => Promise<string>) | undefined {
  const prefix = '../../../assets/documents-editors/';
  const entries = Object.entries(SHIPPED);
  const localized = entries.find(([path]) =>
    path.startsWith(`${prefix}${key}.${locale}.`)
  );
  if (localized) return localized[1];
  const plain = entries.find(([path]) => {
    const name = path.slice(prefix.length);
    return name.startsWith(`${key}.`) && name.split('.').length === 2;
  });
  return plain?.[1];
}

async function load(
  key: string,
  locale: DemoLocale,
  contentType: string
): Promise<Blob | undefined> {
  const generate = GENERATORS.get(key);
  if (generate) {
    const blob = await generate(locale);
    return new Blob([blob], { type: contentType || blob.type });
  }
  const url = shippedPath(key, locale);
  if (!url) return undefined;
  const response = await fetch(await url());
  if (!response.ok) return undefined;
  return new Blob([await response.arrayBuffer()], { type: contentType });
}

export function assetBlob(
  key: string,
  locale: DemoLocale,
  contentType: string
): Promise<Blob | undefined> {
  const cacheKey = `${key}:${locale}`;
  let cached = CACHE.get(cacheKey);
  if (!cached) {
    cached = load(key, locale, contentType);
    CACHE.set(cacheKey, cached);
    cached.catch(() => CACHE.delete(cacheKey));
  }
  return cached;
}

export function hasAsset(key: string, locale: DemoLocale): boolean {
  return GENERATORS.has(key) || shippedPath(key, locale) !== undefined;
}
