/**
 * Document storage (DSS) for opening and creating documents: metadata and
 * access, the sync permission token, where the content lives
 * (`location_v3`), creation of Markdown documents, snippets, skills,
 * canvases, spreadsheets and uploads, saves, copies, exports and deletes.
 */
import type { AccessLevel } from '@service-storage/generated/schemas/accessLevel';
import { MARKDOWN_GOLDEN } from '@macro-inc/lexical-core/markdown-golden.1';
import { recordDemoIssue, normalizeIssuePath } from '../../../runtime/diagnostics';
import { answerFromOpenApi } from '../../../runtime/openapi';
import { status } from '../../../runtime/reply';
import type { DemoCtx } from '../../../runtime/router';
import {
  type DemoDocExtras,
  FILE_CONTENT_TYPES,
} from '../../../seed/documents-editors/rows';
import {
  accessLevelFor,
  DOCS_TABLES,
  type DemoDocumentRow,
  type DocInfo,
  documentsTable,
  findDocument,
  graphqlSubType,
  mintDocumentToken,
  toDocumentBasic,
  toDocumentMetadata,
  viewerId,
} from '../model';
import { docRoutes } from '../routes';
import {
  openRoom,
  putSyncSnapshot,
  roomIfExists,
} from '../sync/rooms';
import {
  documentBlob,
  filesTable,
  latestVersion,
  presignedUrlFor,
  renditionUrlFor,
  reserveVersion,
  storeVersion,
} from '../files/storage';

const SYNC_TYPES = new Set(['md', 'canvas', 'spreadsheet']);

export function extrasTable(ctx: Pick<DemoCtx, 'store'>) {
  return ctx.store.table<DemoDocExtras>(DOCS_TABLES.extras);
}

function extrasOf(ctx: Pick<DemoCtx, 'store'>, id: string): DemoDocExtras {
  return (
    extrasTable(ctx).get(id) ?? {
      id,
      history: [],
      marks: [],
      skillDescription: null,
      viewLocation: null,
      modificationData: null,
    }
  );
}

export function updateExtras(
  ctx: Pick<DemoCtx, 'store'>,
  id: string,
  patch: Partial<DemoDocExtras>
): void {
  extrasTable(ctx).upsert({ ...extrasOf(ctx, id), ...patch, id });
}

function isSyncDocument(doc: DocInfo): boolean {
  return doc.fileType === null || SYNC_TYPES.has(doc.fileType);
}

export function requireDocument(ctx: DemoCtx, id = ctx.params.id ?? '') {
  return findDocument(ctx, id);
}

/** Touches the document's row (updated time, version) after a change. */
export function touchDocument(
  ctx: DemoCtx,
  id: string,
  patch: Partial<DemoDocumentRow> = {}
): void {
  const now = ctx.now().toISOString();
  documentsTable(ctx.store).update(id, { updatedAt: now, ...patch });
  publishSoupUpdate(ctx, id);
}

/** Lists refresh after the app's own writes; nothing to push uncached. */
export function publishSoupUpdate(_ctx: DemoCtx, _id: string): void {}

function metadataResponse(ctx: DemoCtx, doc: DocInfo) {
  const extras = extrasOf(ctx, doc.id);
  const content = contentOf(ctx, doc);
  return {
    data: {
      documentMetadata: toDocumentMetadata(doc, {
        modificationData: extras.modificationData ?? undefined,
        ...({ content } as object),
      }),
      userAccessLevel: accessLevelFor(ctx, doc),
      viewLocation: extras.viewLocation ?? null,
    },
    error: false,
  };
}

function contentOf(ctx: DemoCtx, doc: DocInfo) {
  if (isSyncDocument(doc)) {
    return { state: 'ready', location: 'sync_service' };
  }
  const file = filesTable(ctx.store).get(doc.id);
  const latest = latestVersion(file);
  const ready = latest
    ? Boolean(latest.asset || latest.size !== undefined)
    : true;
  return { state: ready ? 'ready' : 'pending', location: 'object_storage' };
}

function locationResponse(ctx: DemoCtx, doc: DocInfo) {
  const metadata = toDocumentBasic(doc);
  const content = contentOf(ctx, doc);
  if (isSyncDocument(doc)) {
    return { type: 'syncServiceContent', metadata, content };
  }
  const file = filesTable(ctx.store).get(doc.id);
  const latest = latestVersion(file);
  const requested = Number(ctx.query.get('document_version_id'));
  const version =
    requested && file?.versions.some((entry) => entry.version === requested)
      ? requested
      : (latest?.version ?? 1);
  // A Word document opens in the PDF viewer through its converted PDF; the
  // Word file itself is what `/documents/:id/export` hands out.
  const rendition =
    doc.fileType === 'docx' ? renditionUrlFor(ctx.store, doc.id) : undefined;
  return {
    type: 'presignedUrl',
    presignedUrl: rendition ?? presignedUrlFor(doc.id, version),
    metadata,
    content,
  };
}

function fallback(ctx: DemoCtx) {
  recordDemoIssue(
    'openapi-fallback',
    ctx.method,
    normalizeIssuePath(ctx.url.pathname),
    ctx.url.href
  );
  return answerFromOpenApi(ctx.service, ctx.method, ctx.path);
}

type NewDocument = {
  name: string;
  fileType: string | null;
  projectId?: string | null;
  subType?: 'snippet' | 'skill' | 'task' | null;
};

/** Inserts a new document owned by the viewer. */
export function insertDocument(ctx: DemoCtx, input: NewDocument): DemoDocumentRow {
  const id = ctx.ids.fresh();
  const now = ctx.now().toISOString();
  const subType = input.subType ?? null;
  const row: DemoDocumentRow = {
    id,
    __typename: 'GraphqlSoupDocument',
    entityType: 'DOCUMENT',
    name: input.name,
    displayName: input.name,
    ownerId: viewerId(ctx),
    ownerType: 'USER',
    fileType: input.fileType,
    projectId: input.projectId ?? null,
    createdAt: now,
    updatedAt: now,
    viewedAt: now,
    deletedAt: null,
    subType: graphqlSubType(subType),
    isFavorited: false,
    properties: [],
    documentSubType: subType,
    documentVersionId: 1,
    sha: null,
    contentKey: null,
    createdBy: viewerId(ctx),
    teamAccess: 'edit',
    source: 'documents-editors',
  };
  documentsTable(ctx.store).insert(row);
  publishSoupUpdate(ctx, id);
  return row;
}

function docInfoOf(ctx: DemoCtx, id: string): DocInfo {
  const doc = findDocument(ctx, id);
  if (!doc) throw new Error(`document ${id} vanished`);
  return doc;
}

function tokenFor(ctx: DemoCtx, doc: DocInfo, level?: AccessLevel): string {
  return mintDocumentToken(
    doc.id,
    viewerId(ctx),
    level ?? accessLevelFor(ctx, doc),
    ctx.now()
  );
}

async function createMarkdown(
  ctx: DemoCtx,
  input: NewDocument,
  markdown: string
) {
  const row = insertDocument(ctx, { ...input, fileType: 'md' });
  const { buildNewMarkdownSnapshot } = await import('../content/markdown-loro');
  const snapshot = markdown.trim()
    ? (
        await buildNewMarkdownSnapshot(
          `doc:${row.id}`,
          markdown,
          viewerId(ctx),
          ctx.now()
        )
      ).snapshot
    : MARKDOWN_GOLDEN;
  putSyncSnapshot(ctx.store, row.id, snapshot, 'markdown');
  const doc = docInfoOf(ctx, row.id);
  return { row, doc, snapshot };
}

docRoutes('dss', (r) => {
  r.get('/documents/:id', (ctx) => {
    const doc = requireDocument(ctx);
    if (!doc) return status(404, { error: 'not found' });
    return metadataResponse(ctx, doc);
  });

  r.get('/documents/:id/:versionId', async (ctx) => {
    if (!/^\d+$/.test(ctx.params.versionId ?? '')) return fallback(ctx);
    const doc = requireDocument(ctx);
    if (!doc) return status(404, { error: 'not found' });
    return metadataResponse(ctx, {
      ...doc,
      documentVersionId: Number(ctx.params.versionId),
    });
  });

  r.post('/documents/permissions_token/:id', (ctx) => {
    const doc = requireDocument(ctx);
    if (!doc) {
      // Collab surfaces and documents other domains have not listed yet.
      return {
        token: mintDocumentToken(
          ctx.params.id ?? '',
          viewerId(ctx),
          'edit',
          ctx.now()
        ),
      };
    }
    return { token: tokenFor(ctx, doc) };
  });

  r.post('/documents/permissions_token', () => ({ valid: true }));

  r.get('/documents/:id/location_v3', (ctx) => {
    const doc = requireDocument(ctx);
    if (!doc) return status(404, { error: 'not found' });
    return locationResponse(ctx, doc);
  });

  r.get('/documents/:id/location', (ctx) => {
    const doc = requireDocument(ctx);
    if (!doc) return status(404, { error: 'not found' });
    return { presignedUrls: [] };
  });

  // The cached snapshot is an optimisation the app does without (404 is
  // expected), but answering it opens documents faster.
  r.get('/documents/:id/cached_snapshot_url', async (ctx) => {
    const room = await roomIfExists(ctx.params.id ?? '', ctx.store);
    if (!room?.initialized || room.kind !== 'markdown') {
      return status(404, { error: 'not cached' });
    }
    return new Response(room.snapshot().slice(), {
      status: 200,
      headers: { 'content-type': 'application/octet-stream' },
    });
  });

  r.get('/documents/:id/views', () => ({ views: [] }));

  r.post('/user_document_view_location/:id', async (ctx) => {
    const body = await ctx.json<{ location?: string }>();
    updateExtras(ctx, ctx.params.id ?? '', {
      viewLocation: body?.location ?? null,
    });
    return {};
  });

  r.delete('/user_document_view_location/:id', (ctx) => {
    updateExtras(ctx, ctx.params.id ?? '', { viewLocation: null });
    return {};
  });

  r.post('/sync_service/wakeup', async (ctx) => {
    const body = await ctx.json<{ document_ids?: string[] }>();
    return { dispatched: body?.document_ids?.length ?? 0 };
  });

  // --- creation --------------------------------------------------------

  r.post('/documents/create_markdown', async (ctx) => {
    const body = await ctx.json<{
      documentName?: string;
      markdown?: string;
      projectId?: string | null;
    }>();
    const { row, doc } = await createMarkdown(
      ctx,
      {
        name: body?.documentName || (ctx.locale === 'de' ? 'Unbenannt' : 'Untitled'),
        fileType: 'md',
        projectId: body?.projectId ?? null,
      },
      body?.markdown ?? ''
    );
    return {
      documentId: row.id,
      documentMetadata: toDocumentMetadata(doc),
      token: tokenFor(ctx, doc, 'owner'),
    };
  });

  r.post('/documents/create_snippet', async (ctx) => {
    const body = await ctx.json<{
      snippetName?: string;
      markdown?: string;
      projectId?: string | null;
    }>();
    const { row } = await createMarkdown(
      ctx,
      {
        name: body?.snippetName || 'Snippet',
        fileType: 'md',
        projectId: body?.projectId ?? null,
        subType: 'snippet',
      },
      body?.markdown ?? ''
    );
    return { documentId: row.id };
  });

  r.post('/documents/create_skill', async (ctx) => {
    const body = await ctx.json<{
      skillName?: string;
      description?: string;
      markdown?: string;
      projectId?: string | null;
    }>();
    const { row } = await createMarkdown(
      ctx,
      {
        name: body?.skillName || 'Skill',
        fileType: 'md',
        projectId: body?.projectId ?? null,
        subType: 'skill',
      },
      body?.markdown ?? ''
    );
    updateExtras(ctx, row.id, { skillDescription: body?.description ?? null });
    return { documentId: row.id };
  });

  r.post('/documents/create_canvas', async (ctx) => {
    const body = await ctx.json<{
      documentName?: string;
      projectId?: string | null;
    }>();
    const row = insertDocument(ctx, {
      name: body?.documentName || 'Canvas',
      fileType: 'canvas',
      projectId: body?.projectId ?? null,
    });
    await openRoom(row.id, ctx.store);
    const doc = docInfoOf(ctx, row.id);
    return {
      documentId: row.id,
      documentMetadata: toDocumentMetadata(doc),
      token: tokenFor(ctx, doc, 'owner'),
    };
  });

  // Uploads, code files, JSON canvases and native spreadsheets.
  r.post('/documents', async (ctx) => {
    const body = await ctx.json<{
      documentName?: string;
      fileType?: string;
      projectId?: string | null;
      mimeType?: string;
      sha?: string;
      jobId?: string;
    }>();
    const fileType = body?.fileType ?? null;
    const name = body?.documentName || 'Upload';
    if (name.length > 255) {
      return status(400, { code: 'DOCUMENT_NAME_TOO_LONG', maxLength: 255 });
    }
    const row = insertDocument(ctx, {
      name,
      fileType,
      projectId: body?.projectId ?? null,
    });
    documentsTable(ctx.store).update(row.id, { sha: body?.sha ?? null });
    if (fileType === 'spreadsheet') {
      await openRoom(row.id, ctx.store);
      const doc = docInfoOf(ctx, row.id);
      return {
        data: {
          documentMetadata: {
            ...toDocumentMetadata(doc),
            content: { state: 'ready', location: 'sync_service' },
          },
          contentType: 'application/octet-stream',
          fileType,
        },
        error: false,
      };
    }
    const contentType =
      body?.mimeType ||
      (fileType ? FILE_CONTENT_TYPES[fileType] : undefined) ||
      'application/octet-stream';
    const { url } = reserveVersion(
      ctx.store,
      row.id,
      contentType,
      ctx.now().toISOString()
    );
    if (body?.jobId) {
      ctx.store.kv.set(`documents-editors:job:${row.id}`, body.jobId);
    }
    const doc = docInfoOf(ctx, row.id);
    return {
      data: {
        documentMetadata: {
          ...toDocumentMetadata({ ...doc, sha: body?.sha ?? null }),
          content: { state: 'pending', location: 'object_storage' },
        },
        presignedUrl: url,
        contentType,
        fileType,
      },
      error: false,
    };
  });

  // --- saves, copies, exports --------------------------------------------

  r.put('/documents/:id/simple_save', async (ctx) => {
    const id = ctx.params.id ?? '';
    const doc = requireDocument(ctx);
    if (!doc) return status(404, { error: 'not found' });
    const form = await ctx.formData();
    const file = form.get('file');
    const blob =
      file instanceof Blob ? file : new Blob([String(file ?? '')]);
    const now = ctx.now().toISOString();
    const contentType =
      blob.type ||
      (doc.fileType ? FILE_CONTENT_TYPES[doc.fileType] : undefined) ||
      'application/octet-stream';
    const version = await storeVersion(ctx.store, id, blob, contentType, now);
    touchDocument(ctx, id, { documentVersionId: version });
    const saved = docInfoOf(ctx, id);
    return {
      data: {
        documentMetadata: {
          ...toDocumentMetadata(saved),
          createdAt: new Date(saved.createdAt).toISOString(),
          updatedAt: now,
        },
      },
      error: false,
    };
  });

  r.put('/documents/:id', async (ctx) => {
    const id = ctx.params.id ?? '';
    const doc = requireDocument(ctx);
    if (!doc) return status(404, { error: 'not found' });
    const body = await ctx.json<{ sha?: string; modificationData?: unknown }>();
    updateExtras(ctx, id, { modificationData: body?.modificationData ?? null });
    touchDocument(ctx, id);
    const saved = docInfoOf(ctx, id);
    return {
      data: {
        documentMetadata: {
          ...toDocumentMetadata(saved),
          createdAt: new Date(saved.createdAt).toISOString(),
          updatedAt: new Date(saved.updatedAt).toISOString(),
          modificationData: body?.modificationData ?? null,
        },
      },
      error: false,
    };
  });

  r.patch('/documents/:id', async (ctx) => {
    const id = ctx.params.id ?? '';
    const body = await ctx.json<{
      fileType?: { set?: string };
      documentName?: string;
      projectId?: string | null;
    }>();
    const patch: Partial<DemoDocumentRow> = {};
    if (body?.fileType?.set) patch.fileType = body.fileType.set;
    if (body?.documentName) {
      patch.name = body.documentName;
      patch.displayName = body.documentName;
    }
    if (body && 'projectId' in body) patch.projectId = body.projectId ?? null;
    if (documentsTable(ctx.store).get(id)) touchDocument(ctx, id, patch);
    return { data: { id, success: true } };
  });

  r.delete('/documents/:id', (ctx) => {
    const id = ctx.params.id ?? '';
    if (documentsTable(ctx.store).get(id)) {
      touchDocument(ctx, id, { deletedAt: ctx.now().toISOString() });
    }
    return { data: { id, success: true } };
  });

  r.post('/documents/:id/copy', async (ctx) => {
    const source = requireDocument(ctx);
    if (!source) return status(404, { error: 'not found' });
    const body = await ctx.json<{
      documentName?: string;
      versionId?: { peer: string; counter: number };
    }>();
    const name =
      body?.documentName ||
      (ctx.locale === 'de' ? `Kopie von ${source.name}` : `Copy of ${source.name}`);
    const row = insertDocument(ctx, {
      name,
      fileType: source.fileType,
      projectId: source.projectId,
      subType: source.subType === 'task' ? null : source.subType,
    });
    // A copied skill keeps when to use it; the editor needs the line.
    const skillDescription = extrasOf(ctx, source.id).skillDescription;
    if (skillDescription) updateExtras(ctx, row.id, { skillDescription });
    if (isSyncDocument(source)) {
      const room = await openRoom(source.id, ctx.store);
      const fork = body?.versionId
        ? room.doc.forkAt([
            {
              peer: body.versionId.peer as `${number}`,
              counter: body.versionId.counter,
            },
          ])
        : room.doc.fork();
      putSyncSnapshot(
        ctx.store,
        row.id,
        fork.export({ mode: 'snapshot' }),
        room.kind,
        room.peers
      );
    } else {
      const blob = await documentBlob(ctx.store, source.id);
      if (blob) {
        await storeVersion(
          ctx.store,
          row.id,
          blob,
          blob.type,
          ctx.now().toISOString()
        );
      }
    }
    const doc = docInfoOf(ctx, row.id);
    return {
      data: {
        documentMetadata: {
          ...toDocumentMetadata(doc),
          content: contentOf(ctx, doc),
        },
      },
    };
  });

  r.get('/documents/:id/export', (ctx) => {
    const doc = requireDocument(ctx);
    if (!doc) return status(404, { error: 'not found' });
    const latest = latestVersion(filesTable(ctx.store).get(doc.id));
    return {
      presigned_url: presignedUrlFor(doc.id, latest?.version ?? 1),
    };
  });

  r.patch('/documents/metadata/modification-data', () => ({
    data: { success: true },
  }));

  // --- snippets and skills -----------------------------------------------

  r.get('/documents/:id/skill_description', (ctx) => ({
    description: extrasOf(ctx, ctx.params.id ?? '').skillDescription ?? undefined,
  }));

  r.put('/documents/:id/skill_description', async (ctx) => {
    const body = await ctx.json<{ description?: string }>();
    updateExtras(ctx, ctx.params.id ?? '', {
      skillDescription: body?.description ?? null,
    });
    return { description: body?.description };
  });

  r.get('/documents/system_skills', (ctx) => ({
    skills: [
      {
        id: 'system:summarize',
        name: ctx.locale === 'de' ? 'Zusammenfassen' : 'Summarize',
      },
      {
        id: 'system:translate',
        name: ctx.locale === 'de' ? 'Übersetzen (DE ↔ EN)' : 'Translate (DE ↔ EN)',
      },
      {
        id: 'system:minutes',
        name: ctx.locale === 'de' ? 'Protokoll erstellen' : 'Write minutes',
      },
    ],
  }));
});

