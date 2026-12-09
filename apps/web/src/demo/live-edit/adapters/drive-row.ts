/**
 * The row a scene's created file has in Drive, shared by the canvas and the
 * slides adapter: it makes the file exist (or brings it back when the visitor
 * deleted it) so the app's own route can open it. Pure store access, no page.
 */
import {
  type DemoDocumentRow,
  documentsTable,
} from '../../handlers/documents-editors/model';
import type { DemoStore } from '../../store/store';

/** The viewer's account, the owner of a created file. */
export function viewerOf(store: DemoStore): string {
  return store.session.userId ?? 'macro|lena.hofer@alpenblick.example';
}

/** Inserts the document's row, or restores it if it was deleted. */
export function ensureDriveRow(
  store: DemoStore,
  file: { id: string; fileType: string },
  name: string,
  extra: Partial<DemoDocumentRow> = {}
): void {
  const table = documentsTable(store);
  const existing = table.get(file.id);
  if (existing) {
    if (existing.deletedAt) table.update(file.id, { deletedAt: null });
    return;
  }
  const now = new Date().toISOString();
  const owner = viewerOf(store);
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
    ...extra,
  });
}
