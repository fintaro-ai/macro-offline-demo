/**
 * Task REST endpoints: creation (`create_task`), duplicates and similar
 * tasks, short ids and branch names, team slugs, linked pull requests and
 * task templates. Placeholders where the documents domain might answer the
 * same route; this domain's answers win otherwise.
 */
import { registerSoupEntity } from '../../graphql/soup/entities';
import { json, noContent, status } from '../../runtime/reply';
import {
  type DemoCtx,
  definePlaceholderRoutes,
} from '../../runtime/router';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { propertyDateGroupKey } from '@queries/soup/grouped/date-ranges';
import { recordActivity } from './activity';
import { asArray, isRecord, OWNER, SYS, TPD, viewerId } from './model';
import { fromRestValue, putValue, setValue } from './properties';
import {
  attachRequiredProperties,
  nextTaskNumber,
  propertyGroupKeys,
  shortId,
  TASK_LITERALS,
  type TaskRow,
  taskEntities,
  taskSortValue,
  tasksTable,
} from './tasks';
import { prsForTask, pullRequestsTable } from './reviews-model';

registerSoupEntity(
  'DOCUMENT',
  {
    filterKey: 'documentFilter',
    list: taskEntities,
    literals: TASK_LITERALS,
    sortValue: taskSortValue,
    groupKeys: (entity, groupBy, context) =>
      propertyGroupKeys(
        context.store,
        entity.id,
        'TASK',
        groupBy as Record<string, unknown>,
        propertyDateGroupKey
      ),
    groupLabel: (key, groupBy, context) => {
      if (groupBy.field !== 'PROJECT' || !key) return undefined;
      const row = context.store
        .table<{ id: string; name: string }>(TPD.initiatives)
        .get(key);
      return row?.name;
    },
  },
  { owner: OWNER }
);

export type CreateTaskInput = {
  name: string;
  markdown?: string;
  ownerId: string;
  propertyValues?: { definitionId: string; value: ReturnType<typeof fromRestValue> }[];
  shareWithTeam?: boolean;
  id?: string;
  createdAt?: string;
};

/** Creates a task with its required properties; used by REST and imports. */
export function createTask(store: DemoStore, input: CreateTaskInput): TaskRow {
  const now = input.createdAt ?? new Date().toISOString();
  const id = input.id ?? ids.fresh();
  const task: TaskRow = {
    id,
    name: input.name,
    ownerId: input.ownerId,
    number: nextTaskNumber(store),
    markdown: input.markdown ?? '',
    createdAt: now,
    updatedAt: now,
    viewedAt: now,
    deletedAt: null,
    teamId: null,
  };
  tasksTable(store).insert(task);
  attachRequiredProperties(store, id);
  for (const entry of input.propertyValues ?? []) {
    // Writes with side effects keep parents, subtasks and dependencies whole.
    setValue(store, 'DOCUMENT', id, entry.definitionId, entry.value, input.ownerId);
  }
  recordActivity(store, {
    actorId: input.ownerId,
    entityType: 'DOCUMENT',
    entityId: id,
    action: { __typename: 'GraphqlActivityCreated', nothing: true },
  });
  return task;
}

function documentMetadata(task: TaskRow) {
  return {
    documentId: task.id,
    documentName: task.name,
    documentVersionId: 1,
    owner: task.ownerId,
    fileType: 'md',
    subType: 'task',
    projectId: null,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    deletedAt: null,
    sha: null,
    documentFamilyId: null,
    branchedFromId: null,
    branchedFromVersionId: null,
  };
}

// The documents domain's sync helpers, looked up so a missing or renamed
// module never breaks this domain.
const DOCS_MODULES = import.meta.glob([
  '../documents-editors/content/markdown-loro.ts',
  '../documents-editors/sync/rooms.ts',
  '../documents-editors/model.ts',
]);
type DocsLoro = {
  buildNewMarkdownSnapshot(
    key: string,
    markdown: string,
    userId: string,
    now: Date
  ): Promise<{ snapshot: Uint8Array; peers: Record<string, string> }>;
};
type DocsRooms = {
  putSyncSnapshot(
    store: DemoStore,
    id: string,
    snapshot: Uint8Array,
    kind?: 'markdown',
    peers?: Record<string, string>
  ): void;
};
type DocsModel = {
  base64FromBytes(bytes: Uint8Array): string;
  mintDocumentToken(id: string, userId: string, level: 'owner', now: Date): string;
};

/** The documents domain's sync helpers, when that domain is loaded. */
async function initialSnapshot(
  ctx: DemoCtx,
  task: TaskRow
): Promise<{ snapshot: string; token: string }> {
  try {
    const load = (path: string) => DOCS_MODULES[`../documents-editors/${path}.ts`]?.();
    const [loro, rooms, model] = (await Promise.all([
      load('content/markdown-loro'),
      load('sync/rooms'),
      load('model'),
    ])) as [DocsLoro | undefined, DocsRooms | undefined, DocsModel | undefined];
    if (!loro || !rooms || !model) throw new Error('documents domain missing');
    const built = await loro.buildNewMarkdownSnapshot(
      `task:${task.id}`,
      task.markdown,
      task.ownerId,
      ctx.now()
    );
    rooms.putSyncSnapshot(ctx.store, task.id, built.snapshot, 'markdown', built.peers);
    return {
      snapshot: model.base64FromBytes(built.snapshot),
      token: model.mintDocumentToken(task.id, task.ownerId, 'owner', ctx.now()),
    };
  } catch (error) {
    console.warn('[demo] tasks: no initial snapshot', error);
    return { snapshot: '', token: 'demo-token' };
  }
}

function slugTask(store: DemoStore, slug: string): TaskRow | undefined {
  const match = /^[A-Za-z]+-(\d+)$/.exec(slug.trim());
  if (!match) return undefined;
  const number = Number(match[1]);
  return tasksTable(store).list((task) => task.number === number)[0];
}

function words(text: string): Set<string> {
  return new Set(
    text
      .toLocaleLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length > 3)
  );
}

export function similarTasks(store: DemoStore, name: string, excludeId?: string) {
  const query = words(name);
  if (!query.size) return [];
  return tasksTable(store)
    .list((task) => task.id !== excludeId && !task.deletedAt)
    .map((task) => {
      const candidate = words(task.name);
      const shared = [...query].filter((word) => candidate.has(word)).length;
      return { task, score: shared / Math.max(query.size, candidate.size, 1) };
    })
    .filter((entry) => entry.score >= 0.34)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

type TemplateRow = {
  id: string;
  name: string;
  revision: number;
  userId: string | null;
  teamId: string | null;
  creatorId: string | null;
  configuration: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

function templates(store: DemoStore) {
  return store.table<TemplateRow>(TPD.templates);
}

function toTemplate(row: TemplateRow, viewer: string) {
  return {
    id: row.id,
    name: row.name,
    revision: row.revision,
    canManage: row.userId === viewer || row.teamId !== null,
    configuration: row.configuration,
    userId: row.userId ?? undefined,
    teamId: row.teamId ?? undefined,
    creatorId: row.creatorId ?? undefined,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

definePlaceholderRoutes('dss', (r) => {
  r.post('/documents/create_task', async (ctx) => {
    const body = (await ctx.json<Record<string, unknown>>()) ?? {};
    const owner = viewerId(ctx);
    const values = asArray(body.propertyValues as Record<string, unknown>[]).map(
      (entry) => ({
        definitionId: String(entry.propertyId ?? entry.property_id),
        value: fromRestValue(entry.value),
      })
    );
    const task = createTask(ctx.store, {
      name: String(body.taskName ?? ''),
      markdown: typeof body.markdown === 'string' ? body.markdown : '',
      ownerId: owner,
      propertyValues: values,
      shareWithTeam: body.shareWithTeam !== false,
    });
    const { snapshot, token } = await initialSnapshot(ctx, task);
    return {
      documentId: task.id,
      documentMetadata: documentMetadata(task),
      initialSnapshot: snapshot,
      token,
      teamTaskId: task.number,
    };
  });

  r.get('/documents/:id/duplicates', (ctx) => {
    const task = tasksTable(ctx.store).get(ctx.params.id ?? '');
    if (!task) return { duplicates: [] };
    const dismissed = ctx.store.kv.get<string[]>(`tpd:dismissed:${task.id}`) ?? [];
    return {
      duplicates: similarTasks(ctx.store, task.name, task.id)
        .filter((entry) => entry.score >= 0.5 && !dismissed.includes(entry.task.id))
        .slice(0, 2)
        .map((entry) => ({
          id: ids.uuid(`tpd:duplicate:${task.id}:${entry.task.id}`),
          taskId: entry.task.id,
          taskName: entry.task.name,
          vectorScore: Math.round((0.7 + entry.score * 0.25) * 100) / 100,
          judgeReason:
            ctx.locale === 'de'
              ? 'Gleiches Ziel und überschneidende Formulierung.'
              : 'Same goal and overlapping wording.',
        })),
    };
  });

  r.post('/documents/similarity_search', async (ctx) => {
    const body = (await ctx.json<{ taskName?: string }>()) ?? {};
    return {
      results: similarTasks(ctx.store, body.taskName ?? '').map((entry) => ({
        taskId: entry.task.id,
        taskName: entry.task.name,
        vectorScore: Math.round((0.6 + entry.score * 0.35) * 100) / 100,
      })),
    };
  });

  r.post('/documents/:id/duplicates/dismiss', async (ctx) => {
    const body = (await ctx.json<{ matchIds?: string[] }>()) ?? {};
    const id = ctx.params.id ?? '';
    const task = tasksTable(ctx.store).get(id);
    const dismissed = ctx.store.kv.get<string[]>(`tpd:dismissed:${id}`) ?? [];
    const matched = task
      ? similarTasks(ctx.store, task.name, id)
          .filter((entry) =>
            asArray(body.matchIds).includes(ids.uuid(`tpd:duplicate:${id}:${entry.task.id}`))
          )
          .map((entry) => entry.task.id)
      : [];
    ctx.store.kv.set(`tpd:dismissed:${id}`, [...dismissed, ...matched]);
    return { success: true };
  });

  r.post('/documents/:id/duplicates/:matchId/delete_this', (ctx) => {
    const id = ctx.params.id ?? '';
    if (tasksTable(ctx.store).get(id)) {
      tasksTable(ctx.store).update(id, { deletedAt: new Date().toISOString() });
      recordActivity(ctx.store, {
        actorId: viewerId(ctx),
        entityType: 'DOCUMENT',
        entityId: id,
        action: { __typename: 'GraphqlActivityDeleted', nothing: true },
      });
    }
    return { success: true };
  });

  r.get('/documents/:id/short_id', (ctx) => {
    const task = tasksTable(ctx.store).get(ctx.params.id ?? '');
    return task ? { shortId: shortId(task) } : status(404, { error: 'not found' });
  });

  r.get('/documents/:id/branch_name', (ctx) => {
    const task = tasksTable(ctx.store).get(ctx.params.id ?? '');
    if (!task) return status(404, { error: 'not found' });
    const slug = task.name
      .toLocaleLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40);
    return { shortId: shortId(task), branchName: `lena/${shortId(task).toLowerCase()}-${slug}` };
  });

  r.get('/documents/slug/:slug', (ctx) => {
    const task = slugTask(ctx.store, ctx.params.slug ?? '');
    if (!task) return status(404, { error: 'not found' });
    return {
      data: {
        documentMetadata: documentMetadata(task),
        userAccessLevel: task.ownerId === viewerId(ctx) ? 'owner' : 'edit',
      },
    };
  });

  r.get('/documents/:id/github_prs', (ctx) => ({
    pullRequests: prsForTask(ctx.store, ctx.params.id ?? ''),
  }));

  r.post('/documents/github_prs/tasks', async (ctx) => {
    const body = (await ctx.json<{ githubKeys?: string[] }>()) ?? {};
    const prs = pullRequestsTable(ctx.store).list();
    return {
      pullRequests: asArray(body.githubKeys).map((githubKey) => ({
        githubKey,
        taskIds: prs.find((pr) => pr.githubKey === githubKey)?.taskIds ?? [],
      })),
    };
  });

  r.get('/task_templates', (ctx) => {
    const viewer = viewerId(ctx);
    const teamId = ctx.query.get('teamId');
    return templates(ctx.store)
      .list((row) => (teamId ? row.teamId === teamId : row.userId === viewer || row.teamId !== null))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((row) => toTemplate(row, viewer));
  });

  r.get('/task_templates/:id', (ctx) => {
    const row = templates(ctx.store).get(ctx.params.id ?? '');
    return row ? toTemplate(row, viewerId(ctx)) : status(404, { error: 'not found' });
  });

  r.post('/task_templates', async (ctx) => {
    const body = (await ctx.json<Record<string, unknown>>()) ?? {};
    const now = new Date().toISOString();
    const viewer = viewerId(ctx);
    const teamId = typeof body.teamId === 'string' ? body.teamId : null;
    const row: TemplateRow = {
      id: ids.fresh(),
      name: String(body.name ?? ''),
      revision: 1,
      userId: teamId ? null : viewer,
      teamId,
      creatorId: viewer,
      configuration: isRecord(body.configuration) ? body.configuration : { propertyIds: [], descriptionMarkdown: '' },
      createdAt: now,
      updatedAt: now,
    };
    templates(ctx.store).insert(row);
    return toTemplate(row, viewer);
  });

  r.put('/task_templates/:id', async (ctx) => {
    const row = templates(ctx.store).get(ctx.params.id ?? '');
    if (!row) return status(404, { error: 'not found' });
    const body = (await ctx.json<Record<string, unknown>>()) ?? {};
    if (typeof body.revision === 'number' && body.revision !== row.revision) {
      return status(409, { error: 'conflict', message: 'Template changed meanwhile' });
    }
    const next = templates(ctx.store).update(row.id, {
      name: typeof body.name === 'string' ? body.name : row.name,
      configuration: isRecord(body.configuration) ? body.configuration : row.configuration,
      revision: row.revision + 1,
      updatedAt: new Date().toISOString(),
    })!;
    return toTemplate(next, viewerId(ctx));
  });

  r.delete('/task_templates/:id', (ctx) => {
    const row = templates(ctx.store).get(ctx.params.id ?? '');
    if (!row) return noContent();
    const revision = Number(ctx.query.get('revision'));
    if (revision && revision !== row.revision) {
      return status(409, { error: 'conflict', message: 'Template changed meanwhile' });
    }
    templates(ctx.store).remove(row.id);
    return json({});
  });
});

export { putValue, SYS };
