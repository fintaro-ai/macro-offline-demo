/**
 * The real dependencies of the text-file adapter: the page's Code block (via
 * `code-bridge.ts` and `code-view.ts`), the demo's Drive rows and the stored
 * bytes of a file. Kept apart from `text-file.ts` so that module and its
 * tests load without the store.
 */
import {
  UPLOADS,
  filesTable,
  latestVersion,
  storeVersion,
} from '../../handlers/documents-editors/files/storage';
import {
  type DemoDocumentRow,
  documentsTable,
} from '../../handlers/documents-editors/model';
import { FILE_CONTENT_TYPES } from '../../seed/documents-editors/rows';
import { getDemoStore } from '../../store/current';
import {
  clearLiveCode,
  liveCodeSurfaceMounted,
  onVisitorCode,
  publishLiveCode,
} from '../code-bridge';
import type { LiveFileRef } from '../types';
import { domCodeViewPort } from './code-view';
import { showRoute, waitFor } from './dom';
import type { TextFileDeps } from './text-file';

function contentTypeOf(fileType: string): string {
  return FILE_CONTENT_TYPES[fileType] ?? 'text/plain';
}

/**
 * Stores `text` as the file's latest version, in place: a rerun does not grow
 * the file's history by a version each time.
 */
async function writeText(file: LiveFileRef, text: string): Promise<void> {
  const store = getDemoStore();
  const blob = new Blob([text], { type: contentTypeOf(file.fileType) });
  const files = filesTable(store);
  const latest = latestVersion(files.get(file.id));
  if (latest?.blobKey) {
    await UPLOADS.put(latest.blobKey, blob);
    files.update(file.id, (current) => ({
      versions: current.versions.map((entry) =>
        entry.version === latest.version ? { ...entry, size: blob.size } : entry
      ),
    }));
    return;
  }
  await storeVersion(
    store,
    file.id,
    blob,
    contentTypeOf(file.fileType),
    new Date().toISOString()
  );
}

/** The Drive row, brought back if the visitor removed it, and the seed as the file's text. */
async function ensureFile(
  file: LiveFileRef,
  name: string,
  seed: string
): Promise<void> {
  const store = getDemoStore();
  const table = documentsTable(store);
  const existing = table.get(file.id);
  if (existing) {
    const patch: Partial<DemoDocumentRow> = {};
    if (existing.deletedAt) patch.deletedAt = null;
    if (existing.name !== name) {
      patch.name = name;
      patch.displayName = name;
    }
    if (Object.keys(patch).length > 0) table.update(file.id, patch);
  } else {
    const now = new Date().toISOString();
    const owner =
      store.session.userId ?? 'macro|lena.hofer@alpenblick.example';
    table.insert({
      id: file.id,
      __typename: 'GraphqlSoupDocument',
      entityType: 'DOCUMENT',
      name,
      displayName: name,
      ownerId: owner,
      ownerType: 'USER',
      fileType: file.fileType,
      projectId: null,
      createdAt: now,
      updatedAt: now,
      viewedAt: now,
      deletedAt: null,
      subType: null,
      isFavorited: false,
      properties: [],
      documentSubType: null,
      documentVersionId: 1,
      sha: null,
      contentKey: null,
      createdBy: owner,
      teamAccess: 'edit',
      source: 'documents-editors',
    });
  }
  await writeText(file, seed);
}

/** The text-file adapter's dependencies on the real page. */
export function realTextFileDeps(): TextFileDeps {
  return {
    port: domCodeViewPort,
    publish: publishLiveCode,
    clear: clearLiveCode,
    onVisitor: onVisitorCode,
    surfaceMounted: liveCodeSurfaceMounted,
    ensureFile,
    writeText,
    showRoute,
    waitFor,
  };
}
