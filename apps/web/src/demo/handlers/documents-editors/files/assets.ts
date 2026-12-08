/**
 * The bytes of seeded files, by catalog key and locale: generated in the
 * page (PDFs, see `generate/pdf.ts`) or shipped under
 * `src/demo/assets/documents-editors/<key>.<locale>.<ext>` (Word, PowerPoint,
 * Excel and image samples made with python-docx, python-pptx, openpyxl and
 * Pillow; Photoshop, Illustrator and Figma samples made with Macro's own
 * engines by `scripts/design-samples.ts`; `<key>.<ext>` serves both
 * locales). Shipped files load through their `?url` asset, so the
 * packaging step can inline or serve them.
 */
import { ids } from '../../../store/ids';
import type { DemoLocale } from '../../../store/types';

type Generator = (locale: DemoLocale) => Promise<Blob> | Blob;

const GENERATORS = new Map<string, Generator>();

const SHIPPED = import.meta.glob<string>(
  '../../../assets/documents-editors/*',
  { query: '?url', import: 'default' }
);

/**
 * PDF renditions of the shipped Word files
 * (`renditions/<key>.<locale>.pdf`, made by `source/build.py`): the PDF
 * viewer opens a Word document through the PDF the server converts it to.
 */
const RENDITIONS = import.meta.glob<string>(
  '../../../assets/documents-editors/renditions/*.pdf',
  { query: '?url', import: 'default' }
);

const CACHE = new Map<string, Promise<Blob | undefined>>();

let ASSET_BY_ID: Map<string, string> | undefined;

const TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  png: 'image/png',
  jpg: 'image/jpeg',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  psd: 'image/vnd.adobe.photoshop',
  ai: 'application/postscript',
  fig: 'application/x-figma',
};

export function registerAssetGenerator(key: string, generate: Generator): void {
  GENERATORS.set(key, generate);
  ASSET_BY_ID = undefined;
}

/** The shipped file for `key`: its source path and its `?url` loader. */
function shippedEntry(
  key: string,
  locale: DemoLocale
): [path: string, url: () => Promise<string>] | undefined {
  const prefix = '../../../assets/documents-editors/';
  const entries = Object.entries(SHIPPED);
  const localized = entries.find(([path]) =>
    path.startsWith(`${prefix}${key}.${locale}.`)
  );
  if (localized) return localized;
  return entries.find(([path]) => {
    const name = path.slice(prefix.length);
    return name.startsWith(`${key}.`) && name.split('.').length === 2;
  });
}

/**
 * The media type of a shipped file, from its source name: a built page
 * inlines small files as `data:` URLs, which carry no file extension, and an
 * SVG without `image/svg+xml` does not render.
 */
export function shippedType(path: string): string {
  const extension = path.split('.').pop()?.toLowerCase() ?? '';
  return TYPES[extension] ?? 'application/octet-stream';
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
  const entry = shippedEntry(key, locale);
  if (!entry) return undefined;
  const [path, url] = entry;
  const response = await fetch(await url());
  if (!response.ok) return undefined;
  return new Blob([await response.arrayBuffer()], {
    type: contentType || shippedType(path),
  });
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

function renditionPath(key: string, locale: DemoLocale) {
  return RENDITIONS[
    `../../../assets/documents-editors/renditions/${key}.${locale}.pdf`
  ];
}

export function hasRendition(key: string, locale: DemoLocale): boolean {
  return renditionPath(key, locale) !== undefined;
}

/** The PDF a shipped Word file converts to, when one is shipped. */
export function renditionBlob(
  key: string,
  locale: DemoLocale
): Promise<Blob | undefined> {
  const cacheKey = `rendition:${key}:${locale}`;
  let cached = CACHE.get(cacheKey);
  if (!cached) {
    cached = (async () => {
      const url = renditionPath(key, locale);
      if (!url) return undefined;
      const response = await fetch(await url());
      if (!response.ok) return undefined;
      return new Blob([await response.arrayBuffer()], { type: TYPES.pdf });
    })();
    CACHE.set(cacheKey, cached);
    cached.catch(() => CACHE.delete(cacheKey));
  }
  return cached;
}

/** Every key with a generator or shipped file. */
export function assetKeys(): string[] {
  const prefix = '../../../assets/documents-editors/';
  const shipped = Object.keys(SHIPPED).map(
    (path) => path.slice(prefix.length).split('.')[0] ?? ''
  );
  return [...new Set([...GENERATORS.keys(), ...shipped])].filter(Boolean);
}

/** The asset for a document whose id is `ids.uuid('doc:<key>')`. */
export function assetKeyForDocument(documentId: string): string | undefined {
  if (!ASSET_BY_ID) {
    ASSET_BY_ID = new Map(
      assetKeys().map((key) => [ids.uuid(`doc:${key}`), key])
    );
  }
  return ASSET_BY_ID.get(documentId);
}

export function hasAsset(key: string, locale: DemoLocale): boolean {
  return GENERATORS.has(key) || shippedEntry(key, locale) !== undefined;
}
