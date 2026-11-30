/**
 * Hooks this domain's entities into the generic entity mutations the Drive
 * domain answers (rename, trash, restore, delete, duplicate, move, share)
 * and its favorites. Looked up lazily, so this domain works without it.
 */
import type { DemoGraphqlContext } from '../../graphql/resolvers';
import type { SoupEntity } from '../../graphql/soup/entities';
import { defineSharedRoutes } from '../../runtime/router';
import { registerLoadHook } from '../../store/hooks';
import { ids } from '../../store/ids';
import { recordActivity } from './activity';
import { DB } from './databases-model';
import { formsTable } from './forms';
import { toInitiativeEntity } from './initiatives';
import { initiativesTable } from './initiatives-model';
import { OWNER } from './model';
import { propsTable, putValue } from './properties';
import { type TaskRow, nextTaskNumber, tasksTable, toTaskEntity } from './tasks';

type Result = SoupEntity | { __typename: string; [key: string]: unknown }[] | null | undefined;
type Handlers = Partial<Record<'rename' | 'move' | 'trash' | 'restore' | 'deletePermanently' | 'duplicate' | 'setSharePolicy', (...args: never[]) => Result>>;
type ActionsModule = {
  registerEntityActions(type: string, handlers: Handlers): void;
  entityActions(type: string): Handlers | undefined;
};

const MODULES = import.meta.glob<ActionsModule>('../storage-drive-projects/entity-actions.ts', { eager: true });
const actions = Object.values(MODULES)[0];

function now() {
  return new Date().toISOString();
}

function taskEntity(context: DemoGraphqlContext, task: TaskRow) {
  return toTaskEntity(context.store, task, context.viewerId);
}

const TASK_ACTIONS = {
  rename: (id: string, name: string, context: DemoGraphqlContext) => {
    const task = tasksTable(context.store).update(id, { name, updatedAt: now() });
    if (!task) return undefined;
    recordActivity(context.store, { actorId: context.viewerId, entityType: 'DOCUMENT', entityId: id, action: { __typename: 'GraphqlActivityEdited', nothing: true } });
    return taskEntity(context, task);
  },
  trash: (id: string, context: DemoGraphqlContext) => {
    const task = tasksTable(context.store).update(id, { deletedAt: now() });
    if (!task) return undefined;
    recordActivity(context.store, { actorId: context.viewerId, entityType: 'DOCUMENT', entityId: id, action: { __typename: 'GraphqlActivityDeleted', nothing: true } });
    return taskEntity(context, task);
  },
  restore: (id: string, context: DemoGraphqlContext) => {
    const task = tasksTable(context.store).update(id, { deletedAt: null, updatedAt: now() });
    return task ? taskEntity(context, task) : undefined;
  },
  deletePermanently: (id: string, context: DemoGraphqlContext) => {
    if (!tasksTable(context.store).remove(id)) return undefined;
    propsTable(context.store).remove(id);
    return [{ __typename: 'GraphqlCacheDeletion', graphqlTypeName: 'GraphqlSoupDocument', entityId: id }];
  },
  duplicate: (id: string, name: string | null, context: DemoGraphqlContext) => {
    const source = tasksTable(context.store).get(id);
    if (!source) return undefined;
    const copyId = ids.fresh();
    const stamp = now();
    const copy = tasksTable(context.store).insert({
      ...source,
      id: copyId,
      name: name || (context.locale === 'de' ? `Kopie von ${source.name}` : `Copy of ${source.name}`),
      number: nextTaskNumber(context.store),
      ownerId: context.viewerId,
      createdAt: stamp,
      updatedAt: stamp,
      viewedAt: stamp,
      deletedAt: null,
      favoritedBy: [],
    });
    for (const [definitionId, assignment] of Object.entries(propsTable(context.store).get(id)?.values ?? {})) {
      putValue(context.store, 'DOCUMENT', copyId, definitionId, assignment.value);
    }
    return taskEntity(context, copy);
  },
};

const INITIATIVE_ACTIONS = {
  rename: (id: string, name: string, context: DemoGraphqlContext) => {
    const row = initiativesTable(context.store).update(id, { name, updatedAt: now() });
    return row ? toInitiativeEntity(context.store, row, context.viewerId) : undefined;
  },
  trash: (id: string, context: DemoGraphqlContext) => {
    const row = initiativesTable(context.store).update(id, { deletedAt: now() });
    return row ? toInitiativeEntity(context.store, row, context.viewerId) : undefined;
  },
  restore: (id: string, context: DemoGraphqlContext) => {
    const row = initiativesTable(context.store).update(id, { deletedAt: null });
    return row ? toInitiativeEntity(context.store, row, context.viewerId) : undefined;
  },
  deletePermanently: (id: string, context: DemoGraphqlContext) =>
    initiativesTable(context.store).remove(id)
      ? [{ __typename: 'GraphqlCacheDeletion', graphqlTypeName: 'GraphqlSoupInitiative', entityId: id }]
      : undefined,
};

/** Databases and forms are not Soup entities: an empty effect list is success. */
const DATABASE_ACTIONS = {
  rename: (id: string, name: string, context: DemoGraphqlContext) =>
    DB.databases(context.store).update(id, { name, updatedAt: now() }) ? [] : undefined,
  trash: (id: string, context: DemoGraphqlContext) =>
    DB.databases(context.store).update(id, { trashedAt: now() }) ? [] : undefined,
  restore: (id: string, context: DemoGraphqlContext) =>
    DB.databases(context.store).update(id, { trashedAt: null }) ? [] : undefined,
  deletePermanently: (id: string, context: DemoGraphqlContext) =>
    DB.databases(context.store).remove(id) ? [] : undefined,
};

const FORM_ACTIONS = {
  rename: (id: string, name: string, context: DemoGraphqlContext) =>
    formsTable(context.store).update(id, { name, updatedAt: now() }) ? [] : undefined,
  trash: (id: string, context: DemoGraphqlContext) =>
    formsTable(context.store).update(id, { trashedAt: now() }) ? [] : undefined,
  restore: (id: string, context: DemoGraphqlContext) =>
    formsTable(context.store).update(id, { trashedAt: null }) ? [] : undefined,
  deletePermanently: (id: string, context: DemoGraphqlContext) =>
    formsTable(context.store).remove(id) ? [] : undefined,
};

/** Mine first; another domain's handler for ids that are not mine. */
function chain(type: string, mine: Record<string, (...args: never[]) => Result>) {
  if (!actions) return;
  const theirs = actions.entityActions(type) ?? {};
  const merged: Handlers = { ...theirs };
  for (const [name, handler] of Object.entries(mine)) {
    const fallback = theirs[name as keyof Handlers] as ((...args: unknown[]) => Result) | undefined;
    merged[name as keyof Handlers] = ((...args: unknown[]) => {
      const result = (handler as (...args: unknown[]) => Result)(...args);
      if (result !== undefined) return result;
      return fallback ? fallback(...args) : null;
    }) as never;
  }
  actions.registerEntityActions(type, merged);
}

let chained = false;

// After every domain registered (load hooks run once the world is loaded).
registerLoadHook(() => {
  if (chained) return;
  chained = true;
  chain('DOCUMENT', TASK_ACTIONS as never);
  chain('INITIATIVE', INITIATIVE_ACTIONS as never);
  chain('DATABASE', DATABASE_ACTIONS as never);
  chain('FORM', FORM_ACTIONS as never);
});

// --- task bodies --------------------------------------------------------------

const DOC_MODULES = import.meta.glob([
  '../documents-editors/content/markdown-loro.ts',
  '../documents-editors/sync/rooms.ts',
]);

type BuildSnapshot = (
  key: string,
  markdown: string,
  userId: string,
  now: Date
) => Promise<{ snapshot: Uint8Array; peers: Record<string, string> }>;
type PutSnapshot = (
  store: Parameters<Parameters<typeof registerLoadHook>[0]>[0],
  id: string,
  snapshot: Uint8Array,
  kind?: 'markdown',
  peers?: Record<string, string>
) => void;

/**
 * Seeded tasks with written descriptions get them as their collaborative
 * body (the documents domain otherwise writes a generic one on first open).
 */
registerLoadHook((store) => {
  const loro = DOC_MODULES['../documents-editors/content/markdown-loro.ts'];
  const rooms = DOC_MODULES['../documents-editors/sync/rooms.ts'];
  if (!loro || !rooms) return;
  const pending = tasksTable(store).list(
    (task) => task.markdown.length > 0 && !store.table('docs_sync').get(task.id)
  );
  if (!pending.length) return;
  const seed = async () => {
    const [loroModule, roomsModule] = (await Promise.all([loro(), rooms()])) as [
      { buildNewMarkdownSnapshot: BuildSnapshot },
      { putSyncSnapshot: PutSnapshot },
    ];
    for (const task of pending) {
      if (store.table('docs_sync').get(task.id)) continue;
      const built = await loroModule.buildNewMarkdownSnapshot(`task:${task.id}`, task.markdown, task.ownerId, new Date(task.createdAt));
      roomsModule.putSyncSnapshot(store, task.id, built.snapshot, 'markdown', built.peers);
    }
  };
  seed().catch((error: unknown) => console.warn('[demo] tasks: bodies not seeded', error));
});

// --- collab surfaces (project descriptions) ------------------------------------

function base64Url(value: Record<string, unknown>): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

/** A sync permission JWT; the app decodes it and never verifies it. */
function surfaceToken(id: string, userId: string): string {
  return `${base64Url({ alg: 'HS256', typ: 'JWT' })}.${base64Url({
    document_id: id,
    user_id: userId,
    access_level: 'edit',
    exp: Math.floor(Date.now() / 1000) + 30 * 24 * 3600,
  })}.demo`;
}

type SurfaceRow = { id: string; parentEntityType: string; parentEntityId: string; initialMarkdown: string };

function surfaces(store: Parameters<Parameters<typeof registerLoadHook>[0]>[0]) {
  return store.table<SurfaceRow>('docs_surfaces');
}

function surfaceResponse(row: SurfaceRow) {
  return { id: row.id, parentEntityId: row.parentEntityId, parentEntityType: row.parentEntityType, state: 'ready' };
}

// The documents domain seeds a room from `docs_surfaces`; these answer the
// surface itself unless that domain does.
defineSharedRoutes('dss', (r) => {
  r.put('/collab_surfaces/:id', async (ctx) => {
    const id = ctx.params.id ?? '';
    const body = (await ctx.json<Partial<SurfaceRow>>()) ?? {};
    const existing = surfaces(ctx.store).get(id);
    const row: SurfaceRow = existing ?? {
      id,
      parentEntityType: String(body.parentEntityType ?? 'initiative'),
      parentEntityId: String(body.parentEntityId ?? id),
      initialMarkdown: String(body.initialMarkdown ?? initiativesTable(ctx.store).get(id)?.description ?? ''),
    };
    if (!existing) surfaces(ctx.store).insert(row);
    return surfaceResponse(row);
  });
  r.get('/collab_surfaces/:id', (ctx) => {
    const id = ctx.params.id ?? '';
    const row = surfaces(ctx.store).get(id) ?? { id, parentEntityType: 'initiative', parentEntityId: id, initialMarkdown: '' };
    return surfaceResponse(row);
  });
  r.post('/collab_surfaces/:id/token', (ctx) => ({
    token: surfaceToken(ctx.params.id ?? '', ctx.store.session.userId ?? ''),
  }));
  r.delete('/collab_surfaces/:id', (ctx) => {
    surfaces(ctx.store).remove(ctx.params.id ?? '');
    return {};
  });
}, OWNER);
