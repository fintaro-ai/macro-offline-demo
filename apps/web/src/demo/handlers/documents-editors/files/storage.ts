/**
 * Object storage behind DSS presigned URLs:
 * `https://demo.invalid/doc-storage/<documentId>/<version>`. Seeded files
 * are generated or shipped assets (`assets.ts`), uploads are blobs kept in
 * the browser (IndexedDB `macro-demo-files`, bucket `documents-editors`);
 * `docs_files` records each document's versions. GETs are answered by a file
 * source (with Range support), PUTs by a route that stores the upload and
 * runs the upload's finalizer (the S3 "object created" step).
 */
import { DEMO_ORIGIN } from '../../../mode';
import { indexedDbFileSource, registerFileSource } from '../../../runtime/files';
import { noContent, status } from '../../../runtime/reply';
import type { DemoCtx } from '../../../runtime/router';
import type { DemoDocFile } from '../../../seed/documents-editors/rows';
import { getDemoStore } from '../../../store/current';
import type { DemoStore } from '../../../store/store';
import { DOCS_TABLES } from '../model';
import { docRoutes } from '../routes';
import {
  assetBlob,
  assetKeyForDocument,
  hasRendition,
  renditionBlob,
} from './assets';

export const STORAGE_PREFIX = 'doc-storage';

/** Where the PDF a Word document converts to is served from. */
const RENDITION_PREFIX = 'doc-rendition';

/** Uploaded blobs, kept across reloads. */
export const UPLOADS = indexedDbFileSource('documents-editors');

/** Far-future expiry: the app parses `Expires` to decide when to refetch. */
const EXPIRES = 4102444800;

export function presignedUrlFor(documentId: string, version: number): string {
  return `${DEMO_ORIGIN}/${STORAGE_PREFIX}/${documentId}/${version}?Expires=${EXPIRES}`;
}

export function filesTable(store: DemoStore) {
  return store.table<DemoDocFile>(DOCS_TABLES.files);
}

export function latestVersion(file: DemoDocFile | undefined) {
  return file?.versions.reduce<DemoDocFile['versions'][number] | undefined>(
    (latest, version) =>
      !latest || version.version > latest.version ? version : latest,
    undefined
  );
}

/** The bytes of a document version (latest when `version` is absent). */
export async function documentBlob(
  store: DemoStore,
  documentId: string,
  version?: number
): Promise<Blob | undefined> {
  const file = filesTable(store).get(documentId);
  const entry =
    version === undefined
      ? latestVersion(file)
      : (file?.versions.find((candidate) => candidate.version === version) ??
        latestVersion(file));
  if (!entry) {
    const key = assetKeyForDocument(documentId);
    return key ? assetBlob(key, store.locale, '') : undefined;
  }
  if (entry.blobKey) {
    const blob = await UPLOADS.get(entry.blobKey);
    return blob
      ? new Blob([blob], { type: entry.contentType || blob.type })
      : undefined;
  }
  if (entry.asset) return assetBlob(entry.asset, store.locale, entry.contentType);
  return undefined;
}

/**
 * The shipped asset whose PDF rendition stands for a Word document: the one
 * its latest version still is. A version the visitor uploaded has none.
 */
function renditionKeyFor(
  store: DemoStore,
  documentId: string
): string | undefined {
  const entry = latestVersion(filesTable(store).get(documentId));
  if (entry?.blobKey) return undefined;
  const key = entry?.asset ?? assetKeyForDocument(documentId);
  return key && hasRendition(key, store.locale) ? key : undefined;
}

/**
 * The URL of the PDF a Word document converts to, as the storage service
 * hands it to the PDF viewer, or `undefined` when the demo ships none.
 */
export function renditionUrlFor(
  store: DemoStore,
  documentId: string
): string | undefined {
  if (!renditionKeyFor(store, documentId)) return undefined;
  return `${DEMO_ORIGIN}/${RENDITION_PREFIX}/${documentId}?Expires=${EXPIRES}`;
}

/** Called when an upload's bytes arrive (per document). */
export type UploadFinalizer = (
  ctx: DemoCtx,
  documentId: string,
  version: number,
  blob: Blob
) => void | Promise<void>;

let finalizer: UploadFinalizer | undefined;

export function setUploadFinalizer(next: UploadFinalizer): void {
  finalizer = next;
}

/** Adds a version whose bytes will come by PUT; returns its URL. */
export function reserveVersion(
  store: DemoStore,
  documentId: string,
  contentType: string,
  now: string
): { version: number; url: string } {
  const table = filesTable(store);
  const file = table.get(documentId) ?? { id: documentId, versions: [] };
  const version = (latestVersion(file)?.version ?? 0) + 1;
  table.upsert({
    ...file,
    versions: [
      ...file.versions,
      {
        version,
        blobKey: `${documentId}/${version}`,
        contentType,
        createdAt: now,
      },
    ],
  });
  return { version, url: presignedUrlFor(documentId, version) };
}

/** Stores bytes as a new version right away (simple save, uploads). */
export async function storeVersion(
  store: DemoStore,
  documentId: string,
  blob: Blob,
  contentType: string,
  now: string
): Promise<number> {
  const { version } = reserveVersion(store, documentId, contentType, now);
  await UPLOADS.put(`${documentId}/${version}`, blob);
  filesTable(store).update(documentId, (file) => ({
    versions: file.versions.map((entry) =>
      entry.version === version ? { ...entry, size: blob.size } : entry
    ),
  }));
  return version;
}

registerFileSource(STORAGE_PREFIX, {
  async get(path) {
    const [documentId, version] = path.split('/');
    if (!documentId) return undefined;
    return documentBlob(
      getDemoStore(),
      documentId,
      version ? Number(version) : undefined
    );
  },
});

registerFileSource(RENDITION_PREFIX, {
  async get(path) {
    const store = getDemoStore();
    const key = renditionKeyFor(store, path.split('/')[0] ?? '');
    return key ? renditionBlob(key, store.locale) : undefined;
  },
});

docRoutes(STORAGE_PREFIX, (r) => {
  r.put('/:id/:version', async (ctx) => {
    const documentId = ctx.params.id ?? '';
    const version = Number(ctx.params.version);
    const file = filesTable(ctx.store).get(documentId);
    const entry = file?.versions.find(
      (candidate) => candidate.version === version
    );
    if (!file || !entry) return status(404, { error: 'unknown upload' });
    const contentType =
      ctx.headers.get('content-type') || entry.contentType || '';
    const blob = new Blob([await ctx.arrayBuffer()], { type: contentType });
    await UPLOADS.put(`${documentId}/${version}`, blob);
    filesTable(ctx.store).update(documentId, (current) => ({
      versions: current.versions.map((candidate) =>
        candidate.version === version
          ? {
              ...candidate,
              blobKey: `${documentId}/${version}`,
              contentType: contentType || candidate.contentType,
              size: blob.size,
            }
          : candidate
      ),
    }));
    await finalizer?.(ctx, documentId, version, blob);
    return noContent();
  });
});
