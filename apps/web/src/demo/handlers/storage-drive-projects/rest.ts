/**
 * The Drive's REST endpoints on the document storage service: history
 * (recents), trash, folders (`/projects…`), share permissions, access
 * requests and direct grants, batch previews and the retired pins API.
 */
import { findSoupEntity } from '../../graphql/soup/engine';
import { status } from '../../runtime/reply';
import {
  type DemoCtx,
  type DemoHandler,
  defineRoutes,
} from '../../runtime/router';
import { emitGateway } from '../../runtime/ws/gateway';
import { DEMO_PEOPLE } from '../../seed/world';
import { updated } from './entity-actions';
import {
  type AccessLevel,
  type AccessRequestRow,
  accessLevelOf,
  accessRequestsTable,
  allDocuments,
  documentAccess,
  documentEntity,
  folderAccess,
  folderEntity,
  folderPath,
  foldersTable,
  getDocument,
  historyTable,
  NO_SHARING,
  patchDocument,
  restDocumentItem,
  restFolderItem,
  sharePermissionV2,
  sharesTable,
  userKey,
} from './model';
import { notifyRestChange } from './realtime';
import { OWNER } from './soup';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** Each route on its own: one another domain defined first is skipped, not fatal. */
function route(method: Method, template: string, handler: DemoHandler) {
  try {
    defineRoutes('dss', (r) => r[method](template, handler), OWNER);
  } catch (error) {
    console.warn(`[demo] ${OWNER}: ${method.toUpperCase()} /dss${template} is served by another domain`, error);
  }
}

function viewer(ctx: DemoCtx): string {
  return ctx.store.session.userId ?? DEMO_PEOPLE[0]!.userId;
}

function graphqlContext(ctx: DemoCtx) {
  return {
    store: ctx.store,
    viewerId: viewer(ctx),
    locale: ctx.locale,
    now: ctx.now(),
    operationName: 'DemoDriveRest',
  };
}

const success = () => ({ error: false, data: { success: true } });

const HISTORY_TYPES: Record<string, string> = {
  document: 'DOCUMENT',
  project: 'PROJECT',
  chat: 'CHAT',
  email: 'EMAIL_THREAD',
  thread: 'EMAIL_THREAD',
  channel: 'CHANNEL',
  initiative: 'INITIATIVE',
  call: 'CALL',
};

// --- history ------------------------------------------------------------------

function chatItem(ctx: DemoCtx, entityId: string) {
  const entity = findSoupEntity({ entityType: 'CHAT', entityId }, graphqlContext(ctx));
  if (!entity) return undefined;
  return {
    type: 'chat' as const,
    id: entity.id,
    name: String(entity.name ?? entity.displayName ?? ''),
    userId: String(entity.ownerId ?? viewer(ctx)),
    isPersistent: entity.isPersistent !== false,
    projectId: (entity.projectId as string | null) ?? undefined,
    createdAt: entity.createdAt as string | undefined,
    updatedAt: entity.updatedAt as string | undefined,
    deletedAt: (entity.deletedAt as string | null) ?? undefined,
  };
}

/** What one history row answers with: its document, folder or chat. */
type HistoryItem =
  | ReturnType<typeof restDocumentItem>
  | ReturnType<typeof restFolderItem>
  | NonNullable<ReturnType<typeof chatItem>>;

route('get', '/history', (ctx) => {
  const userId = viewer(ctx);
  const rows = historyTable(ctx.store)
    .list((row) => row.userId === userId)
    .sort((a, b) => b.viewedAt.localeCompare(a.viewedAt));
  const data = rows.flatMap((row): HistoryItem[] => {
    if (row.entityType === 'DOCUMENT') {
      const doc = getDocument(ctx.store, row.entityId);
      if (!doc || doc.deletedAt || !documentAccess(ctx.store, doc, userId)) return [];
      return [{ ...restDocumentItem(ctx.store, doc, userId), viewedAt: row.viewedAt }];
    }
    if (row.entityType === 'PROJECT') {
      const folder = foldersTable(ctx.store).get(row.entityId);
      if (!folder || folder.deletedAt) return [];
      return [{ ...restFolderItem(ctx.store, folder, userId), viewedAt: row.viewedAt }];
    }
    if (row.entityType === 'CHAT') {
      const chat = chatItem(ctx, row.entityId);
      return chat && !chat.deletedAt ? [chat] : [];
    }
    return [];
  });
  return { error: false, data: data.slice(0, 200) };
});

route('post', '/history/:itemType/:itemId', (ctx) => {
  const userId = viewer(ctx);
  const entityType = HISTORY_TYPES[ctx.params.itemType ?? ''] ?? (ctx.params.itemType ?? '').toUpperCase();
  const entityId = ctx.params.itemId ?? '';
  const key = userKey(userId, entityType, entityId);
  const viewedAt = ctx.now().toISOString();
  historyTable(ctx.store).upsert({ id: key, userId, entityType, entityId, viewedAt });
  const context = graphqlContext(ctx);
  const doc = entityType === 'DOCUMENT' ? getDocument(ctx.store, entityId) : undefined;
  const entity =
    (doc ? documentEntity(ctx.store, doc, userId) : undefined) ??
    findSoupEntity({ entityType, entityId }, context);
  if (entity) notifyRestChange([updated({ ...entity, viewedAt })]);
  return success();
});

route('delete', '/history/:itemType/:itemId', (ctx) => {
  const entityType = HISTORY_TYPES[ctx.params.itemType ?? ''] ?? (ctx.params.itemType ?? '').toUpperCase();
  historyTable(ctx.store).remove(userKey(viewer(ctx), entityType, ctx.params.itemId ?? ''));
  return success();
});

// --- trash --------------------------------------------------------------------

route('get', '/recents/deleted', (ctx) => {
  const userId = viewer(ctx);
  const limit = Math.min(Math.max(Number(ctx.query.get('limit') ?? 100) || 100, 1), 500);
  const offset = Number(ctx.query.get('cursor') ?? 0) || 0;
  const folders = foldersTable(ctx.store).list(
    (folder) => Boolean(folder.deletedAt) && folder.ownerId === userId
  );
  const documents = allDocuments(ctx.store).filter(
    (doc) => Boolean(doc.deletedAt) && doc.ownerId === userId && doc.subType !== 'task'
  );
  const items = [
    ...folders.map((folder) => restFolderItem(ctx.store, folder, userId)),
    ...documents.map((doc) => restDocumentItem(ctx.store, doc, userId)),
  ].sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
  const page = items.slice(offset, offset + limit);
  const next = offset + limit < items.length ? String(offset + limit) : null;
  return { error: false, data: { items: page, next_cursor: next } };
});

// --- folders --------------------------------------------------------------------

route('post', '/projects', async (ctx) => {
  const body = (await ctx.json<{ name?: string; projectParentId?: string | null }>()) ?? {};
  const userId = viewer(ctx);
  const parentId = body.projectParentId ?? null;
  const parent = parentId ? foldersTable(ctx.store).get(parentId) : undefined;
  if (parentId && !parent) return status(404, { error: true, message: 'Parent folder not found' });
  const now = ctx.now().toISOString();
  const id = ctx.ids.fresh();
  const name =
    body.name?.trim() || (ctx.locale === 'de' ? 'Neuer Ordner' : 'New folder');
  foldersTable(ctx.store).insert({
    id,
    name,
    ownerId: userId,
    parentId,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    // A folder inside a shared folder is shared like its parent.
    share: parent ? { ...parent.share, channels: [...parent.share.channels] } : { ...NO_SHARING },
    directAccess: parent ? [...parent.directAccess] : [],
  });
  historyTable(ctx.store).upsert({
    id: userKey(userId, 'PROJECT', id),
    userId,
    entityType: 'PROJECT',
    entityId: id,
    viewedAt: now,
  });
  const folder = foldersTable(ctx.store).get(id)!;
  const entity = folderEntity(ctx.store, folder, userId);
  if (entity) notifyRestChange([updated(entity)]);
  return { error: false, data: restFolderItem(ctx.store, folder, userId) };
});

function folderOr404(ctx: DemoCtx) {
  return foldersTable(ctx.store).get(ctx.params.id ?? '');
}

route('get', '/projects/:id', (ctx) => {
  const folder = folderOr404(ctx);
  if (!folder) return status(404, { error: true, message: 'Project not found' });
  const level = folderAccess(ctx.store, folder, viewer(ctx));
  if (!level) return status(403, { error: true, message: 'No access' });
  return {
    error: false,
    data: {
      projectMetadata: restFolderItem(ctx.store, folder, viewer(ctx)),
      userAccessLevel: level,
    },
  };
});

route('get', '/projects/:id/access_level', (ctx) => {
  const folder = folderOr404(ctx);
  if (!folder) return status(404, { error: true, message: 'Project not found' });
  return folderAccess(ctx.store, folder, viewer(ctx)) ?? 'view';
});

route('get', '/projects/:id/content', (ctx) => {
  const folder = folderOr404(ctx);
  if (!folder) return status(404, { error: true, message: 'Project not found' });
  const userId = viewer(ctx);
  const folders = foldersTable(ctx.store)
    .list((child) => child.parentId === folder.id && !child.deletedAt)
    .flatMap((child) => {
      const level = folderAccess(ctx.store, child, userId);
      return level ? [{ ...restFolderItem(ctx.store, child, userId), userAccessLevel: level }] : [];
    });
  const documents = allDocuments(ctx.store)
    .filter((doc) => doc.projectId === folder.id && !doc.deletedAt)
    .flatMap((doc) => {
      const level = documentAccess(ctx.store, doc, userId);
      return level ? [{ ...restDocumentItem(ctx.store, doc, userId), userAccessLevel: level }] : [];
    });
  return { error: false, data: [...folders, ...documents] };
});

route('get', '/projects/:id/permissions', (ctx) => {
  const folder = folderOr404(ctx);
  if (!folder) return status(404, { error: true, message: 'Project not found' });
  return sharePermissionV2(folder.id, folder.ownerId, folder.share);
});

route('post', '/projects/preview', async (ctx) => {
  const body = (await ctx.json<{ project_ids?: string[]; ids?: string[] }>()) ?? {};
  const userId = viewer(ctx);
  const previews = (body.project_ids ?? body.ids ?? []).map((id) => {
    const folder = foldersTable(ctx.store).get(id);
    if (!folder || folder.deletedAt) return { id, access: 'does_not_exist' };
    if (!folderAccess(ctx.store, folder, userId)) return { id, access: 'no_access' };
    return {
      id,
      name: folder.name,
      owner: folder.ownerId,
      path: folderPath(ctx.store, folder.parentId).map((parent) => parent.name),
      updatedAt: folder.updatedAt,
      access: 'access',
    };
  });
  return { previews };
});

// --- documents (previews, permissions) ----------------------------------------

route('post', '/documents/preview', async (ctx) => {
  const body = (await ctx.json<{ document_ids?: string[] }>()) ?? {};
  const userId = viewer(ctx);
  const previews = (body.document_ids ?? []).map((id) => {
    const doc = getDocument(ctx.store, id);
    if (!doc || doc.deletedAt) return { document_id: id, type: 'does_not_exist' };
    if (!documentAccess(ctx.store, doc, userId)) return { document_id: id, type: 'no_access' };
    return {
      type: 'access',
      document_id: doc.id,
      document_name: doc.name,
      file_type: doc.fileType ?? undefined,
      owner: doc.ownerId,
      sub_type: doc.subType ? { type: doc.subType } : undefined,
      updated_at: doc.updatedAt,
      appearance: doc.appearance ?? undefined,
    };
  });
  return { previews };
});

// A document's icon and color, chosen from its title (`setEntityAppearance`).
route('put', '/documents/:id/appearance', async (ctx) => {
  const doc = getDocument(ctx.store, ctx.params.id ?? '');
  if (!doc) return status(404, { error: true, message: 'Document not found' });
  const chosen = await ctx.json<{ icon?: unknown; color?: unknown }>();
  const appearance =
    chosen?.icon == null && chosen?.color == null ? null : { icon: chosen.icon ?? null, color: chosen.color ?? null };
  patchDocument(ctx.store, doc.id, { appearance });
  const patched = getDocument(ctx.store, doc.id);
  const entity = patched ? documentEntity(ctx.store, patched, viewer(ctx)) : undefined;
  if (entity) notifyRestChange([updated(entity)]);
  return success();
});

route('get', '/documents/:id/permissions', (ctx) => {
  const doc = getDocument(ctx.store, ctx.params.id ?? '');
  if (!doc) return status(404, { error: true, message: 'Document not found' });
  const teamAccess = (doc as { teamAccess?: AccessLevel }).teamAccess;
  const share = doc.share ?? { ...NO_SHARING, teamShareAccessLevel: teamAccess ?? 'edit' };
  return { documentPermissions: sharePermissionV2(doc.id, doc.ownerId, share) };
});

// --- access requests and direct grants ----------------------------------------

const ENTITY_TYPES: Record<string, string> = {
  document: 'DOCUMENT',
  project: 'PROJECT',
  chat: 'CHAT',
  initiative: 'INITIATIVE',
  database: 'DATABASE',
  call: 'CALL',
  email_thread: 'EMAIL_THREAD',
  agent_session: 'AGENT_SESSION',
  external_chat: 'EXTERNAL_CHAT',
  harness: 'HARNESS',
  dashboard: 'DASHBOARD',
};

type Target = {
  entityType: string;
  entityId: string;
  name: string;
  ownerId: string;
  level: AccessLevel | null;
  grants: { userId: string; accessLevel: AccessLevel }[];
  setGrants(grants: { userId: string; accessLevel: AccessLevel }[]): void;
};

function target(ctx: DemoCtx): Target | undefined {
  const entityType = ctx.params.type ?? '';
  const entityId = ctx.params.id ?? '';
  const userId = viewer(ctx);
  if (entityType === 'document') {
    const doc = getDocument(ctx.store, entityId);
    if (!doc) return undefined;
    return {
      entityType,
      entityId,
      name: doc.name,
      ownerId: doc.ownerId,
      level: documentAccess(ctx.store, doc, userId),
      grants: doc.directAccess ?? [],
      setGrants: (grants) => patchDocument(ctx.store, entityId, { directAccess: grants }),
    };
  }
  if (entityType === 'project') {
    const folder = foldersTable(ctx.store).get(entityId);
    if (!folder) return undefined;
    return {
      entityType,
      entityId,
      name: folder.name,
      ownerId: folder.ownerId,
      level: folderAccess(ctx.store, folder, userId),
      grants: folder.directAccess,
      setGrants: (grants) => foldersTable(ctx.store).update(entityId, { directAccess: grants }),
    };
  }
  // Another domain's entity: its Soup row names it; grants live here.
  const graphqlType = ENTITY_TYPES[entityType] ?? entityType.toUpperCase();
  const entity = findSoupEntity({ entityType: graphqlType, entityId }, graphqlContext(ctx));
  const key = `${graphqlType}:${entityId}`;
  const row = sharesTable(ctx.store).get(key);
  const ownerId = String(entity?.ownerId ?? (entity?.metadata as { ownerId?: string } | undefined)?.ownerId ?? userId);
  const grants = row?.directAccess ?? [];
  return {
    entityType,
    entityId,
    name: String(entity?.name ?? entity?.displayName ?? ''),
    ownerId,
    level: accessLevelOf({ ownerId, share: row?.share ?? { ...NO_SHARING, teamShareAccessLevel: 'edit' }, directAccess: grants }, userId),
    grants,
    setGrants: (next) =>
      sharesTable(ctx.store).upsert({ id: key, share: row?.share ?? { ...NO_SHARING }, directAccess: next }),
  };
}

function accessRequest(row: AccessRequestRow) {
  return {
    id: row.id,
    requesterId: row.requesterId,
    requestedLevel: row.requestedLevel,
    grantedLevel: row.grantedLevel ?? undefined,
    status: row.status,
    revision: row.revision,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    resolvedAt: row.resolvedAt ?? undefined,
  };
}

function requestsFor(ctx: DemoCtx, item: Target) {
  return accessRequestsTable(ctx.store)
    .list((row) => row.entityType === item.entityType && row.entityId === item.entityId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function changed(item: Target) {
  emitGateway({
    type: 'access_requests_changed',
    data: { entityType: item.entityType, entityId: item.entityId },
  });
}

const PAGE = 20;

route('get', '/entities/:type/:id/access-requests', (ctx) => {
  const item = target(ctx);
  if (!item) return status(404, { error: 'not_found' });
  const userId = viewer(ctx);
  const canReview = item.level === 'owner' || item.level === 'edit';
  const all = requestsFor(ctx, item);
  const pending = all.filter((row) => row.status === 'pending');
  const offset = Number(ctx.query.get('offset') ?? 0) || 0;
  const mine = all.filter((row) => row.requesterId === userId).at(-1);
  return {
    accessLevel: item.level ?? undefined,
    canReview,
    entityName: item.name,
    mine: mine ? accessRequest(mine) : undefined,
    nextOffset: canReview && offset + PAGE < pending.length ? offset + PAGE : undefined,
    owner: item.level ? item.ownerId : undefined,
    pendingCount: canReview ? pending.length : 0,
    requests: canReview ? pending.slice(offset, offset + PAGE).map(accessRequest) : [],
    supportedLevels: ['view', 'comment', 'edit'],
  };
});

route('put', '/entities/:type/:id/access-requests/mine', async (ctx) => {
  const item = target(ctx);
  if (!item) return status(404, { error: 'not_found' });
  const body = (await ctx.json<{ requestedLevel?: AccessLevel; revision?: number }>()) ?? {};
  const userId = viewer(ctx);
  const now = ctx.now().toISOString();
  const existing = requestsFor(ctx, item).find(
    (row) => row.requesterId === userId && row.status === 'pending'
  );
  const row: AccessRequestRow = existing
    ? { ...existing, requestedLevel: body.requestedLevel ?? existing.requestedLevel, revision: existing.revision + 1, updatedAt: now }
    : {
        id: ctx.ids.fresh(),
        entityType: item.entityType,
        entityId: item.entityId,
        requesterId: userId,
        requestedLevel: body.requestedLevel ?? 'view',
        grantedLevel: null,
        status: 'pending',
        revision: 1,
        createdAt: now,
        updatedAt: now,
        resolvedAt: null,
      };
  accessRequestsTable(ctx.store).upsert(row);
  changed(item);
  return accessRequest(row);
});

route('delete', '/entities/:type/:id/access-requests/mine', (ctx) => {
  const item = target(ctx);
  if (!item) return status(404, { error: 'not_found' });
  const userId = viewer(ctx);
  const now = ctx.now().toISOString();
  for (const row of requestsFor(ctx, item)) {
    if (row.requesterId === userId && row.status === 'pending') {
      accessRequestsTable(ctx.store).update(row.id, { status: 'cancelled', revision: row.revision + 1, updatedAt: now, resolvedAt: now });
    }
  }
  changed(item);
  return undefined;
});

route('post', '/entities/:type/:id/access-requests/:requestId/resolve', async (ctx) => {
  const item = target(ctx);
  if (!item) return status(404, { error: 'not_found' });
  const row = accessRequestsTable(ctx.store).get(ctx.params.requestId ?? '');
  if (!row) return status(404, { error: 'not_found' });
  const body = (await ctx.json<{ revision?: number; grantedLevel?: AccessLevel | null }>()) ?? {};
  const now = ctx.now().toISOString();
  const granted = body.grantedLevel ?? null;
  const next = accessRequestsTable(ctx.store).update(row.id, {
    status: granted ? 'approved' : 'denied',
    grantedLevel: granted,
    revision: row.revision + 1,
    updatedAt: now,
    resolvedAt: now,
  })!;
  if (granted) {
    item.setGrants([
      ...item.grants.filter((grant) => grant.userId !== row.requesterId),
      { userId: row.requesterId, accessLevel: granted },
    ]);
  }
  changed(item);
  return accessRequest(next);
});

route('get', '/entities/:type/:id/direct-access', (ctx) => {
  const item = target(ctx);
  if (!item) return status(404, { error: 'not_found' });
  return item.grants;
});

route('put', '/entities/:type/:id/direct-access/:userId', async (ctx) => {
  const item = target(ctx);
  if (!item) return status(404, { error: 'not_found' });
  const body = (await ctx.json<{ accessLevel?: AccessLevel }>()) ?? {};
  const userId = ctx.params.userId ?? '';
  item.setGrants([
    ...item.grants.filter((grant) => grant.userId !== userId),
    { userId, accessLevel: body.accessLevel ?? 'view' },
  ]);
  changed(item);
  return undefined;
});

route('delete', '/entities/:type/:id/direct-access/:userId', (ctx) => {
  const item = target(ctx);
  if (!item) return status(404, { error: 'not_found' });
  item.setGrants(item.grants.filter((grant) => grant.userId !== ctx.params.userId));
  changed(item);
  return undefined;
});

// --- pins (retired API, still answered) ------------------------------------------

route('get', '/pins', () => ({ error: false, data: { pins: [] } }));
route('post', '/pins/:id', success);
route('delete', '/pins/:id', success);
route('patch', '/pins', success);

