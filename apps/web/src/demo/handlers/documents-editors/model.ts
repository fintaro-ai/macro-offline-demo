/**
 * The documents domain's view of a document. Rows live in the shared
 * `documents` table (the Drive domain lists the same rows); this module
 * reads rows of any shape other domains write there, and falls back to the
 * registered Soup `DOCUMENT` entities for documents seeded elsewhere (tasks),
 * so every document the app can list also opens.
 *
 * Contract for other domains:
 * - a row in `documents` with `id`, `name`, `ownerId`, `fileType` (and
 *   optionally `projectId`, `createdAt`, `updatedAt`, `deletedAt`) opens as a
 *   document; Markdown without stored content opens with a body generated
 *   from its name.
 * - `putSyncSnapshot(store, documentId, bytes)` (sync/store.ts) stores the
 *   collaborative content of a new Markdown document or task, e.g. the
 *   `initialSnapshot` a `create_task` handler returns.
 */
import type { AccessLevel } from '@service-storage/generated/schemas/accessLevel';
import type { DocumentMetadata } from '@service-storage/generated/schemas/documentMetadata';
import { soupEntityMappers } from '../../graphql/soup/entities';
import type { DemoCtx } from '../../runtime/router';
import { findDemoPerson } from '../../seed/world';
import type { DemoStore } from '../../store/store';

export const DOCUMENTS_TABLE = 'documents';

/** This domain's private tables. */
export const DOCS_TABLES = {
  sync: 'docs_sync',
  files: 'docs_files',
  messages: 'docs_messages',
  threads: 'docs_threads',
  pdfAnchors: 'docs_pdf_anchors',
  extras: 'docs_extras',
  staticFiles: 'docs_static_files',
  surfaces: 'docs_surfaces',
} as const;

export type DocSubType = 'task' | 'snippet' | 'skill' | null;

/**
 * A row of the shared `documents` table as this domain writes it: the
 * GraphQL Soup fields (so a Soup mapper may return it as is) plus the REST
 * metadata aliases.
 */
export type DemoDocumentRow = {
  id: string;
  __typename: 'GraphqlSoupDocument';
  entityType: 'DOCUMENT';
  name: string;
  displayName?: string | null;
  ownerId: string;
  ownerType: 'USER';
  fileType: string | null;
  projectId: string | null;
  createdAt: string;
  updatedAt: string;
  viewedAt: string | null;
  deletedAt: string | null;
  /** GraphQL union shape (`GraphqlSkillSubType`, …) or null. */
  subType: { __typename: string; [field: string]: unknown } | null;
  appearance?: unknown;
  isFavorited?: boolean;
  properties?: unknown[];
  /** REST spelling of `subType`. */
  documentSubType: DocSubType;
  documentVersionId: number;
  sha: string | null;
  /** Seeded content in the catalog (`seed/documents-editors`). */
  contentKey?: string | null;
  /** Who created it, for history and comments. */
  createdBy?: string;
  /** Team members' access when they are not the owner. */
  teamAccess?: AccessLevel;
  /** Marks rows written by this domain. */
  source?: 'documents-editors';
};

/** A document normalized from whatever row or entity described it. */
export type DocInfo = {
  id: string;
  name: string;
  ownerId: string;
  fileType: string | null;
  projectId: string | null;
  subType: DocSubType;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  documentVersionId: number;
  sha: string | null;
  contentKey: string | null;
  teamAccess: AccessLevel;
  /** The row lives in `documents` (writable here). */
  stored: boolean;
};

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function subTypeOf(value: unknown): DocSubType {
  if (value === 'task' || value === 'snippet' || value === 'skill')
    return value;
  if (typeof value === 'object' && value !== null) {
    const typename = (value as { __typename?: string }).__typename;
    if (typename === 'GraphqlTaskSubType') return 'task';
    if (typename === 'GraphqlSnippetSubType') return 'snippet';
    if (typename === 'GraphqlSkillSubType') return 'skill';
  }
  return null;
}

export function graphqlSubType(
  subType: DocSubType
): DemoDocumentRow['subType'] {
  if (subType === 'task')
    return { __typename: 'GraphqlTaskSubType', isCompleted: false };
  if (subType === 'snippet')
    return { __typename: 'GraphqlSnippetSubType', nothing: true };
  if (subType === 'skill')
    return { __typename: 'GraphqlSkillSubType', nothing: true };
  return null;
}

/** Reads any plausible document shape. */
export function normalizeDocument(
  raw: Record<string, unknown>,
  stored: boolean,
  fallbackTime: string
): DocInfo | undefined {
  const metadata =
    typeof raw.metadata === 'object' && raw.metadata !== null
      ? (raw.metadata as Record<string, unknown>)
      : {};
  const id = str(raw.id) ?? str(raw.documentId) ?? str(raw.document_id);
  if (!id) return undefined;
  const fileType =
    str(raw.fileType) ?? str(raw.file_type) ?? str(raw.type) ?? null;
  const subType =
    subTypeOf(raw.documentSubType) ??
    subTypeOf(raw.subType) ??
    subTypeOf(raw.sub_type);
  return {
    id,
    name:
      str(raw.name) ??
      str(raw.documentName) ??
      str(raw.title) ??
      str(raw.displayName) ??
      'Dokument',
    ownerId:
      str(raw.ownerId) ??
      str(raw.owner) ??
      str(raw.owner_id) ??
      str(metadata.ownerId) ??
      str(raw.userId) ??
      'macro|lena.hofer@alpenblick.example',
    fileType: fileType === 'markdown' ? 'md' : fileType,
    projectId:
      str(raw.projectId) ?? str(raw.project_id) ?? str(raw.folderId) ?? null,
    subType,
    createdAt:
      str(raw.createdAt) ??
      str(raw.created_at) ??
      str(metadata.createdAt) ??
      fallbackTime,
    updatedAt:
      str(raw.updatedAt) ??
      str(raw.updated_at) ??
      str(metadata.updatedAt) ??
      fallbackTime,
    deletedAt: str(raw.deletedAt) ?? str(raw.deleted_at) ?? null,
    documentVersionId:
      typeof raw.documentVersionId === 'number' ? raw.documentVersionId : 1,
    sha: str(raw.sha) ?? null,
    contentKey: str(raw.contentKey) ?? null,
    teamAccess:
      raw.teamAccess === 'view' ||
      raw.teamAccess === 'comment' ||
      raw.teamAccess === 'owner'
        ? raw.teamAccess
        : 'edit',
    stored,
  };
}

export function documentsTable(store: DemoStore) {
  return store.table<DemoDocumentRow>(DOCUMENTS_TABLE);
}

export function viewerId(ctx: Pick<DemoCtx, 'store'>): string {
  return ctx.store.session.userId ?? 'macro|lena.hofer@alpenblick.example';
}

/**
 * The document with `id`: a `documents` row, else a Soup `DOCUMENT`
 * entity another domain registered.
 */
export function findDocument(
  ctx: Pick<DemoCtx, 'store' | 'locale' | 'now'>,
  id: string
): DocInfo | undefined {
  const now = ctx.now().toISOString();
  const row = documentsTable(ctx.store).get(id);
  if (row) return normalizeDocument(row, true, now);

  for (const mapper of soupEntityMappers()) {
    if (mapper.entityType !== 'DOCUMENT') continue;
    try {
      const entities = mapper.list({
        store: ctx.store,
        viewerId: viewerId(ctx),
        locale: ctx.locale,
        now: ctx.now(),
        operationName: 'DemoDocumentLookup',
      });
      const entity = entities.find((candidate) => candidate.id === id);
      if (entity) return normalizeDocument(entity, false, now);
    } catch (error) {
      console.warn('[demo] documents: Soup lookup failed', error);
    }
  }
  return undefined;
}

/** Markdown another domain stored with a document (a task's body). */
export function storedMarkdown(store: DemoStore, id: string): string | undefined {
  for (const rows of Object.values(store.world.tables)) {
    const row = rows[id] as Record<string, unknown> | undefined;
    if (!row) continue;
    for (const field of ['markdown', 'body', 'content', 'description']) {
      const value = row[field];
      if (typeof value === 'string' && value.trim()) return value;
    }
  }
  return undefined;
}

/** The viewer's access: owners own, the team edits (or what the row says). */
export function accessLevelFor(
  ctx: Pick<DemoCtx, 'store'>,
  doc: DocInfo
): AccessLevel {
  if (doc.ownerId === viewerId(ctx)) return 'owner';
  return doc.teamAccess;
}

/** The REST file type for a document. */
export function restFileType(doc: DocInfo): string | undefined {
  return doc.fileType ?? undefined;
}

export function toDocumentMetadata(
  doc: DocInfo,
  extra: Partial<DocumentMetadata> = {}
): DocumentMetadata {
  return {
    documentId: doc.id,
    documentName: doc.name,
    documentVersionId: doc.documentVersionId,
    owner: doc.ownerId,
    fileType: restFileType(doc) as DocumentMetadata['fileType'],
    projectId: doc.projectId,
    subType: doc.subType,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    deletedAt: doc.deletedAt,
    sha: doc.sha,
    documentFamilyId: null,
    branchedFromId: null,
    branchedFromVersionId: null,
    ...extra,
  } as DocumentMetadata;
}

export function toDocumentBasic(doc: DocInfo) {
  return {
    documentId: doc.id,
    documentName: doc.name,
    owner: doc.ownerId,
    fileType: restFileType(doc),
    projectId: doc.projectId,
    subType: doc.subType,
    deletedAt: doc.deletedAt,
  };
}

/** Plain base64 that `atob` and base64url decoders both read. */
function cleanBase64(value: Record<string, unknown>): string {
  for (let pad = 0; pad < 64; pad += 1) {
    const json = JSON.stringify(pad ? { ...value, p: 'x'.repeat(pad) } : value);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    const encoded = btoa(binary).replace(/=+$/, '');
    if (!/[+/]/.test(encoded)) return encoded;
  }
  return btoa(JSON.stringify(value)).replace(/=+$/, '');
}

/** A document permission JWT (the app decodes, never verifies, it). */
export function mintDocumentToken(
  documentId: string,
  userId: string,
  accessLevel: AccessLevel,
  now: Date,
  extra: Record<string, unknown> = {}
): string {
  const header = cleanBase64({ alg: 'HS256', typ: 'JWT' });
  const payload = cleanBase64({
    document_id: documentId,
    user_id: userId,
    access_level: accessLevel,
    exp: Math.floor(now.getTime() / 1000) + 30 * 24 * 60 * 60,
    ...extra,
  });
  return `${header}.${payload}.demo`;
}

/** The person behind a Macro user id, for names in content. */
export function personName(userId: string): string {
  return findDemoPerson(userId)?.name ?? userId.replace(/^macro\|/, '');
}

export function base64FromBytes(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export function bytesFromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
