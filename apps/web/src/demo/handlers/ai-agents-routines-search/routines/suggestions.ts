/**
 * The For you feed and Home's Today strip (`/scheduled-action/suggestions*`):
 * prompts to run (in the background or the composer), notes about items
 * (reply, review, follow up), routine ideas; topics; runs that become agent
 * sessions; dismiss/restore; regeneration.
 *
 * Seeded suggestions name the items they are about by name (`ref`), and the
 * feed resolves them against what the other domains seeded when it is read:
 * a chip always opens an item that exists, and a reply without its thread is
 * left out.
 */
import { scheduleDemoEvent } from '../../../runtime/timing';
import { status } from '../../../runtime/reply';
import type { DemoCtx } from '../../../runtime/router';
import { type DaySuggestion, kiraDay } from '../../../seed/kira-day';
import { dayState } from '../../../seed/kira-day/state';
import { DEMO_PACK } from '../../../seed/world';
import { ids } from '../../../store/ids';
import type { DemoStore } from '../../../store/store';
import { emailTables } from '../../email/model';
import { createSession } from '../agents/harness';
import { startPrompt, stopTurn } from '../agents/runner';
import { type CorpusKind, corpus, fold } from '../shared/corpus';
import { domainRoutes, sharedRoutes } from '../shared/routes';
import { KV, TABLES, viewerIdOf } from '../shared/tables';

export type TargetRef = {
  entityType: string;
  entityId?: string;
  partId?: string;
  /** Resolved by name when the feed is read: any of the fragment sets. */
  ref?: { kinds: CorpusKind[]; names: string[][] };
};

export type SuggestionRow = {
  id: string;
  kind: 'prompt' | 'entity' | 'routine';
  runMode?: 'background' | 'composer';
  prompt?: string;
  sends?: string;
  action?: 'reply' | 'review' | 'follow_up';
  from?: string;
  waitingSince?: string;
  draftPreview?: string;
  routineSuggestionId?: string;
  routine?: { sentence: { text: string; picked: boolean }[]; when: string };
  title: string;
  summary: string;
  importance: number;
  categories: string[];
  state: string;
  status: 'open' | 'running' | 'failed' | 'done' | 'closed';
  isNew: boolean;
  createdAt: string;
  updatedAt: string;
  stateChangedAt: string;
  about: TargetRef[];
  result?: TargetRef | null;
  run?: { sessionId: string; startedAt: string; state: string; stateChangedAt: string; report?: string } | null;
  topic?: { key: string; name: string } | null;
  dedupKey: string;
  /** Held back until a regeneration adds it. */
  reserve?: boolean;
  dismissed?: boolean;
};

export type TopicDef = { key: string; name: string; reason?: { text: string; source?: TargetRef } };

export type GenerationRow = {
  state: 'idle' | 'running';
  startedAt?: string | null;
  lastFinishedAt?: string | null;
  lastOutcome?: string | null;
  trigger?: string | null;
};

export function suggestionsTable(store: DemoStore) {
  return store.table<SuggestionRow>(TABLES.suggestions);
}

export function resolveTarget(store: DemoStore, viewerId: string, target: TargetRef): { entityType: string; entityId: string; partId?: string } | undefined {
  if (target.entityId) {
    return { entityType: target.entityType, entityId: target.entityId, ...(target.partId ? { partId: target.partId } : {}) };
  }
  if (!target.ref) return undefined;
  const entries = corpus(store, viewerId);
  for (const names of target.ref.names) {
    const wanted = names.map(fold);
    const found = entries.find(
      (entry) => target.ref!.kinds.includes(entry.kind) && wanted.every((name) => fold(entry.name).includes(name))
    );
    if (found) return { entityType: target.entityType, entityId: found.id };
  }
  return undefined;
}

function daySuggestion(row: SuggestionRow): DaySuggestion | undefined {
  return kiraDay(DEMO_PACK)?.suggestions.find(({ key }) => ids.uuid(`ai:suggestion:${key}`) === row.id);
}

/** Whether the mail an example day's row asks for is on its way: nobody waits any more. */
export function answered(store: DemoStore, row: SuggestionRow): boolean {
  const day = daySuggestion(row);
  return Boolean(day && dayState(store).sent(day.mail));
}

/**
 * The reply draft a row's session wrote, while it is still a draft: its text
 * and id come from the mail, so the thread shows who drafted it and an edited
 * draft reads the same here.
 */
function draftOf(store: DemoStore, row: SuggestionRow): { preview: string; partId?: string } | undefined {
  const day = daySuggestion(row);
  const message = day && emailTables(store).messages.get(ids.uuid(`email-message:${day.mail}:${day.draft}`));
  if (message?.isDraft) return { preview: message.snippet ?? '', partId: message.id };
  return row.draftPreview ? { preview: row.draftPreview } : undefined;
}

function toWire(store: DemoStore, viewerId: string, row: SuggestionRow) {
  const about = row.about.flatMap((target) => resolveTarget(store, viewerId, target) ?? []);
  const result = row.result ? resolveTarget(store, viewerId, row.result) : undefined;
  if (row.kind === 'entity' && about.length === 0) return undefined;
  const common = {
    id: row.id,
    dedupKey: row.dedupKey,
    title: row.title,
    summary: row.summary,
    importance: row.importance,
    categories: row.categories,
    state: row.state,
    status: row.status,
    isNew: row.isNew,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    stateChangedAt: row.stateChangedAt,
    about,
    produced: [],
    ...(result ? { result } : {}),
    ...(row.run ? { run: row.run } : {}),
    ...(row.topic ? { topic: row.topic } : {}),
  };
  if (row.kind === 'prompt') {
    return {
      ...common,
      kind: 'prompt',
      runMode: row.runMode ?? 'composer',
      prompt: row.prompt ?? '',
      ...(row.sends ? { sends: row.sends } : {}),
    };
  }
  if (row.kind === 'entity') {
    const thread = about[0]!;
    const draft = thread.entityType === 'email_thread' ? draftOf(store, row) : undefined;
    return {
      ...common,
      kind: 'entity',
      action: row.action ?? 'review',
      ...(row.from ? { from: row.from } : {}),
      ...(row.waitingSince ? { waitingSince: row.waitingSince } : {}),
      ...(draft ? { draft: { entityType: thread.entityType, entityId: thread.entityId, ...draft } } : {}),
    };
  }
  return {
    ...common,
    kind: 'routine',
    routineSuggestionId: row.routineSuggestionId ?? '',
    ...(row.routine ? { routine: row.routine } : {}),
  };
}

const ACTIVE = new Set(['open', 'running', 'failed']);

function feed(ctx: DemoCtx) {
  const viewer = viewerIdOf(ctx);
  const limit = Number(ctx.query.get('limit') ?? 0) || undefined;
  const rows = suggestionsTable(ctx.store).list((row) => !row.reserve && !row.dismissed && !answered(ctx.store, row));
  const rank = (row: SuggestionRow) => (row.status === 'running' ? 2 : row.status === 'failed' ? 1 : 0);
  const active = rows
    .filter((row) => ACTIVE.has(row.status))
    .sort((a, b) => rank(b) - rank(a) || b.importance - a.importance)
    .flatMap((row) => toWire(ctx.store, viewer, row) ?? []);
  const dayAgo = Date.now() - 36 * 3_600_000;
  const done = rows
    .filter((row) => row.status === 'done' && Date.parse(row.stateChangedAt) > dayAgo)
    .sort((a, b) => Date.parse(b.stateChangedAt) - Date.parse(a.stateChangedAt))
    .flatMap((row) => toWire(ctx.store, viewer, row) ?? []);
  const counts = {
    open: active.filter((item) => item.status === 'open').length,
    running: active.filter((item) => item.status === 'running').length,
    failed: active.filter((item) => item.status === 'failed').length,
    done: done.length,
  };
  if (limit) return { suggestions: active.slice(0, limit), counts };
  const defs = ctx.store.kv.get<TopicDef[]>('ai:suggestion-topics') ?? [];
  const topics = defs.flatMap((def) => {
    const open = active.filter((item) => item.topic?.key === def.key).length;
    if (open === 0) return [];
    const source = def.reason?.source ? resolveTarget(ctx.store, viewer, def.reason.source) : undefined;
    return [
      {
        key: def.key,
        name: def.name,
        open,
        ...(def.reason ? { reason: { text: def.reason.text, ...(source ? { source } : {}) } } : {}),
      },
    ];
  });
  return { suggestions: active, done, counts, topics };
}

function generation(store: DemoStore): GenerationRow {
  return (
    store.kv.get<GenerationRow>(KV.generation) ?? {
      state: 'idle',
      lastFinishedAt: new Date(Date.now() - 5 * 3_600_000).toISOString(),
      lastOutcome: 'ready',
      trigger: 'nightly',
    }
  );
}

function setState(store: DemoStore, id: string, patch: Partial<SuggestionRow>): SuggestionRow | undefined {
  const now = new Date().toISOString();
  return suggestionsTable(store).update(id, { ...patch, updatedAt: now, stateChangedAt: now });
}

function firstSentence(text: string): string {
  const plain = text.replace(/<[^>]+>[^<]*<\/[^>]+>/g, '').replace(/[#*_>|]/g, '').replace(/\s+/g, ' ').trim();
  const sentence = plain.split(/(?<=[.!?])\s/)[0] ?? plain;
  return sentence.slice(0, 180);
}

function runSuggestion(ctx: DemoCtx, row: SuggestionRow): void {
  const viewer = viewerIdOf(ctx);
  const sessionId = ctx.ids.fresh();
  createSession(ctx, {
    id: sessionId,
    ownerId: viewer,
    source: 'AGENT',
    visibility: 'UNLISTED',
    name: row.title,
    suggestionId: row.id,
    origin: { origin: 'dispatched', by: viewer },
  });
  const started = new Date().toISOString();
  setState(ctx.store, row.id, {
    status: 'running',
    state: 'accepted',
    isNew: false,
    run: { sessionId, startedAt: started, state: 'running', stateChangedAt: started },
  });
  startPrompt(ctx.store, sessionId, ctx.ids.fresh(), {
    prompt: row.prompt ?? row.title,
    onDone: ({ stopReason, text }) => {
      const now = new Date().toISOString();
      const current = suggestionsTable(ctx.store).get(row.id);
      if (!current) return;
      if (stopReason !== 'end_turn') {
        setState(ctx.store, row.id, {
          status: 'open',
          state: 'proposed',
          run: null,
        });
        return;
      }
      setState(ctx.store, row.id, {
        status: 'done',
        state: 'done',
        result: { entityType: 'agent_session', entityId: sessionId },
        run: {
          sessionId,
          startedAt: current.run?.startedAt ?? now,
          state: 'finished',
          stateChangedAt: now,
          report: firstSentence(text) || (ctx.locale === 'de' ? 'Erledigt.' : 'Done.'),
        },
      });
    },
  });
}

domainRoutes('scheduled-action', (r) => {
  r.get('/suggestions', (ctx) => feed(ctx));
  r.post('/suggestions/seen', () => undefined);
  r.post('/suggestions/viewed', (ctx) => {
    for (const row of suggestionsTable(ctx.store).list((item) => item.isNew)) {
      suggestionsTable(ctx.store).update(row.id, { isNew: false });
    }
    return {};
  });
  r.get('/suggestions/generation', (ctx) => generation(ctx.store));
  r.get('/suggestions/review', () => ({ suggestions: [] }));

  r.post('/suggestions/regenerate', (ctx) => {
    const current = generation(ctx.store);
    if (current.state === 'running') return status(409, { error: 'already running' });
    const started = new Date().toISOString();
    ctx.store.kv.set(KV.generation, { ...current, state: 'running', startedAt: started, trigger: 'requested' });
    const store = ctx.store;
    scheduleDemoEvent(6500, () => {
      const now = new Date().toISOString();
      const reserve = suggestionsTable(store).list((row) => row.reserve === true).slice(0, 2);
      for (const row of reserve) {
        suggestionsTable(store).update(row.id, { reserve: false, isNew: true, createdAt: now, updatedAt: now, stateChangedAt: now });
      }
      store.kv.set(KV.generation, { state: 'idle', startedAt: null, lastFinishedAt: now, lastOutcome: 'ready', trigger: 'requested' });
    });
    return {};
  });

  r.post('/suggestions/:id/accept', async (ctx) => {
    const row = suggestionsTable(ctx.store).get(ctx.params.id ?? '');
    if (!row) return status(404, { error: 'not found' });
    const body = (await ctx.json<{ updatedAt?: string }>()) ?? {};
    if (body.updatedAt && Date.parse(body.updatedAt) !== Date.parse(row.updatedAt)) {
      return status(409, { suggestion: toWire(ctx.store, viewerIdOf(ctx), row) });
    }
    if (row.kind === 'prompt' && row.runMode === 'background') {
      runSuggestion(ctx, row);
    } else {
      setState(ctx.store, row.id, { state: 'accepted', isNew: false });
    }
    return {};
  });

  r.post('/suggestions/:id/dismiss', (ctx) => {
    setState(ctx.store, ctx.params.id ?? '', { dismissed: true, state: 'dismissed' });
    return {};
  });
  r.post('/suggestions/:id/restore', (ctx) => {
    setState(ctx.store, ctx.params.id ?? '', { dismissed: false, state: 'proposed', status: 'open' });
    return {};
  });
  r.post('/suggestions/:id/stop', (ctx) => {
    const row = suggestionsTable(ctx.store).get(ctx.params.id ?? '');
    if (row?.run?.sessionId) stopTurn(ctx.store, row.run.sessionId);
    return {};
  });
});

// Onboarding's routines step asks for a first generation too.
sharedRoutes('scheduled-action', (r) => {
  r.post('/suggestions/generate', () => ({ started: true }));
});

/** A routine idea turned on: its feed card is done and opens the routine. */
export function markRoutineIdeaAdopted(store: DemoStore, ideaId: string, routineId: string): void {
  for (const row of suggestionsTable(store).list((item) => item.routineSuggestionId === ideaId)) {
    setState(store, row.id, {
      status: 'done',
      state: 'done',
      result: { entityType: 'scheduled_action', entityId: routineId },
    });
  }
}
