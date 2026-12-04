/**
 * The agent harness (`/agent-harness/*`): sessions and their control
 * endpoint, the model catalog, queue, sharing and the session side panels.
 */
import type {
  ControlRequest,
  CreateAgentSessionRequest,
} from '@service-agent-harness/generated/schemas';
import { status } from '../../../runtime/reply';
import type { DemoCtx } from '../../../runtime/router';
import { delay } from '../../../runtime/timing';
import { readStored, schemaSample, writeStored } from '../shared/kv-sample';
import { domainRoutes, sharedRoutes } from '../shared/routes';
import { KV, type SessionRow, viewerIdOf } from '../shared/tables';

/** The harness's `code` for a create under an id that already has a session. */
const SESSION_ID_TAKEN_CODE = 'session_id_taken';

import { handshakeFrames, setConfigFrames } from './acp';
import { agentsTable, botProfile } from './bots';
import {
  catalogModels,
  configOptions,
  DEFAULT_DEMO_MODEL,
  isKnownModel,
} from './models';
import { enqueuePrompt, isRunning, startPrompt, stopTurn } from './runner';
import {
  announceQueue,
  announceRenamed,
  announceUpdated,
  appendFrames,
  getSession,
  MACRO_BOT_ID,
  patchSession,
  sessionsTable,
  toSessionResponse,
} from './sessions';

function notFound() {
  return status(404, { code: 'not_found', message: 'Agent session not found' });
}

function sessionOf(ctx: DemoCtx): SessionRow | undefined {
  return getSession(ctx.store, ctx.params.id ?? '');
}

export function createSession(
  ctx: Pick<DemoCtx, 'store' | 'locale'>,
  input: {
    id: string;
    ownerId: string;
    botId?: string | null;
    model?: string | null;
    instructions?: string | null;
    source?: SessionRow['source'];
    visibility?: SessionRow['visibility'];
    origin?: Record<string, unknown>;
    name?: string;
    routineId?: string | null;
    suggestionId?: string | null;
  }
): SessionRow {
  const now = new Date().toISOString();
  const botId = input.botId ?? MACRO_BOT_ID;
  const agent = agentsTable(ctx.store).get(botId);
  const model =
    input.model && isKnownModel(input.model, ctx.locale)
      ? input.model
      : (agent?.default_model ?? DEFAULT_DEMO_MODEL);
  const row: SessionRow = {
    id: input.id,
    name:
      input.name ??
      (ctx.locale === 'de' ? 'Neue Unterhaltung' : 'New conversation'),
    ownerId: input.ownerId,
    botId,
    harness: 'in-memory',
    model,
    effort: 'medium',
    acpSessionId: `acp-${input.id}`,
    source: input.source ?? 'USER',
    visibility: input.visibility ?? 'LISTED',
    status: 'acp_ready',
    turnState: 'idle',
    createdAt: now,
    updatedAt: now,
    viewedAt: now,
    archivedAt: null,
    archivedBy: null,
    origin: input.origin ?? { origin: 'requested', by: input.ownerId },
    instructions: input.instructions ?? agent?.instructions ?? null,
    named: Boolean(input.name),
    queue: [],
    routineId: input.routineId ?? null,
    suggestionId: input.suggestionId ?? null,
  };
  sessionsTable(ctx.store).upsert(row);
  appendFrames(
    ctx.store,
    row.id,
    handshakeFrames(
      row.id,
      row.acpSessionId,
      configOptions(row.model, row.effort, ctx.locale),
      ctx.locale
    )
  );
  announceUpdated(row.id);
  return row;
}

function setConfig(
  ctx: DemoCtx,
  session: SessionRow,
  actionId: string,
  configId: string,
  value: string
) {
  const patch: Partial<SessionRow> =
    configId === 'model'
      ? { model: value }
      : configId === 'reasoning_effort'
        ? { effort: value }
        : {};
  const next =
    patchSession(ctx.store, session.id, {
      ...patch,
      updatedAt: new Date().toISOString(),
    }) ?? session;
  appendFrames(
    ctx.store,
    session.id,
    setConfigFrames(
      session.acpSessionId,
      actionId,
      configId,
      value,
      configOptions(next.model, next.effort, ctx.locale),
      viewerIdOf(ctx)
    )
  );
}

domainRoutes('agent-harness', (r) => {
  // The Home and Agents composers reserve a hidden session; the demo creates on send.
  r.post('/agent-sessions/warm', () => ({ session: null }));

  r.post('/agent-models/load', async (ctx) => {
    const body = (await ctx.json<{ harness?: string }>()) ?? {};
    if (body.harness && body.harness !== 'in-memory') {
      return {
        status: 'unsupported',
        models: [],
        currentModel: null,
        cachedAt: null,
      };
    }
    return {
      status: 'available',
      currentModel: DEFAULT_DEMO_MODEL,
      models: catalogModels(ctx.locale),
      cachedAt: null,
    };
  });

  r.post('/agent-capabilities/discover', async (ctx) => {
    const body = (await ctx.json<{ model?: string | null }>()) ?? {};
    const model =
      body.model && isKnownModel(body.model, ctx.locale)
        ? body.model
        : DEFAULT_DEMO_MODEL;
    return { configOptions: configOptions(model, 'medium', ctx.locale) };
  });

  r.post('/agent-mode-choice', async (ctx) => {
    const body = (await ctx.json<{ prompt?: string }>()) ?? {};
    const code =
      /\b(repo|repository|pull request|\bpr\b|bug ?fix|commit|github|refactor|unit ?test|typescript|rust|code)\b/i.test(
        body.prompt ?? ''
      );
    return { mode: code ? 'code' : 'chat' };
  });

  r.post('/agent-sessions', async (ctx) => {
    const body = (await ctx.json<CreateAgentSessionRequest>()) ?? {};
    const viewer = viewerIdOf(ctx);
    const id = body.id ?? ctx.ids.fresh();
    if (sessionsTable(ctx.store).get(id)) {
      return status(409, {
        code: SESSION_ID_TAKEN_CODE,
        message: 'this id is already taken',
      });
    }
    await delay(120);
    const session = createSession(ctx, {
      id,
      ownerId: viewer,
      botId: body.botId ?? null,
      model: body.model ?? null,
      instructions: body.instructions ?? null,
    });
    if (body.prompt && body.promptActionId) {
      startPrompt(ctx.store, id, body.promptActionId, {
        prompt: body.prompt,
        attachments: body.promptAttachments,
        userId: viewer,
        clientId: body.promptClientId ?? undefined,
      });
    }
    return { session: toSessionResponse(session, viewer) };
  });

  r.get('/agent-sessions/:id', (ctx) => {
    const session = sessionOf(ctx);
    return session ? toSessionResponse(session, viewerIdOf(ctx)) : notFound();
  });

  r.post('/agent-sessions/:id/control', async (ctx) => {
    const session = sessionOf(ctx);
    if (!session) return notFound();
    const body =
      (await ctx.json<ControlRequest & Record<string, unknown>>()) ??
      ({} as ControlRequest);
    const actionId = (body.actionId as string | undefined) ?? ctx.ids.fresh();
    const viewer = viewerIdOf(ctx);
    switch (body.type) {
      case 'prompt': {
        const prompt = String((body as { prompt?: string }).prompt ?? '');
        const attachments = (
          body as { attachments?: { name: string; uri: string }[] }
        ).attachments;
        if (isRunning(session.id) || session.turnState === 'running') {
          enqueuePrompt(ctx.store, session.id, {
            actionId,
            kind: 'prompt',
            prompt,
            createdAt: new Date().toISOString(),
            actorUserId: viewer,
            clientId: (body.clientId as string | undefined) ?? undefined,
          });
          return { actionId, status: 'queued' };
        }
        startPrompt(ctx.store, session.id, actionId, {
          prompt,
          attachments,
          userId: viewer,
          clientId: (body.clientId as string | undefined) ?? undefined,
        });
        return { actionId, status: 'sent' };
      }
      case 'stop':
        stopTurn(ctx.store, session.id);
        return { actionId, status: 'sent' };
      case 'setModel':
        setConfig(
          ctx,
          session,
          actionId,
          'model',
          String((body as { model?: string }).model ?? session.model)
        );
        return { actionId, status: 'sent' };
      case 'setConfigOption': {
        const option = body as { configId?: string; value?: string };
        setConfig(
          ctx,
          session,
          actionId,
          option.configId ?? 'model',
          String(option.value ?? '')
        );
        return { actionId, status: 'sent' };
      }
      default:
        return { actionId, status: 'sent' };
    }
  });

  r.get('/agent-sessions/:id/queue', (ctx) => {
    const session = sessionOf(ctx);
    if (!session) return notFound();
    return {
      entries: session.queue.map(({ clientId: _clientId, ...entry }) => entry),
    };
  });

  r.put('/agent-sessions/:id/queue/:actionId', async (ctx) => {
    const session = sessionOf(ctx);
    if (!session) return notFound();
    const body = (await ctx.json<{ prompt?: string }>()) ?? {};
    const next = patchSession(
      ctx.store,
      session.id,
      {
        queue: session.queue.map((entry) =>
          entry.actionId === ctx.params.actionId
            ? { ...entry, prompt: body.prompt ?? entry.prompt }
            : entry
        ),
      },
      false
    );
    if (next) announceQueue(next);
    return {};
  });

  r.delete('/agent-sessions/:id/queue/:actionId', (ctx) => {
    const session = sessionOf(ctx);
    if (!session) return notFound();
    const next = patchSession(
      ctx.store,
      session.id,
      {
        queue: session.queue.filter(
          (entry) => entry.actionId !== ctx.params.actionId
        ),
      },
      false
    );
    if (next) announceQueue(next);
    return {};
  });

  r.post('/agent-sessions/:id/queue/:actionId/steer', (ctx) => {
    const session = sessionOf(ctx);
    if (!session) return notFound();
    const entry = session.queue.find(
      (item) => item.actionId === ctx.params.actionId
    );
    if (entry) {
      patchSession(
        ctx.store,
        session.id,
        { queue: [entry, ...session.queue.filter((item) => item !== entry)] },
        false
      );
    }
    stopTurn(ctx.store, session.id);
    return {};
  });

  r.put('/agent-sessions/:id/name', async (ctx) => {
    const session = sessionOf(ctx);
    if (!session) return notFound();
    const body = (await ctx.json<{ name?: string }>()) ?? {};
    const name = (body.name ?? '').trim() || session.name;
    patchSession(ctx.store, session.id, {
      name,
      named: true,
      updatedAt: new Date().toISOString(),
    });
    announceRenamed(session.id, name);
    return {};
  });

  r.put('/agent-sessions/:id/archived', async (ctx) => {
    const session = sessionOf(ctx);
    if (!session) return notFound();
    const body = (await ctx.json<{ archived?: boolean }>()) ?? {};
    const now = new Date().toISOString();
    patchSession(ctx.store, session.id, {
      archivedAt: body.archived ? now : null,
      archivedBy: body.archived ? 'USER' : null,
      updatedAt: now,
    });
    return {};
  });

  r.delete('/agent-sessions/:id', (ctx) => {
    const session = sessionOf(ctx);
    if (!session) return notFound();
    stopTurn(ctx.store, session.id);
    patchSession(ctx.store, session.id, {
      deletedAt: new Date().toISOString(),
    });
    return {};
  });

  r.get('/agent-sessions/:id/permissions', async (ctx) => {
    const session = sessionOf(ctx);
    if (!session) return notFound();
    return session.permissions ?? (await schemaSample(ctx));
  });

  r.patch('/agent-sessions/:id/permissions', async (ctx) => {
    const session = sessionOf(ctx);
    if (!session) return notFound();
    const body = (await ctx.json<Record<string, unknown>>()) ?? {};
    const current = (session.permissions ??
      (await schemaSample(ctx, 'GET'))) as Record<string, unknown>;
    const next = { ...current, ...body };
    patchSession(ctx.store, session.id, { permissions: next });
    return next;
  });

  r.get('/agent-sessions/:id/auto-archive', (ctx) =>
    readStored(ctx, `${KV.autoArchive}:${ctx.params.id}`)
  );
  r.put('/agent-sessions/:id/auto-archive', (ctx) =>
    writeStored(ctx, `${KV.autoArchive}:${ctx.params.id}`)
  );
  r.get('/agent-auto-archive-preferences', (ctx) =>
    readStored(ctx, KV.autoArchive)
  );
  r.put('/agent-auto-archive-preferences', (ctx) =>
    writeStored(ctx, KV.autoArchive)
  );

  r.get('/agent-sessions/:id/activity', () => ({
    activities: [],
    nextCursor: null,
  }));
  r.get('/agent-sessions/:id/changes', () => ({
    capturing: false,
    changeset: null,
  }));
  r.get('/agent-sessions/:id/changes/patch', () =>
    status(404, { code: 'no_changes' })
  );
  r.post('/agent-sessions/:id/changes/refresh', () => ({}));
  r.get('/agent-sessions/:id/pull-requests', () => ({ pullRequests: [] }));
  r.put('/agent-sessions/:id/pull-requests', () => ({ pullRequests: [] }));
  r.delete('/agent-sessions/:id/pull-requests', () => ({}));
  r.post('/agent-sessions/by-pull-request', () => ({ sessionIds: [] }));
  r.post('/agent-sessions/by-pull-requests', () => ({ pullRequests: [] }));
  r.post('/agent-sessions/:id/app-connections', () => ({}));
  r.post('/agent-sessions/:id/tool-approvals/:approvalId', (ctx) =>
    schemaSample(ctx)
  );
  r.get('/agent-sessions/:id/runtime-bypass', (ctx) =>
    readStored(ctx, `ai:runtime-bypass:${ctx.params.id}`)
  );
  r.post('/agent-sessions/:id/runtime-bypass', (ctx) =>
    writeStored(ctx, `ai:runtime-bypass:${ctx.params.id}`)
  );
  r.get('/agent-sessions/:id/thread-replies', (ctx) =>
    readStored(ctx, `ai:thread-replies:${ctx.params.id}`)
  );
  r.put('/agent-sessions/:id/thread-replies', (ctx) =>
    writeStored(ctx, `ai:thread-replies:${ctx.params.id}`)
  );
  r.get('/agent-sessions/:id/tool-permissions', (ctx) => schemaSample(ctx));
  r.get('/agent-sessions/:id/reviews/:reviewId', () =>
    status(404, { code: 'not_found' })
  );

  r.post('/agent-sessions/preview', async (ctx) => {
    const body = (await ctx.json<{ sessionIds?: string[] }>()) ?? {};
    return {
      previews: (body.sessionIds ?? []).map((id) => {
        const session = getSession(ctx.store, id);
        if (!session) return { type: 'does_not_exist', id };
        const bot = botProfile(ctx.store, session.botId);
        return {
          type: 'access',
          id: session.id,
          name: session.name,
          ownerId: session.ownerId,
          botId: session.botId,
          bot: {
            id: bot.id,
            name: bot.name,
            handle: bot.handle,
            ...(bot.avatarUrl ? { avatarUrl: bot.avatarUrl } : {}),
          },
          status: { kind: 'event', event: session.status },
          createdAt: session.createdAt,
          modifiedAt: session.updatedAt,
        };
      }),
    };
  });

  r.get('/agent-sandbox-size', (ctx) =>
    readStored(ctx, KV.sandboxSize, { size: 'default' })
  );
  r.put('/agent-sandbox-size', (ctx) =>
    writeStored(ctx, KV.sandboxSize, { size: 'default' })
  );
  r.put(
    '/agent-sessions/:id/sandbox-size',
    async (ctx) => (await ctx.json<unknown>()) ?? { size: 'default' }
  );
  r.get('/agent-coding-preferences', (ctx) =>
    readStored(ctx, KV.codingPreferences)
  );
  r.put('/agent-coding-preferences', (ctx) =>
    writeStored(ctx, KV.codingPreferences)
  );
  r.get('/agent-repositories', () => ({ repositories: [] }));
  r.get('/agent-repositories/branches', () => ({ branches: [] }));
  r.get('/coding-agents', (ctx) => schemaSample(ctx));

  r.get('/agents/:id/tool-permissions', (ctx) =>
    readStored(ctx, `ai:tool-permissions:${ctx.params.id}`)
  );
  r.put('/agents/:id/tool-permissions', (ctx) =>
    writeStored(ctx, `ai:tool-permissions:${ctx.params.id}`)
  );
  r.get('/agent-tool-permissions/catalog', (ctx) => schemaSample(ctx));
  r.get('/agent-tool-permissions/sources', (ctx) => schemaSample(ctx));

  // Thumbs up/down on agent turns, routine runs and suggestions.
  r.put('/agent-feedback/agent-sessions/:id/turns/:turn', (ctx) =>
    writeStored(ctx, `ai:feedback:${ctx.params.id}:${ctx.params.turn}`)
  );
  r.delete('/agent-feedback/agent-sessions/:id/turns/:turn', (ctx) => {
    ctx.store.kv.delete(`ai:feedback:${ctx.params.id}:${ctx.params.turn}`);
    return {};
  });
  r.get('/agent-feedback/agent-sessions/:id/mine', (ctx) => schemaSample(ctx));
  r.get('/agent-feedback/routines/:id/mine', (ctx) => schemaSample(ctx));
  r.put('/agent-feedback/routines/:id/runs/:runId', (ctx) =>
    writeStored(ctx, `ai:feedback:routine:${ctx.params.runId}`)
  );
  r.get('/agent-feedback/suggestions/mine', (ctx) => schemaSample(ctx));
  r.put('/agent-feedback/suggestions/:id', (ctx) =>
    writeStored(ctx, `ai:feedback:suggestion:${ctx.params.id}`)
  );
  r.delete('/agent-feedback/suggestions/:id', () => ({}));

  // Agent computers' screens and voices stay off in the demo.
  r.post('/computers/:harnessId/screen/tickets', () =>
    status(403, { code: 'rollout_disabled' })
  );
  r.get('/voices', () => []);
});

// Agent conversations in a channel; the channels domain may answer them.
sharedRoutes('agent-harness', (r) => {
  r.get('/agent-conversations/:channelId', () => ({ conversations: [] }));
  r.post(
    '/agent-conversations/:channelId/:botId/turns/:source/retry',
    () => ({})
  );
  r.post('/agent-conversations/:channelId/:botId/start-fresh', () => ({}));
});

// Live previews of a coding session's dev server: none in the demo.
domainRoutes('preview', (r) => {
  r.get('/agent-sessions/:id', () => ({ preview: null }));
  r.post('/agent-sessions/:id/open', () => status(404, { code: 'no_preview' }));
  r.delete('/agent-sessions/:id', () => ({}));
});
