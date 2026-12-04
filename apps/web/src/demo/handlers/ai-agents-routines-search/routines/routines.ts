/**
 * Routines (`/scheduled-action/scheduled-actions*`): the list, detail, edit,
 * enable, delete, Run now (an agent session run, source ROUTINE, recorded in
 * the routine's history when it ends), the catalog of templates, routine
 * ideas and AI drafts.
 */
import type {
  ActionConfiguration,
  ScheduledAction,
} from '@service-scheduled-action/generated/schemas';
import { status } from '../../../runtime/reply';
import type { DemoCtx } from '../../../runtime/router';
import { delay } from '../../../runtime/timing';
import { emitGateway } from '../../../runtime/ws/gateway';
import type { DemoStore } from '../../../store/store';
import { createSession } from '../agents/harness';
import { startPrompt } from '../agents/runner';
import { readStored, schemaSample, writeStored } from '../shared/kv-sample';
import { domainRoutes, sharedRoutes } from '../shared/routes';
import { TABLES, viewerIdOf } from '../shared/tables';
import { catalogEntries } from './catalog';
import { draftRoutine } from './drafts';
import { markRoutineIdeaAdopted } from './suggestions';

export type RoutineRow = ScheduledAction & { id: string; deletedAt?: string | null };

export type RoutineRunRow = {
  id: string;
  action_id: string;
  start_time: string;
  end_time: string;
  created_at: string;
  is_success: boolean;
  result: Record<string, unknown>;
  resource_id?: string | null;
  running?: boolean;
};

export type RoutineIdeaRow = {
  id: string;
  kind: 'routine' | 'catalog';
  routine?: ActionConfiguration;
  key?: string;
  knobs?: Record<string, unknown>;
  from: 'for_you' | 'macro';
  onByDefault: boolean;
  reason: string | null;
  surfaces: string[];
  dismissed?: boolean;
  adoptedAs?: string | null;
};

export function routinesTable(store: DemoStore) {
  return store.table<RoutineRow>(TABLES.routines);
}

export function runsTable(store: DemoStore) {
  return store.table<RoutineRunRow>(TABLES.routineRuns);
}

export function ideasTable(store: DemoStore) {
  return store.table<RoutineIdeaRow>(TABLES.routineIdeas);
}

// --- schedules -------------------------------------------------------------------

const DAY_NAMES: Record<string, number> = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 };

function parseField(field: string, min: number, max: number, names?: Record<string, number>, cronDow = false): Set<number> | undefined {
  if (field === '*' || field === '?') return undefined;
  const values = new Set<number>();
  for (const part of field.split(',')) {
    const [range, stepText] = part.split('/');
    const step = Number(stepText ?? 1) || 1;
    const value = (text: string) => {
      const upper = text.toUpperCase();
      if (names && upper in names) return names[upper]!;
      const number = Number(text);
      // The cron crate numbers weekdays 1-7 from Sunday.
      return cronDow ? (number - 1 + 7) % 7 : number;
    };
    let from = min;
    let to = max;
    if (range && range !== '*') {
      const [a, b] = range.split('-');
      from = value(a ?? '');
      to = b === undefined ? from : value(b);
    }
    for (let n = from; n <= to; n += step) values.add(n);
  }
  return values;
}

/** The next run of a six-field cron schedule (sec min hour dom month dow), Vienna time approximated by local time. */
export function nextRun(schedule: string, after: Date): string | null {
  const fields = schedule.trim().split(/\s+/);
  if (fields.length < 6) return null;
  const minutes = parseField(fields[1]!, 0, 59);
  const hours = parseField(fields[2]!, 0, 23);
  const days = parseField(fields[3]!, 1, 31);
  const weekdays = parseField(fields[5]!, 0, 6, DAY_NAMES, true);
  const probe = new Date(after.getTime());
  probe.setSeconds(0, 0);
  for (let i = 0; i < 60 * 24 * 32; i++) {
    probe.setMinutes(probe.getMinutes() + 1);
    if (minutes && !minutes.has(probe.getMinutes())) continue;
    if (hours && !hours.has(probe.getHours())) continue;
    if (days && !days.has(probe.getDate())) continue;
    if (weekdays && !weekdays.has(probe.getDay())) continue;
    return probe.toISOString();
  }
  return null;
}

function withNextRun(row: RoutineRow, now: Date): RoutineRow {
  const trigger = row.trigger as { type?: string; schedule?: string };
  return {
    ...row,
    next_run_at:
      row.enabled && trigger.type === 'cron' && trigger.schedule ? nextRun(trigger.schedule, now) : null,
  };
}

function lastRunOf(store: DemoStore, id: string): RoutineRunRow | null {
  const runs = runsTable(store)
    .list((run) => run.action_id === id && !run.running)
    .sort((a, b) => Date.parse(b.start_time) - Date.parse(a.start_time));
  return runs[0] ?? null;
}

function toResponse(store: DemoStore, row: RoutineRow, now: Date) {
  const { deletedAt: _deleted, ...routine } = withNextRun(row, now);
  const last = lastRunOf(store, row.id);
  const running = runsTable(store).list((run) => run.action_id === row.id && inProgress(run, now))[0];
  return {
    ...routine,
    // A run in progress claims the routine, which is how the app knows it runs.
    ...(running ? { claimed: running.start_time } : {}),
    last_run: last ? publicRun(last) : null,
  };
}

/** A scripted answer takes seconds; a run still open after this was cut off by a reload. */
const RUN_LIMIT_MS = 2 * 60 * 1000;

function inProgress(run: RoutineRunRow, now: Date): boolean {
  return run.running === true && now.getTime() - Date.parse(run.start_time) < RUN_LIMIT_MS;
}

/** The run's session as the app's run records name it. */
function runResource(sessionId: string) {
  return { type: 'agent' as const, id: sessionId };
}

/**
 * A run as the app reads it: a versioned result that names the run's session
 * (its row opens the conversation), its error, or the one step it ran. A run
 * in progress has no id yet, like the pending row the app adds when it starts.
 */
function publicRun(run: RoutineRunRow) {
  const { running: _running, id, ...record } = run;
  const running = inProgress(run, new Date());
  const error = typeof run.result.error === 'string' ? run.result.error : undefined;
  const result = error
    ? { version: 1, error }
    : run.resource_id
      ? { version: 1, resource: runResource(run.resource_id) }
      : { version: 1, steps: [{ path: '0', kind: 'agent' }] };
  return { ...record, ...(running ? {} : { id }), result, created: [] };
}

/** Tells the open pages that a routine's run started or ended, as the server's gateway does. */
function announceRun(type: 'started' | 'stopped', routineId: string, sessionId: string): void {
  emitGateway({ type: 'scheduled_action_update', data: { type, action_id: routineId, resource: runResource(sessionId) } });
}

function visibleRoutines(ctx: DemoCtx): RoutineRow[] {
  const viewer = viewerIdOf(ctx);
  return routinesTable(ctx.store)
    .list((row) => !row.deletedAt && row.owner === viewer)
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
}

function routineOf(ctx: DemoCtx): RoutineRow | undefined {
  const row = routinesTable(ctx.store).get(ctx.params.id ?? '');
  return row && !row.deletedAt ? row : undefined;
}

function notFound() {
  return status(404, { error: 'not found' });
}

function promptOf(routine: RoutineRow): string {
  const task = routine.task as { prompt?: string; user_prompt?: string; steps?: { instructions?: string }[] };
  return task.user_prompt || task.prompt || task.steps?.find((step) => step.instructions)?.instructions || routine.name;
}

/** Starts a routine run: a hidden agent session, recorded in the history when it ends. */
export function runRoutine(ctx: Pick<DemoCtx, 'store' | 'locale' | 'ids'>, routine: RoutineRow, owner: string) {
  const sessionId = ctx.ids.fresh();
  const runId = ctx.ids.fresh();
  const started = new Date().toISOString();
  createSession(ctx, {
    id: sessionId,
    ownerId: owner,
    source: 'ROUTINE',
    visibility: routine.run_visibility === 'listed' ? 'LISTED' : 'UNLISTED',
    name: routine.name,
    routineId: routine.id,
    origin: { origin: 'routine', routine: routine.id, firing: { kind: 'manual', by: owner } },
  });
  runsTable(ctx.store).insert({
    id: runId,
    action_id: routine.id,
    start_time: started,
    end_time: started,
    created_at: started,
    is_success: true,
    result: {},
    resource_id: sessionId,
    running: true,
  });
  // The app shows a run from these frames, not from the reply to "Run now".
  announceRun('started', routine.id, sessionId);
  startPrompt(ctx.store, sessionId, ctx.ids.fresh(), {
    prompt: promptOf(routine),
    onDone: ({ stopReason }) => {
      const ended = new Date().toISOString();
      runsTable(ctx.store).update(runId, {
        end_time: ended,
        is_success: stopReason === 'end_turn',
        running: false,
        result: { session_id: sessionId },
      });
      announceRun('stopped', routine.id, sessionId);
    },
  });
  return { sessionId, runId };
}

function configFromBody(body: Partial<ActionConfiguration>, current?: RoutineRow): Partial<RoutineRow> {
  return {
    ...(body.name !== undefined ? { name: body.name } : {}),
    ...(body.description !== undefined ? { description: body.description } : {}),
    ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
    ...(body.kind !== undefined ? { kind: body.kind } : {}),
    ...(body.task !== undefined ? { task: body.task } : {}),
    ...(body.trigger !== undefined ? { trigger: body.trigger } : {}),
    ...(body.run_visibility !== undefined ? { run_visibility: body.run_visibility } : {}),
    ...(body.appearance !== undefined ? { appearance: body.appearance } : {}),
    configuration_revision: (current?.configuration_revision ?? 0) + 1,
    updated_at: new Date().toISOString(),
  };
}

export function createRoutine(ctx: DemoCtx, body: Partial<ActionConfiguration>, suggestionId?: string | null): RoutineRow {
  const now = new Date().toISOString();
  const id = ctx.ids.fresh();
  const row = {
    id,
    owner: viewerIdOf(ctx),
    name: body.name ?? (ctx.locale === 'de' ? 'Neue Routine' : 'New routine'),
    description: body.description ?? '',
    enabled: body.enabled ?? true,
    kind: body.kind ?? 'Agent',
    task: body.task ?? { prompt: '', user_prompt: '' },
    trigger: body.trigger ?? { type: 'cron', schedule: '0 0 9 * * MON', timezone: 'Europe/Vienna' },
    run_visibility: body.run_visibility ?? 'unlisted',
    configuration_revision: 1,
    created_at: now,
    updated_at: now,
    ...(body.appearance ? { appearance: body.appearance } : {}),
    ...(suggestionId ? { suggestion_id: suggestionId } : {}),
  } as RoutineRow;
  routinesTable(ctx.store).insert(row);
  return row;
}

domainRoutes('scheduled-action', (r) => {
  r.get('/scheduled-actions', (ctx) => {
    const parent = ctx.query.get('parent');
    const now = new Date();
    return visibleRoutines(ctx)
      .filter((row) => (parent ? (row as { sub_routine?: { parent?: string } }).sub_routine?.parent === parent : true))
      .map((row) => toResponse(ctx.store, row, now));
  });

  r.get('/scheduled-actions/agents/:agentId', (ctx) => {
    const now = new Date();
    return visibleRoutines(ctx)
      .filter((row) => (row.task as { agent?: { bot_id?: string } }).agent?.bot_id === ctx.params.agentId)
      .map((row) => toResponse(ctx.store, row, now));
  });

  r.get('/scheduled-actions/catalog', (ctx) => catalogEntries(ctx.locale));

  r.post('/scheduled-actions/drafts', async (ctx) => {
    const body = (await ctx.json<{ description?: string; request?: string; prompt?: string }>()) ?? {};
    await delay(1600);
    return draftRoutine(body.description ?? body.request ?? body.prompt ?? '', ctx.locale);
  });

  r.get('/scheduled-actions/draft-jobs', (ctx) => ctx.store.table(TABLES.draftJobs).list());
  r.post('/scheduled-actions/draft-jobs', async (ctx) => {
    const body = (await ctx.json<{ description?: string; request?: Record<string, unknown> }>()) ?? {};
    const description = String(body.description ?? (body.request as { description?: string } | undefined)?.description ?? '');
    const job = {
      id: ctx.ids.fresh(),
      createdAt: new Date().toISOString(),
      request: body.request ?? { description },
      progress: { stage: 'drafting' },
      state: 'ready',
      draft: draftRoutine(description, ctx.locale),
    };
    ctx.store.table(TABLES.draftJobs).insert(job);
    return job;
  });
  r.get('/scheduled-actions/draft-jobs/:id', (ctx) => ctx.store.table(TABLES.draftJobs).get(ctx.params.id ?? '') ?? notFound());
  r.delete('/scheduled-actions/draft-jobs/:id', (ctx) => {
    ctx.store.table(TABLES.draftJobs).remove(ctx.params.id ?? '');
    return {};
  });

  r.get('/scheduled-actions/location/fences', () => []);

  r.get('/scheduled-actions/:id', (ctx) => {
    const row = routineOf(ctx);
    return row ? toResponse(ctx.store, row, new Date()) : notFound();
  });

  r.post('/scheduled-actions', async (ctx) => {
    const body = (await ctx.json<Partial<ActionConfiguration>>()) ?? {};
    const suggestionId = ctx.query.get('suggestion_id');
    const row = createRoutine(ctx, body, suggestionId);
    if (suggestionId) {
      ideasTable(ctx.store).update(suggestionId, { adoptedAs: row.id });
      markRoutineIdeaAdopted(ctx.store, suggestionId, row.id);
    }
    return toResponse(ctx.store, row, new Date());
  });

  r.put('/scheduled-actions/:id', async (ctx) => {
    const row = routineOf(ctx);
    if (!row) return notFound();
    const body = (await ctx.json<Partial<ActionConfiguration>>()) ?? {};
    const next = routinesTable(ctx.store).update(row.id, configFromBody(body, row));
    return next ? toResponse(ctx.store, next, new Date()) : notFound();
  });

  r.put('/scheduled-actions/:id/enabled', async (ctx) => {
    const row = routineOf(ctx);
    if (!row) return notFound();
    const body = (await ctx.json<{ enabled?: boolean }>()) ?? {};
    const next = routinesTable(ctx.store).update(row.id, {
      enabled: body.enabled ?? !row.enabled,
      updated_at: new Date().toISOString(),
    });
    return next ? toResponse(ctx.store, next, new Date()) : notFound();
  });

  r.put('/scheduled-actions/:id/appearance', async (ctx) => {
    const row = routineOf(ctx);
    if (!row) return notFound();
    const body = (await ctx.json<Record<string, unknown>>()) ?? {};
    const appearance = (body.appearance ?? body) as RoutineRow['appearance'];
    const next = routinesTable(ctx.store).update(row.id, { appearance });
    return next ? toResponse(ctx.store, next, new Date()) : notFound();
  });

  r.delete('/scheduled-actions/:id', (ctx) => {
    const row = routineOf(ctx);
    if (row) routinesTable(ctx.store).update(row.id, { deletedAt: new Date().toISOString() });
    return {};
  });

  r.post('/scheduled-actions/:id/execute', (ctx) => {
    const row = routineOf(ctx);
    if (!row) return notFound();
    const { sessionId } = runRoutine(ctx, row, viewerIdOf(ctx));
    return { action_id: row.id, resource: { type: 'agent', id: sessionId } };
  });

  r.post('/scheduled-actions/:id/stop', () => undefined);

  r.get('/scheduled-actions/:id/history', (ctx) =>
    runsTable(ctx.store)
      .list((run) => run.action_id === ctx.params.id)
      .sort((a, b) => Date.parse(b.start_time) - Date.parse(a.start_time))
      .map(publicRun)
  );

  r.get('/scheduled-actions/:id/code-upgrades', () => []);
  r.get('/scheduled-actions/:id/unusable-items', () => []);
  r.post('/scheduled-actions/:id/detach', (ctx) => {
    const row = routineOf(ctx);
    return row ? toResponse(ctx.store, row, new Date()) : notFound();
  });
  r.get('/scheduled-actions/:id/template', (ctx) => readStored(ctx, `ai:routine-template:${ctx.params.id}`, null).then((value) => value ?? notFound()));
  r.put('/scheduled-actions/:id/template', (ctx) => writeStored(ctx, `ai:routine-template:${ctx.params.id}`, {}));
  r.delete('/scheduled-actions/:id/template', (ctx) => {
    ctx.store.kv.delete(`ai:routine-template:${ctx.params.id}`);
    return {};
  });
  r.post('/scheduled-actions/:id/template/activate', (ctx) => schemaSample(ctx));
  r.get('/scheduled-actions/:id/webhook', () => notFound());
  r.delete('/scheduled-actions/:id/webhook', () => ({}));
});

// Routine ideas are shown by Routines and by onboarding's last step.
sharedRoutes('scheduled-action', (r) => {
  r.get('/scheduled-actions/suggestions', (ctx) => ({
    status: 'ready',
    suggestions: ideasTable(ctx.store)
      .list((idea) => !idea.dismissed && !idea.adoptedAs)
      .map(({ dismissed: _d, adoptedAs: _a, ...idea }) => idea),
  }));
  r.post('/scheduled-actions/suggestions/:id/dismiss', (ctx) => {
    ideasTable(ctx.store).update(ctx.params.id ?? '', { dismissed: true });
    return {};
  });
  r.get('/scheduled-actions/suggestions/review', (ctx) => schemaSample(ctx));
});
