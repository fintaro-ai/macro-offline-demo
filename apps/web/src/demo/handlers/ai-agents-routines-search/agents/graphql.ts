/**
 * Agent sessions over GraphQL: `agentSession(sessionId)` with its raw log
 * (the fold's input), the Soup entity behind the Agents list, Home's recent
 * sessions and Quick Access, and bot identities.
 */
import { type DemoResolverMap, registerResolvers } from '../../../graphql/resolvers';
import { registerSoupEntity, type SoupEntity } from '../../../graphql/soup/entities';
import type { DemoStore } from '../../../store/store';
import { DOMAIN } from '../shared/routes';
import type { SessionRow } from '../shared/tables';
import { botProfile, graphqlBot } from './bots';
import { materializeScript } from './runner';
import { getSession, logRows, sessionsTable, toGraphqlEntry } from './sessions';

export function sessionEntity(store: DemoStore, row: SessionRow): SoupEntity {
  const bot = botProfile(store, row.botId);
  return {
    __typename: 'GraphqlSoupAgentSession',
    id: row.id,
    entityType: 'AGENT_SESSION',
    cacheProjection: null,
    displayName: row.name,
    name: row.name,
    metadata: {
      ownerId: row.ownerId,
      ownerType: 'USER',
      parent: null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      viewedAt: row.viewedAt,
      deletedAt: row.deletedAt ?? null,
    },
    isArchived: Boolean(row.archivedAt),
    archivedBy: row.archivedAt ? (row.archivedBy ?? 'USER') : null,
    archivedAt: row.archivedAt,
    ownerId: row.ownerId,
    ownerType: 'USER',
    botId: row.botId,
    bot: { __typename: 'GraphqlSessionBot', id: bot.id, name: bot.name, avatarUrl: bot.avatarUrl },
    botProfile: graphqlBot(store, row.botId),
    harness: row.harness,
    repoUrl: null,
    repoBranch: null,
    pullRequestUrl: null,
    workingBranch: null,
    pullRequestState: null,
    pullRequestId: null,
    turnState: row.turnState,
    threadId: null,
    source: row.source,
    visibility: row.visibility,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    viewedAt: row.viewedAt,
    deletedAt: row.deletedAt ?? null,
    properties: [],
    notifications: [],
    isFavorited: false,
    viewerPermission: null,
    activity: [],
    frecencyScore: null,
    // Read only when a query selects it (AgentSessionLog).
    log: () => {
      const current = getSession(store, row.id);
      if (current?.script) materializeScript(store, current, current.ownerId);
      return {
        __typename: 'GraphqlAgentSessionLog',
        bot: { __typename: 'GraphqlAgentSessionLogBot', ...bot },
        entries: logRows(store, row.id).map(toGraphqlEntry),
      };
    },
  };
}

function agentSession(_source: unknown, args: Record<string, unknown>, context: { store: DemoStore }) {
  const row = getSession(context.store, String(args.sessionId ?? ''));
  return row ? sessionEntity(context.store, row) : null;
}

function register(map: DemoResolverMap): void {
  try {
    registerResolvers(map, DOMAIN);
  } catch (error) {
    console.warn(`[demo] ${DOMAIN}:`, error instanceof Error ? error.message : error);
  }
}

register({ User: { agentSession } });
register({ Query: { agentSession } });
register({
  User: {
    bots: (_source, args, context) =>
      ((args.ids as string[] | undefined) ?? []).map((id) => graphqlBot(context.store, id)),
  },
});

registerSoupEntity('AGENT_SESSION', {
  filterKey: 'agentSessionFilter',
  optIn: true,
  list: (context) =>
    sessionsTable(context.store)
      .list((row) => !row.deletedAt && (row.ownerId === context.viewerId || row.visibility === 'LISTED'))
      .map((row) => sessionEntity(context.store, row)),
  literals: {
    source: (entity, value) => entity.source === value,
    visibility: (entity, value) => entity.visibility === value,
    owner: (entity, value) => entity.ownerId === value,
    include: (_entity, value) => value === true,
  },
});
