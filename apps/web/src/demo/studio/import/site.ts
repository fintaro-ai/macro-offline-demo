import { err, Result, ResultAsync } from 'neverthrow';
import { z } from 'zod';
import type { BrandKitDraft } from '../engine/derive';
import type { ColorHex } from '../engine/types';
import { createPaintCascade, type PaintCascade } from './cascade';
import { isNeutral, type ParsedColor, parseColor } from './color';
import { type CssSheet, parseCss, parseDeclarationList } from './css';
import { buildBrandKitDraft, type ImportNote, type InlinedAsset } from './kit';
import {
  type IconLink,
  type LogoCandidate,
  type PageInfo,
  readPage,
  resolveUrl,
} from './page';
import { choosePalette, type Palette } from './palette';
import { rasterMimeType, rasterSize } from './raster';
import { resolveVariables, type StyleFacts, tallyStyles } from './styles';
import {
  imageDataUrl,
  type SanitizeOptions,
  sanitizeSvg,
  sanitizeSvgTree,
  svgAspect,
  svgColors,
  svgUsesCurrentColor,
} from './svg';

/** One fetched URL; `url` is the final address after redirects. */
export type FetchedResource = {
  url: string;
  ok: boolean;
  status: number;
  contentType: string;
  text(): Promise<string>;
  bytes(): Promise<Uint8Array>;
};

/**
 * Fetches one URL. The CLI passes a server-side fetch; the studio passes
 * whatever the page may use (or nothing, for pasted source). The importer
 * never fetches anything on its own.
 */
export type ResourceFetcher = (url: string) => Promise<FetchedResource>;

export type BrandImportError =
  | { kind: 'invalidUrl'; url: string }
  | { kind: 'fetchFailed'; url: string; status?: number; message?: string }
  | { kind: 'notHtml'; url: string; contentType: string };

export type BrandImport = {
  kit: BrandKitDraft;
  page: PageInfo;
  styles: StyleFacts;
  palette: Palette;
  notes: ImportNote[];
};

export type ImportOptions = {
  /** Fetches stylesheets, the manifest and logo files; without it only the markup is read. */
  fetcher?: ResourceFetcher;
  /** The page's address, for resolving relative links in pasted source. */
  baseUrl?: string;
  id?: string;
  now?: Date;
};

const MAX_STYLESHEETS = 12;
const MAX_IMPORTS = 6;
const MAX_CSS_BYTES = 3_000_000;
const MAX_ASSET_BYTES = 1_500_000;
const LOGO_CANDIDATES_TO_FETCH = 4;
const FETCH_CONCURRENCY = 4;

const WEB_MANIFEST_SCHEMA = z.object({
  name: z.string().optional(),
  short_name: z.string().optional(),
  theme_color: z.string().optional(),
  icons: z
    .array(
      z.object({
        src: z.string(),
        sizes: z.string().optional(),
        type: z.string().optional(),
        purpose: z.string().optional(),
      })
    )
    .optional(),
});

type WebManifest = z.infer<typeof WEB_MANIFEST_SCHEMA>;

/** Runs `task` over `items`, at most `limit` at a time, keeping the order. */
async function mapLimited<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker)
  );
  return results;
}

/** Fetches a URL; `undefined` for network errors and non-2xx answers. */
async function tryFetch(
  fetcher: ResourceFetcher,
  url: string
): Promise<FetchedResource | undefined> {
  const result = await ResultAsync.fromPromise(fetcher(url), () => undefined);
  if (result.isErr() || !result.value.ok) return undefined;
  return result.value;
}

async function tryText(resource: FetchedResource): Promise<string | undefined> {
  const result = await ResultAsync.fromPromise(
    resource.text(),
    () => undefined
  );
  return result.isOk() ? result.value : undefined;
}

async function tryBytes(
  resource: FetchedResource
): Promise<Uint8Array | undefined> {
  const result = await ResultAsync.fromPromise(
    resource.bytes(),
    () => undefined
  );
  return result.isOk() ? result.value : undefined;
}

async function fetchStylesheets(
  page: PageInfo,
  fetcher: ResourceFetcher | undefined,
  notes: ImportNote[]
): Promise<CssSheet[]> {
  const sheets = page.inlineCss.map((css) => parseCss(css));
  if (!fetcher) return sheets;

  const loadSheet = async (
    url: string
  ): Promise<{ url: string; sheet: CssSheet } | undefined> => {
    const resource = await tryFetch(fetcher, url);
    const css = resource ? await tryText(resource) : undefined;
    if (css === undefined || css.length > MAX_CSS_BYTES) {
      notes.push({ kind: 'stylesheetFailed', url });
      return undefined;
    }
    return { url: resource?.url ?? url, sheet: parseCss(css) };
  };

  const linked = (
    await mapLimited(
      page.stylesheetUrls.slice(0, MAX_STYLESHEETS),
      FETCH_CONCURRENCY,
      loadSheet
    )
  ).filter((entry): entry is { url: string; sheet: CssSheet } =>
    Boolean(entry)
  );

  // One level of @import, resolved against the sheet that imports it.
  const importUrls = linked
    .flatMap(({ url, sheet }) =>
      sheet.imports.map((href) => resolveUrl(href, url))
    )
    .filter(
      (url): url is string =>
        Boolean(url) && !/fonts\.googleapis\.com/.test(url ?? '')
    )
    .slice(0, MAX_IMPORTS);
  const imported = (
    await mapLimited(importUrls, FETCH_CONCURRENCY, loadSheet)
  ).filter((entry): entry is { url: string; sheet: CssSheet } =>
    Boolean(entry)
  );

  return [
    ...sheets,
    ...linked.map((entry) => entry.sheet),
    ...imported.map((entry) => entry.sheet),
  ];
}

async function fetchManifest(
  page: PageInfo,
  fetcher: ResourceFetcher | undefined
): Promise<{ manifest: WebManifest; url: string } | undefined> {
  if (!fetcher || !page.manifestUrl) return undefined;

  const resource = await tryFetch(fetcher, page.manifestUrl);
  const text = resource ? await tryText(resource) : undefined;
  if (!resource || !text) return undefined;

  const json = parseJson(text);
  if (json.isErr()) return undefined;
  const parsed = WEB_MANIFEST_SCHEMA.safeParse(json.value);
  return parsed.success
    ? { manifest: parsed.data, url: resource.url }
    : undefined;
}

const parseJson = Result.fromThrowable(
  (text: string): unknown => JSON.parse(text),
  () => undefined
);

function manifestIcons(
  manifest: WebManifest | undefined,
  manifestUrl: string | undefined
): IconLink[] {
  if (!manifest?.icons) return [];

  const icons: IconLink[] = [];
  for (const icon of manifest.icons) {
    // Maskable icons are cropped by the system; they make poor logos.
    if (
      icon.purpose &&
      !/any/.test(icon.purpose) &&
      /maskable|monochrome/.test(icon.purpose)
    )
      continue;
    const url = resolveUrl(icon.src, manifestUrl);
    if (!url) continue;

    let largest = 0;
    for (const match of (icon.sizes ?? '').matchAll(/(\d+)x(\d+)/g)) {
      largest = Math.max(largest, Number(match[1]), Number(match[2]));
    }
    if (icon.type === 'image/svg+xml' || /\.svg(\?|$)/i.test(url))
      largest = 1024;
    icons.push({
      url,
      rel: 'manifest',
      type: icon.type,
      sizes: icon.sizes,
      largest,
    });
  }
  return icons;
}

function isLightDrawing(svg: string): boolean {
  const colors = svgColors(svg);
  return colors.length > 0 && colors.every((color) => color.l > 0.75);
}

function svgAsset(svg: string): InlinedAsset {
  return { svg, aspect: svgAspect(svg), light: isLightDrawing(svg) };
}

/** Downloads one image and inlines it (sanitized SVG or a data URL). */
async function inlineImage(
  fetcher: ResourceFetcher,
  url: string,
  sanitize: (svg: string) => string | undefined
): Promise<InlinedAsset | undefined> {
  if (url.startsWith('data:')) return inlineDataUrl(url, sanitize);

  const resource = await tryFetch(fetcher, url);
  if (!resource) return undefined;

  const isSvg = /svg/i.test(resource.contentType) || /\.svg(\?|#|$)/i.test(url);
  if (isSvg) {
    const text = await tryText(resource);
    const svg =
      text && text.length <= MAX_ASSET_BYTES ? sanitize(text) : undefined;
    return svg ? svgAsset(svg) : undefined;
  }

  const bytes = await tryBytes(resource);
  if (!bytes || bytes.length === 0 || bytes.length > MAX_ASSET_BYTES)
    return undefined;

  const mimeType = rasterMimeType(bytes);
  if (!mimeType) return undefined;
  const size = rasterSize(bytes);
  return {
    dataUrl: imageDataUrl(mimeType, bytes),
    width: size?.width,
    height: size?.height,
    aspect: size && size.height > 0 ? size.width / size.height : undefined,
  };
}

function inlineDataUrl(
  url: string,
  sanitize: (svg: string) => string | undefined
): InlinedAsset | undefined {
  const svgMatch = url.match(/^data:image\/svg\+xml(;base64)?,(.*)$/i);
  if (!svgMatch) {
    return /^data:image\/(?:png|jpe?g|gif|webp|x-icon|vnd\.microsoft\.icon);base64,/i.test(
      url
    )
      ? { dataUrl: url }
      : undefined;
  }

  const decoded = svgMatch[1]
    ? atob(svgMatch[2])
    : decodeURIComponent(svgMatch[2]);
  const svg = sanitize(decoded);
  return svg ? svgAsset(svg) : undefined;
}

/** The favicon and app icons worth inlining: SVG, the largest raster, ICO. */
function iconsToFetch(icons: readonly IconLink[]): IconLink[] {
  const usable = icons.filter((icon) => icon.rel !== 'mask-icon');
  const byUrl = new Map(usable.map((icon) => [icon.url, icon]));
  const unique = [...byUrl.values()].sort((a, b) => b.largest - a.largest);

  const svg = unique.find(
    (icon) =>
      icon.largest >= 1024 && /svg/i.test(`${icon.type ?? ''} ${icon.url}`)
  );
  const large = unique.find((icon) => icon !== svg && icon.largest >= 150);
  const largest512 = unique.find(
    (icon) => icon !== svg && icon !== large && icon.largest >= 400
  );
  const small = unique.find(
    (icon) =>
      icon !== svg && icon !== large && icon.largest > 0 && icon.largest < 150
  );
  const unsized = unique.find((icon) => icon.largest === 0);
  return [svg, large, largest512, small ?? unsized].filter(
    (icon): icon is IconLink => Boolean(icon)
  );
}

/** Common icon locations, tried only when the page declares none. */
function wellKnownIcons(page: PageInfo): IconLink[] {
  if (!page.url) return [];
  const origin = new URL(page.url).origin;
  return [
    {
      url: `${origin}/favicon.svg`,
      rel: 'well-known',
      type: 'image/svg+xml',
      largest: 1024,
    },
    {
      url: `${origin}/apple-touch-icon.png`,
      rel: 'well-known',
      sizes: '180x180',
      largest: 180,
    },
    { url: `${origin}/favicon.ico`, rel: 'well-known', largest: 32 },
  ];
}

type AssetPlan = {
  logos: LogoCandidate[];
  icons: IconLink[];
};

/** Sanitizer settings shared by every logo of one import. */
type LogoSanitizing = {
  page: PageInfo;
  cascade: PaintCascade;
  base: Pick<SanitizeOptions, 'resolve'>;
  idPrefix: string;
};

/** An inline logo rebuilt with the paint the page's CSS gives it. */
function sanitizeInlineLogo(
  candidate: LogoCandidate,
  sanitizing: LogoSanitizing,
  prefix: string,
  rootOverride: Readonly<Record<string, string>> = {}
): string | undefined {
  if (!candidate.element) return undefined;
  const { cascade } = sanitizing;
  return sanitizeSvgTree(sanitizing.page.doc, candidate.element, {
    ...sanitizing.base,
    idPrefix: `${sanitizing.idPrefix}${prefix}`,
    styleOf: cascade.styleOf,
    rootStyle: { ...cascade.inheritedBy(candidate.element), ...rootOverride },
    definitions: candidate.definitions,
  });
}

async function inlineAssets(
  plan: AssetPlan,
  fetcher: ResourceFetcher | undefined,
  sanitizing: LogoSanitizing,
  notes: ImportNote[]
): Promise<Map<string, InlinedAsset>> {
  const assets = new Map<string, InlinedAsset>();
  const sanitize = (svg: string, prefix: string) =>
    sanitizeSvg(svg, {
      ...sanitizing.base,
      idPrefix: `${sanitizing.idPrefix}${prefix}`,
    });

  for (const [index, candidate] of plan.logos.entries()) {
    if (candidate.kind !== 'inline-svg') continue;
    const svg = sanitizeInlineLogo(candidate, sanitizing, `logo${index}-`);
    if (svg) assets.set(candidate.key, svgAsset(svg));
  }
  if (!fetcher) return assets;

  const downloads: { key: string; url: string; prefix: string }[] = [
    ...plan.logos
      .filter((candidate) => candidate.kind === 'image' && candidate.url)
      .map((candidate, index) => ({
        key: candidate.key,
        url: candidate.url ?? '',
        prefix: `logoimg${index}-`,
      })),
    ...plan.icons.map((icon, index) => ({
      key: icon.url,
      url: icon.url,
      prefix: `icon${index}-`,
    })),
  ];

  const results = await mapLimited(
    downloads,
    FETCH_CONCURRENCY,
    async (download) => ({
      download,
      asset: await inlineImage(fetcher, download.url, (svg) =>
        sanitize(svg, download.prefix)
      ),
    })
  );
  for (const { download, asset } of results) {
    if (asset) {
      assets.set(download.key, asset);
      continue;
    }
    // Guessed locations and script placeholders failing is expected, not news.
    const guessed = plan.icons.some(
      (icon) => icon.url === download.url && icon.rel === 'well-known'
    );
    if (!guessed && !download.url.startsWith('data:')) {
      notes.push({ kind: 'assetFailed', url: download.url });
    }
  }
  return assets;
}

/** Paint colours of the logo the kit will most likely use, for the palette. */
function logoColorsOf(
  plan: AssetPlan,
  assets: ReadonlyMap<string, InlinedAsset>
): ParsedColor[] {
  const colors: ParsedColor[] = [];
  for (const candidate of plan.logos) {
    const asset = assets.get(candidate.key);
    if (!asset?.svg || asset.light) continue;
    colors.push(...svgColors(asset.svg));
    if (colors.some((color) => !isNeutral(color))) break;
  }
  return colors;
}

/**
 * A light inline logo drawn in `currentColor` (white on a dark header) also
 * gets a dark version for light surfaces: the same drawing with the brand
 * colour (or the text colour, when the brand colour is too light) behind
 * `currentColor`.
 */
function addDarkVariants(
  plan: AssetPlan,
  assets: Map<string, InlinedAsset>,
  sanitizing: LogoSanitizing,
  palette: Palette
): void {
  const primary = parseColor(palette.colors.primary);
  const ink =
    primary && primary.l < 0.6 ? palette.colors.primary : palette.text;

  for (const [index, candidate] of plan.logos.entries()) {
    const asset = assets.get(candidate.key);
    if (!asset?.light || !asset.svg || !svgUsesCurrentColor(asset.svg))
      continue;

    const svg = sanitizeInlineLogo(candidate, sanitizing, `logo${index}d-`, {
      color: ink,
    });
    if (!svg) continue;
    const variant = svgAsset(svg);
    if (!variant.light)
      assets.set(candidate.key, { ...asset, darkVariant: variant });
  }
}

function brandSignals(
  page: PageInfo,
  manifest: WebManifest | undefined
): ColorHex[] {
  const themeColors = page.themeColors
    .filter((entry) => !entry.media || !/dark/i.test(entry.media))
    .map((entry) => entry.hex);
  const maskColors = page.icons
    .map((icon) => icon.color)
    .filter((color): color is ColorHex => Boolean(color));
  const manifestColor = manifest?.theme_color
    ? parseColor(manifest.theme_color)?.hex
    : undefined;
  return [
    ...themeColors,
    ...maskColors,
    ...(manifestColor ? [manifestColor] : []),
  ];
}

/**
 * Builds a kit draft from page source: pasted HTML, or HTML a fetcher
 * already loaded. With a fetcher it also loads the stylesheets, the web
 * manifest and the logo and icon files, and inlines those.
 */
export async function importBrandFromHtml(
  html: string,
  options: ImportOptions = {}
): Promise<BrandImport> {
  const notes: ImportNote[] = [];
  const page = readPage(html, options.baseUrl);
  const [sheets, manifestResult] = await Promise.all([
    fetchStylesheets(page, options.fetcher, notes),
    fetchManifest(page, options.fetcher),
  ]);

  const styles = tallyStyles(page, sheets);
  const manifest = manifestResult?.manifest;
  const declaredIcons = [
    ...page.icons,
    ...manifestIcons(manifest, manifestResult?.url),
  ];
  const icons = declaredIcons.length > 0 ? declaredIcons : wellKnownIcons(page);

  const resolve = (value: string) =>
    resolveVariables(value, (name) => styles.variables.get(name));
  const sanitizing: LogoSanitizing = {
    page,
    cascade: createPaintCascade(sheets, resolve, parseDeclarationList),
    base: { resolve },
    idPrefix: `${options.id ?? 'kit'}-`,
  };
  const plan: AssetPlan = {
    logos: page.logos.slice(0, LOGO_CANDIDATES_TO_FETCH),
    icons: iconsToFetch(icons),
  };
  const assets = await inlineAssets(plan, options.fetcher, sanitizing, notes);

  // Declared icons that are only script placeholders (an empty data: SVG)
  // leave no icon; the common file locations usually still have one.
  const extraIcons = icons.filter(
    (icon) => icon.rel === 'manifest' || icon.rel === 'well-known'
  );
  if (
    options.fetcher &&
    !plan.icons.some((icon) => assets.has(icon.url)) &&
    declaredIcons.length > 0
  ) {
    const fallback: AssetPlan = { logos: [], icons: wellKnownIcons(page) };
    const found = await inlineAssets(
      fallback,
      options.fetcher,
      sanitizing,
      notes
    );
    for (const [key, asset] of found) assets.set(key, asset);
    extraIcons.push(...fallback.icons);
  }

  const palette = choosePalette(styles, {
    themeColors: brandSignals(page, manifest),
    logoColors: logoColorsOf(plan, assets),
  });
  addDarkVariants(plan, assets, sanitizing, palette);

  const kit = buildBrandKitDraft({
    page: { ...page, logos: plan.logos },
    styles,
    palette,
    assets,
    manifestIcons: extraIcons,
    manifestName: manifest?.short_name ?? manifest?.name,
    notes,
    now: options.now ?? new Date(),
    id: options.id,
  });

  return { kit, page, styles, palette, notes };
}

/** Normalizes what a person typed (`fintaro.ai`) into an http(s) URL. */
export function normalizeSiteUrl(input: string): string | undefined {
  const trimmed = input.trim();
  if (!trimmed) return undefined;

  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}

async function loadSite(
  input: string,
  fetcher: ResourceFetcher,
  options: Omit<ImportOptions, 'fetcher' | 'baseUrl'>
): Promise<Result<BrandImport, BrandImportError>> {
  const url = normalizeSiteUrl(input);
  if (!url) return err({ kind: 'invalidUrl', url: input });

  const response = await ResultAsync.fromPromise(
    fetcher(url),
    (error): BrandImportError => ({
      kind: 'fetchFailed',
      url,
      message: String(error),
    })
  );
  if (response.isErr()) return err(response.error);

  const resource = response.value;
  if (!resource.ok)
    return err({ kind: 'fetchFailed', url, status: resource.status });
  if (resource.contentType && !/html|xml/i.test(resource.contentType)) {
    return err({ kind: 'notHtml', url, contentType: resource.contentType });
  }

  const html = await ResultAsync.fromPromise(
    resource.text(),
    (error): BrandImportError => ({
      kind: 'fetchFailed',
      url,
      message: String(error),
    })
  );
  if (html.isErr()) return err(html.error);

  return await ResultAsync.fromPromise(
    importBrandFromHtml(html.value, {
      ...options,
      fetcher,
      baseUrl: resource.url || url,
    }),
    (error): BrandImportError => ({
      kind: 'fetchFailed',
      url,
      message: String(error),
    })
  );
}

/** Fetches a website and builds a kit draft from it. */
export function importBrandFromUrl(
  input: string,
  fetcher: ResourceFetcher,
  options: Omit<ImportOptions, 'fetcher' | 'baseUrl'> = {}
): ResultAsync<BrandImport, BrandImportError> {
  return new ResultAsync(loadSite(input, fetcher, options));
}
