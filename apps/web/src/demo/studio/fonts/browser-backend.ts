import { Telemetry } from '@macro-inc/observability';
import { err, ok, type Result, ResultAsync } from 'neverthrow';
import { fetchFontCatalog } from '../../runtime/network';
import {
  type CatalogFamily,
  FONT_CATALOG_LIST_URL,
  parseCatalog,
} from './catalog';
import { ensureBundledFontFaces } from './font-faces';
import { ALL_BUNDLED_FONTS } from './library';
import {
  createFontLoader,
  type FontBackend,
  type FontLoader,
  type LoadableFont,
} from './loader';

/** The weight to ask `document.fonts.load` for: a range's 400, clamped into it. */
function probeWeight(weight: string): number {
  const [low, high] = weight.split(' ').map(Number);
  if (high === undefined) return low;
  return Math.min(Math.max(400, low), high);
}

/** The transferred size of a file the page fetched, when the browser reports it. */
function resourceBytes(url: string | undefined): number {
  if (!url || typeof performance === 'undefined') return 0;
  const absolute = new URL(url, location.href).href;
  const entry = performance
    .getEntriesByName(absolute)
    .find(
      (candidate): candidate is PerformanceResourceTiming =>
        'encodedBodySize' in candidate
    );
  return entry?.encodedBodySize ?? 0;
}

/** Catalog faces kept in `document.fonts` before the oldest unused one goes. */
export const CATALOG_FACE_LIMIT = 150;

let keptFamilies: () => readonly string[] = () => [];

/**
 * The families whose catalog faces are never evicted: the kit's and the
 * one previewed. The font library sets it while it is open.
 */
export function keepCatalogFamilies(families: () => readonly string[]): void {
  keptFamilies = families;
}

/** The page's own font backend: `@font-face` rules, the catalog fetch, `FontFace`. */
export function browserFontBackend(
  doc: Document = document,
  options: { limit?: number } = {}
): FontBackend {
  const limit = options.limit ?? CATALOG_FACE_LIMIT;
  // Catalog faces by `family|weight`, oldest use first.
  const faces = new Map<
    string,
    { face: FontFace; family: string; weight: string }
  >();
  const evictListeners: Array<(family: string, weight: string) => void> = [];
  const evict = () => {
    if (faces.size <= limit) return;
    const kept = new Set(keptFamilies());
    for (const [key, entry] of faces) {
      if (faces.size <= limit) return;
      if (kept.has(entry.family)) continue;
      doc.fonts.delete(entry.face);
      faces.delete(key);
      for (const listener of evictListeners) {
        listener(entry.family, entry.weight);
      }
    }
  };
  return {
    loadRegistered: async (family, weight, signal) => {
      ensureBundledFontFaces(doc);
      const faces = await doc.fonts.load(
        `${probeWeight(weight)} 16px "${family}"`,
        'Aa'
      );
      if (signal.aborted) throw new Error('aborted');
      if (faces.length === 0) throw new Error(`no face for ${family}`);
      return 0;
    },
    fetchFile: async (url, signal) => {
      const response = await fetchFontCatalog(url, signal);
      if (!response.ok) throw new Error(`font file: ${response.status}`);
      return await response.arrayBuffer();
    },
    addFace: async (family, data, weight, signal) => {
      const key = `${family}|${weight}`;
      const existing = faces.get(key);
      if (existing) {
        faces.delete(key);
        faces.set(key, existing);
        return;
      }
      const face = new FontFace(family, data, {
        weight,
        style: 'normal',
        display: 'swap',
      });
      await face.load();
      if (signal.aborted) throw new Error('aborted');
      doc.fonts.add(face);
      faces.set(key, { face, family, weight });
      evict();
    },
    touchFace: (family, weight) => {
      const key = `${family}|${weight}`;
      const entry = faces.get(key);
      if (!entry) return;
      faces.delete(key);
      faces.set(key, entry);
    },
    onFaceEvicted: (listener) => {
      evictListeners.push(listener);
    },
    resourceBytes,
    now: () => performance.now(),
    span: (name) => Telemetry.span(name),
  };
}

let pageLoader: FontLoader | undefined;

/** One loader per page, so a face loads once whichever list asks for it. */
export function pageFontLoader(): FontLoader {
  pageLoader ??= createFontLoader(browserFontBackend());
  return pageLoader;
}

export type CatalogLoadError = { kind: 'failed'; reason: string };

let catalogList: Promise<Result<CatalogFamily[], CatalogLoadError>> | undefined;

async function fetchCatalogList(): Promise<
  Result<CatalogFamily[], CatalogLoadError>
> {
  return await Telemetry.span('studio.font_catalog.load', async (span) => {
    const started = performance.now();
    const response = await ResultAsync.fromPromise(
      fetchFontCatalog(FONT_CATALOG_LIST_URL),
      (error): CatalogLoadError => ({ kind: 'failed', reason: String(error) })
    );
    if (response.isErr() || !response.value.ok) {
      span.setAttr('font_catalog.outcome', 'failed');
      return err(
        response.isErr()
          ? response.error
          : { kind: 'failed', reason: `status ${response.value.status}` }
      );
    }
    const body = await ResultAsync.fromPromise(
      response.value.json() as Promise<unknown>,
      (error): CatalogLoadError => ({ kind: 'failed', reason: String(error) })
    );
    if (body.isErr()) {
      span.setAttr('font_catalog.outcome', 'failed');
      return err(body.error);
    }
    const skip = new Set(ALL_BUNDLED_FONTS.map((font) => font.id));
    const families = parseCatalog(body.value, skip);
    span.setAttr('font_catalog.outcome', 'loaded');
    span.setAttr('font_catalog.families', families.length);
    span.setAttr(
      'font_catalog.duration_ms',
      Math.round(performance.now() - started)
    );
    return ok(families);
  });
}

/**
 * The catalog's families, fetched once per page after the person turned the
 * catalog on; a failed fetch is forgotten so "Try again" fetches anew.
 */
export async function loadCatalogList(): Promise<
  Result<CatalogFamily[], CatalogLoadError>
> {
  catalogList ??= fetchCatalogList();
  const result = await catalogList;
  if (result.isErr()) catalogList = undefined;
  return result;
}

/** A catalog face's file, kept in the person's own font store on a pick. */
export type DownloadedFace = { weight: string; file: File };

/** Downloads a catalog family's faces (the HTTP cache usually answers). */
export async function downloadCatalogFaces(
  font: LoadableFont,
  id: string,
  signal?: AbortSignal
): Promise<Result<DownloadedFace[], CatalogLoadError>> {
  const faces: DownloadedFace[] = [];
  for (const face of font.faces) {
    if (!face.url) continue;
    if (signal?.aborted) return err({ kind: 'failed', reason: 'aborted' });
    const url = face.url;
    const response = await ResultAsync.fromPromise(
      fetchFontCatalog(url, signal),
      (error): CatalogLoadError => ({ kind: 'failed', reason: String(error) })
    );
    if (response.isErr()) return err(response.error);
    if (!response.value.ok) {
      return err({ kind: 'failed', reason: `status ${response.value.status}` });
    }
    const data = await ResultAsync.fromPromise(
      response.value.arrayBuffer(),
      (error): CatalogLoadError => ({ kind: 'failed', reason: String(error) })
    );
    if (data.isErr()) return err(data.error);
    faces.push({
      weight: face.weight,
      file: new File([data.value], `${id}-latin-${face.weight}-normal.woff2`, {
        type: 'font/woff2',
      }),
    });
  }
  return ok(faces);
}
