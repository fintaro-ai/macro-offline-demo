/**
 * The bots sessions run as: Macro's own (shown under the applied brand's
 * name) and the saved agents' (`ai_agents`).
 */
import type { Agent } from '@service-storage/generated/schemas/agent';
import type { DemoStore } from '../../../store/store';
import { brandAppName } from '../../../studio/engine/identity';
import { TABLES } from '../shared/tables';
import { MACRO_BOT_ID, type BotProfile } from './sessions';

export type AgentRow = Agent & { id: string; harness_id?: string | null };

export function agentsTable(store: DemoStore) {
  return store.table<AgentRow>(TABLES.agents);
}

export function macroBotName(): string {
  return brandAppName() ?? 'Macro';
}

export function botProfile(store: DemoStore, botId: string): BotProfile {
  if (botId === MACRO_BOT_ID) {
    return { id: MACRO_BOT_ID, name: macroBotName(), handle: 'macro', avatarUrl: null };
  }
  const agent = agentsTable(store).get(botId);
  if (agent) {
    return {
      id: agent.bot.id,
      name: agent.bot.name,
      handle: agent.bot.handle,
      avatarUrl: agent.bot.avatar_url ?? null,
    };
  }
  return { id: botId, name: macroBotName(), handle: 'macro', avatarUrl: null };
}

/** `GraphqlBot` for a bot id. */
export function graphqlBot(store: DemoStore, botId: string) {
  const profile = botProfile(store, botId);
  return {
    __typename: 'GraphqlBot',
    id: profile.id,
    name: profile.name,
    handle: profile.handle,
    avatarUrl: profile.avatarUrl,
    deletedAt: null,
    isSystem: botId === MACRO_BOT_ID,
  };
}
