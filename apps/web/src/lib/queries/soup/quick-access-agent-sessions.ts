import {
  compileToAst,
  defineQueryFilters,
  queryStateFrom,
} from '@app/features/next-soup/filters/filter-store';
import type { AgentSessionEntity } from '@entity';
import { firstPartyBotName } from '../bots/first-party-bot-name';
import { createBotIdentities } from '../bots/graphql-bots';
import { queryReadyGate } from '../gate';
import {
  QUICK_ACCESS_FEED_OPTIONS,
  type SoupAstItemsQueryArgs,
  useSoupAstItemsQuery,
} from './items';

/** Agent sessions only, most recently updated first. */
export const QUICK_ACCESS_AGENT_SESSIONS_ARGS: SoupAstItemsQueryArgs = {
  params: { limit: 500, sort_method: 'updated_at' },
  body: compileToAst(
    queryStateFrom(
      defineQueryFilters({ include: { includeAgentSessions: true } })
    )
  ),
};

/** Shared discovery feed; starts with Quick Access, before a mention menu opens. */
export function useQuickAccessAgentSessionsQuery() {
  const query = useSoupAstItemsQuery(
    () => QUICK_ACCESS_AGENT_SESSIONS_ARGS,
    () => ({ ...QUICK_ACCESS_FEED_OPTIONS, staleTime: 60_000 })
  );
  const agentSessions = (): AgentSessionEntity[] =>
    queryReadyGate(query)
      ? query.data.entities.filter((entity) => entity.type === 'agent_session')
      : [];
  // Optional persona enrichment never holds up the session list or other
  // entities: a session shows its bot as it is now once that is read.
  const identity = createBotIdentities(() =>
    agentSessions()
      .map((session) => session.botId)
      .filter((botId) => !firstPartyBotName(botId))
  );
  const sessions = (): AgentSessionEntity[] =>
    agentSessions().map((session) => {
      const systemName = firstPartyBotName(session.botId);
      const bot = systemName ? undefined : identity(session.botId);
      if (bot) {
        return {
          ...session,
          bot: { id: bot.id, name: bot.name, avatarUrl: bot.avatarUrl },
        };
      }
      if (session.bot?.name || !systemName) return session;
      return { ...session, bot: { id: session.botId, name: systemName } };
    });
  return { query, sessions };
}
