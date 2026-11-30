/**
 * Imports as demo flows: the import ledger (Linear issues, Notion pages,
 * Slack channels), accepting staged rows (they become tasks a moment later,
 * with `import_updated` on the gateway), workspace reports (Notion, Linear,
 * Jira, HubSpot) and Slack export jobs whose upload is answered in the page.
 */
import { defineSharedRoutes, defineRoutes } from '../../runtime/router';
import { scheduleDemoEvent } from '../../runtime/timing';
import { emitGateway } from '../../runtime/ws/gateway';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { asArray, isRecord, OWNER, SYS, TPD, TPD_KV, viewerId } from './model';
import { V } from './properties';
import { createTask } from './tasks-rest';
import { PROPERTY_OPTION_IDS } from '@property/constants';

export type ImportEntityRow = {
  id: string;
  user_id: string;
  team_id: string | null;
  source: string;
  kind: string;
  foreign_id: string;
  parent_id: string | null;
  review_id: string | null;
  status: 'staged' | 'importing' | 'imported' | 'discarded';
  initiator: 'onboarding' | 'chat' | 'archive' | 'manual';
  metadata: Record<string, unknown>;
  entity_id: string | null;
  entity_type: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
};

export type ImportRunRow = {
  id: string;
  source: string;
  status: string;
  scanned?: number | null;
  updated_at: string;
};

function entities(store: DemoStore) {
  return store.table<ImportEntityRow>(TPD.importEntities);
}

function runs(store: DemoStore) {
  return store.table<ImportRunRow>(TPD.importRuns);
}

const PRIORITY: Record<string, string> = {
  urgent: PROPERTY_OPTION_IDS.PRIORITY.URGENT,
  high: PROPERTY_OPTION_IDS.PRIORITY.HIGH,
  medium: PROPERTY_OPTION_IDS.PRIORITY.MEDIUM,
  low: PROPERTY_OPTION_IDS.PRIORITY.LOW,
};

function importRow(store: DemoStore, row: ImportEntityRow) {
  const now = new Date().toISOString();
  let entityId: string | null = null;
  let entityType: string | null = null;
  if (row.source === 'linear' || row.source === 'jira') {
    const meta = row.metadata;
    const priority = PRIORITY[String(meta.priority ?? '').toLowerCase()];
    const task = createTask(store, {
      name: String(meta.title ?? meta.identifier ?? 'Import'),
      markdown: String(meta.description ?? ''),
      ownerId: row.user_id,
      propertyValues: [
        { definitionId: SYS.STATUS, value: V.select(PROPERTY_OPTION_IDS.STATUS.NOT_STARTED) },
        ...(priority ? [{ definitionId: SYS.PRIORITY, value: V.select(priority) }] : []),
      ],
    });
    entityId = task.id;
    entityType = 'document';
  }
  entities(store).update(row.id, { status: 'imported', entity_id: entityId, entity_type: entityType, updated_at: now });
}

function report(store: DemoStore, source: string) {
  const reports = store.kv.get<Record<string, Record<string, unknown>>>(TPD_KV.workspaceImports) ?? {};
  return reports[source] ?? null;
}

function emptyReport(status: string | null) {
  return {
    status,
    copy: 0,
    dataSources: 0,
    databaseRows: 0,
    databases: 0,
    documents: 0,
    hand: 0,
    imported: 0,
    pages: 0,
    skip: 0,
    taskRows: 0,
    tasks: 0,
    waiting: 0,
    writing: 0,
  };
}

defineRoutes(
  'cognition',
  (r) => {
    r.get('/import/state', (ctx) => {
      const viewer = viewerId(ctx);
      return {
        runs: runs(ctx.store)
          .list()
          .map(({ id: _id, ...run }) => run),
        entities: entities(ctx.store).list(
          (row) => row.user_id === viewer || row.team_id !== null
        ),
      };
    });

    r.post('/import/run', async (ctx) => {
      const body = (await ctx.json<{ import_ids?: string[]; discard_ids?: string[] }>()) ?? {};
      const now = new Date().toISOString();
      const discard = asArray(body.discard_ids);
      const accept = asArray(body.import_ids);
      for (const id of discard) entities(ctx.store).update(id, { status: 'discarded', updated_at: now });
      for (const id of accept) entities(ctx.store).update(id, { status: 'importing', updated_at: now });
      emitGateway({ type: 'import_updated', data: {} });
      const store = ctx.store;
      scheduleDemoEvent(2500, () => {
        for (const id of accept) {
          const row = entities(store).get(id);
          if (row?.status === 'importing') importRow(store, row);
        }
        emitGateway({ type: 'import_updated', data: {} });
      });
      return { discarded: discard.length, importing: accept.length };
    });

    r.post('/import/runs/:source/discover', (ctx) => {
      const source = ctx.params.source ?? 'linear';
      const now = new Date().toISOString();
      const existing = runs(ctx.store).list((run) => run.source === source)[0];
      const run: ImportRunRow = { id: existing?.id ?? ids.fresh(), source, status: 'ready', scanned: entities(ctx.store).count((row) => row.source === source), updated_at: now };
      runs(ctx.store).upsert(run);
      emitGateway({ type: 'import_updated', data: {} });
      return {};
    });

    r.get('/import/notion', (ctx) => report(ctx.store, 'notion') ?? emptyReport(null));
    r.post('/import/notion/cancel', (ctx) => report(ctx.store, 'notion') ?? emptyReport('dismissed'));
    r.get('/import/workspaces/:source', (ctx) => report(ctx.store, ctx.params.source ?? '') ?? emptyReport(null));
    r.post('/import/workspaces/:source/cancel', (ctx) => {
      const source = ctx.params.source ?? '';
      const reports = ctx.store.kv.get<Record<string, Record<string, unknown>>>(TPD_KV.workspaceImports) ?? {};
      const current = reports[source];
      if (current && (current.status === 'running' || current.status === 'importing')) {
        reports[source] = { ...current, status: 'dismissed' };
        ctx.store.kv.set(TPD_KV.workspaceImports, reports);
      }
      return reports[source] ?? emptyReport('dismissed');
    });
  },
  OWNER
);

// --- Slack export imports (channels sidebar) -----------------------------------------

type SlackJob = {
  id: string;
  teamId: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  fileName: string;
  parts: number;
  channels: number;
  messages: number;
};

function slackJobs(store: DemoStore) {
  return store.table<SlackJob>(TPD.slackImports);
}

function progress(job: SlackJob) {
  return {
    id: job.id,
    jobId: job.id,
    teamId: job.teamId,
    status: job.status,
    fileName: job.fileName,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    channelsTotal: job.channels,
    channelsDone: job.status === 'completed' ? job.channels : 0,
    messagesTotal: job.messages,
    messagesDone: job.status === 'completed' ? job.messages : 0,
    error: null,
  };
}

defineSharedRoutes('dss', (r) => {
  r.get('/slack/imports', (ctx) => {
    const items = slackJobs(ctx.store).list().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(progress);
    return { items, nextCursor: null };
  });
  r.post('/slack/imports', async (ctx) => {
    const body = (await ctx.json<Record<string, unknown>>()) ?? {};
    const now = new Date().toISOString();
    const job: SlackJob = {
      id: ids.fresh(),
      teamId: typeof body.teamId === 'string' ? body.teamId : null,
      status: 'uploading',
      createdAt: now,
      updatedAt: now,
      fileName: String(body.fileName ?? 'slack-export.zip'),
      parts: Number(body.parts ?? 1) || 1,
      channels: 6,
      messages: 1840,
    };
    slackJobs(ctx.store).insert(job);
    return progress(job);
  });
  r.get('/slack/imports/:job', (ctx) => {
    const job = slackJobs(ctx.store).get(ctx.params.job ?? '');
    return job ? progress(job) : { error: 'not found' };
  });
  r.post('/slack/imports/:job/uploads', async (ctx) => {
    const body = (await ctx.json<Record<string, unknown>>()) ?? {};
    const parts = asArray((body.parts ?? body.descriptors ?? [{}]) as unknown[]);
    return parts.map((descriptor, index) => ({
      url: `https://demo.invalid/static-file/slack-import/${ctx.params.job}/${index}`,
      requiredHeaders: {},
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      descriptor: isRecord(descriptor) ? descriptor : { index },
    }));
  });
  r.post('/slack/imports/:job/uploads/complete', (ctx) => {
    const job = slackJobs(ctx.store).get(ctx.params.job ?? '');
    return job ? progress(job) : {};
  });
  r.post('/slack/imports/:job/finalize', (ctx) => {
    const store = ctx.store;
    const id = ctx.params.job ?? '';
    const job = slackJobs(store).update(id, { status: 'processing', updatedAt: new Date().toISOString() });
    scheduleDemoEvent(3000, () => {
      const done = slackJobs(store).update(id, { status: 'completed', updatedAt: new Date().toISOString() });
      if (done) emitGateway({ type: 'slack_import_updated', data: { teamId: done.teamId, jobId: id, status: 'completed' } });
    });
    return job ? progress(job) : {};
  });
  r.post('/slack/imports/:job/cancel', (ctx) => {
    const job = slackJobs(ctx.store).update(ctx.params.job ?? '', { status: 'canceled', updatedAt: new Date().toISOString() });
    return job ? progress(job) : {};
  });
}, OWNER);

// Presigned upload targets of Slack export parts answer in the page.
defineSharedRoutes('static-file', (r) => {
  r.put('/slack-import/:job/:part', () => new Response(null, { status: 200 }));
}, OWNER);
