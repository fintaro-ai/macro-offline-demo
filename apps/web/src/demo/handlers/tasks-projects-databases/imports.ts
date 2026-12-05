/**
 * Imports as demo flows: the import ledger (Linear issues, Notion pages,
 * Slack channels), accepting staged rows (they become tasks a moment later,
 * with `import_updated` on the gateway), workspace reports (Notion, Linear,
 * Jira, HubSpot) and Slack export jobs whose upload is answered in the page.
 */
import type { ConversationKind } from '@service-storage/generated/schemas/conversationKind';
import type { CreateImport } from '@service-storage/generated/schemas/createImport';
import type { ImportLimits } from '@service-storage/generated/schemas/importLimits';
import type { ImportPage } from '@service-storage/generated/schemas/importPage';
import type { ImportProgress } from '@service-storage/generated/schemas/importProgress';
import type { JobStatus } from '@service-storage/generated/schemas/jobStatus';
import type { RegisterUploads } from '@service-storage/generated/schemas/registerUploads';
import type { UploadGrant } from '@service-storage/generated/schemas/uploadGrant';
import { status } from '../../runtime/reply';
import { defineSharedRoutes, defineRoutes } from '../../runtime/router';
import { scheduleDemoEvent } from '../../runtime/timing';
import { emitGateway } from '../../runtime/ws/gateway';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { teamOf } from '../auth/model';
import { asArray, OWNER, SYS, TPD, TPD_KV, viewerId } from './model';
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

/** One selected conversation of a job, as the client sent or the seed wrote it. */
export type SlackConversationRow = {
  slackChannelId: string;
  name: string;
  kind: ConversationKind;
  archived: boolean;
  channelId: string | null;
  messages: number;
  reactions: number;
};

export type SlackJob = {
  id: string;
  teamId: string | null;
  status: JobStatus;
  createdAt: string;
  updatedAt: string;
  fileName: string;
  includeMessageHistory: boolean;
  sourceId: string | null;
  conversations: SlackConversationRow[];
  revision: number;
};

/** The service's bounds; the client reads them before it scans an export. */
const SLACK_LIMITS: ImportLimits = {
  conversations: 500,
  databaseBatchBytes: 4_000_000,
  databaseBatchMessages: 1_000,
  jsonBytes: 64_000_000,
  partBytes: 32_000_000,
  partRecords: 10_000,
  recordBytes: 1_000_000,
  registrationBatch: 100,
  selectedBytes: 4_000_000_000,
  zipEntries: 200_000,
};

function slackJobs(store: DemoStore) {
  return store.table<SlackJob>(TPD.slackImports);
}

function progress(job: SlackJob): ImportProgress {
  const finished =
    job.status === 'completed' || job.status === 'completed_with_errors';
  const stopped = job.status === 'cancelled' || job.status === 'failed';
  return {
    jobId: job.id,
    status: job.status,
    revision: job.revision,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    includeMessageHistory: job.includeMessageHistory,
    registrationClosedAt: job.status === 'uploading' ? null : job.updatedAt,
    usersVerified: true,
    limits: SLACK_LIMITS,
    source: job.sourceId
      ? { kind: 'known', sourceId: job.sourceId }
      : { kind: 'confirmed_unknown' },
    conversations: job.conversations.map((conversation) => ({
      slackChannelId: conversation.slackChannelId,
      name: conversation.name,
      kind: conversation.kind,
      archived: conversation.archived,
      channelId: conversation.channelId,
      status: finished
        ? 'completed'
        : stopped
          ? 'skipped'
          : job.status === 'uploading'
            ? 'awaiting_uploads'
            : 'importing',
      counters: {
        duplicates: 0,
        imported: finished ? conversation.messages : 0,
        processed: finished ? conversation.messages : 0,
        reactions: finished ? conversation.reactions : 0,
        skipped: 0,
      },
      partCount: job.status === 'uploading' ? null : 1,
      verifiedParts: job.status === 'uploading' ? 0 : 1,
      search: { status: finished ? 'completed' : 'pending' },
      error: null,
      warnings: [],
    })),
  };
}

function bump(store: DemoStore, id: string, status: JobStatus) {
  const job = slackJobs(store).get(id);
  if (!job) return undefined;
  return slackJobs(store).update(id, {
    status,
    revision: job.revision + 1,
    updatedAt: new Date().toISOString(),
  });
}

const SLACK_NOT_FOUND = { code: 'not_found', message: 'import not found' };

defineSharedRoutes('dss', (r) => {
  r.get('/slack/imports', (ctx): ImportPage => {
    const jobs = slackJobs(ctx.store)
      .list()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const bound = jobs.find((job) => job.sourceId)?.sourceId;
    return {
      jobs: jobs.map(progress),
      limits: SLACK_LIMITS,
      nextCursor: null,
      sourceBinding: bound
        ? { kind: 'known', sourceId: bound }
        : { kind: 'unbound' },
    };
  });
  r.post('/slack/imports', async (ctx) => {
    const body = (await ctx.json<Partial<CreateImport>>()) ?? {};
    const now = new Date().toISOString();
    const source = body.source;
    const job: SlackJob = {
      id: ids.fresh(),
      teamId: teamOf(ctx.store, viewerId(ctx))?.id ?? null,
      status: 'uploading',
      createdAt: now,
      updatedAt: now,
      fileName: 'slack-export.zip',
      includeMessageHistory: body.includeMessageHistory ?? true,
      sourceId: source?.kind === 'known' ? source.sourceId : null,
      conversations: asArray(body.conversations).map((conversation) => ({
        slackChannelId: conversation.slackChannelId,
        name: conversation.name,
        kind: conversation.kind,
        archived: conversation.archived,
        channelId: null,
        messages: conversation.messageCount ?? 0,
        reactions: 0,
      })),
      revision: 0,
    };
    slackJobs(ctx.store).insert(job);
    return progress(job);
  });
  r.get('/slack/imports/:job', (ctx) => {
    const job = slackJobs(ctx.store).get(ctx.params.job ?? '');
    return job ? progress(job) : status(404, SLACK_NOT_FOUND);
  });
  r.post('/slack/imports/:job/uploads', async (ctx) => {
    const body = (await ctx.json<Partial<RegisterUploads>>()) ?? {};
    return asArray(body.descriptors).map(
      (descriptor, index): UploadGrant => ({
        url: `https://demo.invalid/static-file/slack-import/${ctx.params.job}/${index}`,
        requiredHeaders: {},
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        descriptor,
      })
    );
  });
  r.post('/slack/imports/:job/uploads/complete', (ctx) => {
    const job = slackJobs(ctx.store).get(ctx.params.job ?? '');
    return job ? progress(job) : status(404, SLACK_NOT_FOUND);
  });
  r.post('/slack/imports/:job/finalize', (ctx) => {
    const store = ctx.store;
    const id = ctx.params.job ?? '';
    const job = bump(store, id, 'processing');
    scheduleDemoEvent(3000, () => {
      const done = bump(store, id, 'completed');
      if (done) {
        emitGateway({
          type: 'slack_import_updated',
          data: {
            teamId: done.teamId,
            jobId: id,
            revision: done.revision,
            status: 'completed',
          },
        });
      }
    });
    return job ? progress(job) : status(404, SLACK_NOT_FOUND);
  });
  r.post('/slack/imports/:job/cancel', (ctx) => {
    const job = bump(ctx.store, ctx.params.job ?? '', 'cancelled');
    return job ? progress(job) : status(404, SLACK_NOT_FOUND);
  });
}, OWNER);

// Presigned upload targets of Slack export parts answer in the page.
defineSharedRoutes('static-file', (r) => {
  r.put('/slack-import/:job/:part', () => new Response(null, { status: 200 }));
}, OWNER);
