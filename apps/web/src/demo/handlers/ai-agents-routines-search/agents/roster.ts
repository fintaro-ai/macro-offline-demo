/**
 * The agent roster on DSS: bots, saved agents (with their memory) and the
 * runtimes ("machines") agents run on. Settings → Agents, Bots and Runtimes
 * read the same rows; another domain's own routes for them take precedence.
 */
import type { Agent } from '@service-storage/generated/schemas/agent';
import { status } from '../../../runtime/reply';
import type { DemoCtx } from '../../../runtime/router';
import { sharedRoutes } from '../shared/routes';
import { TABLES, viewerIdOf } from '../shared/tables';
import { type AgentRow, agentsTable } from './bots';

export type HarnessRow = {
  id: string;
  allow_permission_bypass: boolean;
  kind: 'macrod';
  name: string;
  owner: { type: 'user'; user_id: string };
  access: 'owner' | 'user' | 'read' | 'none';
  shared_team_ids: string[];
  created_by: string;
  created_at: string;
  updated_at: string;
  connected: boolean;
  last_connected_at: string | null;
  /** The Macro computer this harness runs on (`auth_team_computers` / `auth_team_agents`). */
  computer_id?: string | null;
  /** The agent teammate whose computer this is: its DM and member card offer Screen. */
  team_agent_user_id?: string | null;
  claude_mode?: 'macro_credits' | 'own_account';
};

function harnesses(ctx: DemoCtx) {
  return ctx.store.table<HarnessRow>(TABLES.harnesses);
}

function liveAgents(ctx: DemoCtx): AgentRow[] {
  return agentsTable(ctx.store).list((agent) => !agent.bot.deleted_at);
}

function toAgent(row: AgentRow): Agent & { harness_id?: string | null } {
  const { id: _id, ...agent } = row;
  return agent;
}

function memoryKey(id: string): string {
  return `ai:agent-memory:${id}`;
}

sharedRoutes('dss', (r) => {
  r.get('/bots', (ctx) => liveAgents(ctx).map((agent) => agent.bot));
  r.get('/bots/profiles', (ctx) => {
    const ids = (ctx.query.get('ids') ?? '').split(',').filter(Boolean);
    return liveAgents(ctx)
      .filter((agent) => ids.length === 0 || ids.includes(agent.id))
      .map((agent) => ({
        id: agent.bot.id,
        name: agent.bot.name,
        avatar_url: agent.bot.avatar_url ?? null,
        deleted_at: null,
        owner: agent.bot.owner ?? null,
      }));
  });
  r.get('/bots/:id', (ctx) => {
    const agent = agentsTable(ctx.store).get(ctx.params.id ?? '');
    return agent ? agent.bot : status(404, { error: 'not found' });
  });
  r.put('/bots/:id', async (ctx) => {
    const agent = agentsTable(ctx.store).get(ctx.params.id ?? '');
    if (!agent) return status(404, { error: 'not found' });
    const body = (await ctx.json<Partial<AgentRow['bot']>>()) ?? {};
    const bot = { ...agent.bot, ...body, updated_at: new Date().toISOString() };
    agentsTable(ctx.store).update(agent.id, { bot });
    return bot;
  });
  r.delete('/bots/:id', (ctx) => {
    const agent = agentsTable(ctx.store).get(ctx.params.id ?? '');
    if (agent) {
      agentsTable(ctx.store).update(agent.id, {
        bot: { ...agent.bot, deleted_at: new Date().toISOString() },
      });
    }
    return {};
  });

  r.get('/agents', (ctx) => liveAgents(ctx).map(toAgent));
  r.post('/agents', async (ctx) => {
    const body = (await ctx.json<Record<string, unknown>>()) ?? {};
    const id = ctx.ids.fresh();
    const now = new Date().toISOString();
    const viewer = viewerIdOf(ctx);
    const row = {
      id,
      bot: {
        id,
        name: String(body.name ?? 'Agent'),
        handle: String(body.handle ?? `agent-${id.slice(0, 6)}`),
        description: (body.description as string | null) ?? null,
        avatar_url: (body.avatar_url as string | null) ?? null,
        kind: 'owned',
        has_agent: true,
        created_by: viewer,
        owner: { type: 'user', user_id: viewer },
        created_at: now,
        updated_at: now,
      },
      channel_ids: (body.channel_ids as string[]) ?? [],
      channel_scope: body.channel_scope ?? 'all',
      default_model: String(body.default_model ?? ''),
      harness: String(body.harness ?? 'in-memory'),
      harness_id: (body.harness_id as string | null) ?? null,
      instructions: String(body.instructions ?? ''),
      is_coding: body.is_coding === true,
      is_ephemeral: body.is_ephemeral === true,
      mcp: body.mcp ?? { scope: 'owner_connections' },
    } as AgentRow;
    agentsTable(ctx.store).insert(row);
    return toAgent(row);
  });
  r.put('/agents/:id', async (ctx) => {
    const agent = agentsTable(ctx.store).get(ctx.params.id ?? '');
    if (!agent) return status(404, { error: 'not found' });
    const body = (await ctx.json<Record<string, unknown>>()) ?? {};
    const bot = {
      ...agent.bot,
      ...(typeof body.name === 'string' ? { name: body.name } : {}),
      ...(typeof body.handle === 'string' ? { handle: body.handle } : {}),
      ...('description' in body ? { description: body.description as string | null } : {}),
      ...('avatar_url' in body ? { avatar_url: body.avatar_url as string | null } : {}),
      updated_at: new Date().toISOString(),
    };
    const next = agentsTable(ctx.store).update(agent.id, (current) => ({
      ...current,
      ...(body as Partial<AgentRow>),
      bot,
      id: current.id,
    }));
    return next ? toAgent(next) : status(404, { error: 'not found' });
  });
  r.delete('/agents/:id', (ctx) => {
    const agent = agentsTable(ctx.store).get(ctx.params.id ?? '');
    if (agent) {
      agentsTable(ctx.store).update(agent.id, {
        bot: { ...agent.bot, deleted_at: new Date().toISOString() },
      });
    }
    return {};
  });
  r.get('/agents/:id/memory', (ctx) => {
    const id = ctx.params.id ?? '';
    return (
      ctx.store.kv.get(memoryKey(id)) ?? {
        content:
          ctx.locale === 'de'
            ? '- Kunden immer in der Sie-Form ansprechen.\n- Preise netto in Euro nennen.\n- Ansprechpartnerin Vertrieb DACH: Sophie Wagner.'
            : '- Always address customers formally.\n- Quote prices net in euros.\n- DACH sales contact: Sophie Wagner.',
        revision: 3,
        updated_at: new Date(Date.now() - 3 * 86_400_000).toISOString(),
      }
    );
  });
  r.put('/agents/:id/memory', async (ctx) => {
    const body = (await ctx.json<{ content?: string; revision?: number }>()) ?? {};
    const next = {
      content: body.content ?? '',
      revision: (body.revision ?? 0) + 1,
      updated_at: new Date().toISOString(),
    };
    ctx.store.kv.set(memoryKey(ctx.params.id ?? ''), next);
    return next;
  });

  r.get('/harnesses', (ctx) => harnesses(ctx).list());
  r.get('/harnesses/directory', (ctx) => harnesses(ctx).list());
  r.get('/harnesses/:id/residents', (ctx) =>
    liveAgents(ctx)
      .filter((agent) => agent.harness_id === ctx.params.id)
      .map((agent) => ({ bot_id: agent.id, name: agent.bot.name, owner_user_id: viewerIdOf(ctx) }))
  );
  r.put('/harnesses/:id/team-access', async (ctx) => {
    const body = (await ctx.json<{ team_id?: string; enabled?: boolean }>()) ?? {};
    const harness = harnesses(ctx).get(ctx.params.id ?? '');
    if (!harness || !body.team_id) return status(404, { error: 'not found' });
    const shared = new Set(harness.shared_team_ids);
    if (body.enabled) shared.add(body.team_id);
    else shared.delete(body.team_id);
    harnesses(ctx).update(harness.id, { shared_team_ids: [...shared] });
    return {};
  });
  r.delete('/harnesses/:id', (ctx) => {
    harnesses(ctx).remove(ctx.params.id ?? '');
    return {};
  });
});
