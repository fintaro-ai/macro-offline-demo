/**
 * Agent sessions in the store: rows, their raw protocol logs, and the
 * realtime the harness sends when either changes (the GraphQL log
 * subscription and the connection-gateway `agent_session_*` frames).
 */
import { MACRO_NEW_BOT_ID } from '@core/constant/macroNew';
import type { AgentSessionResponse } from '@service-agent-harness/generated/schemas';
import { publish } from '../../../graphql/pubsub';
import { emitGateway } from '../../../runtime/ws/gateway';
import { ids } from '../../../store/ids';
import type { DemoStore } from '../../../store/store';
import {
  type LogRowsRow,
  type SessionRow,
  TABLES,
} from '../shared/tables';
import type { FrameDraft, LogRow } from './acp';

export const MACRO_BOT_ID = MACRO_NEW_BOT_ID;

export function sessionsTable(store: DemoStore) {
  return store.table<SessionRow>(TABLES.sessions);
}

export function logsTable(store: DemoStore) {
  return store.table<LogRowsRow>(TABLES.logs);
}

export function getSession(store: DemoStore, id: string): SessionRow | undefined {
  const row = sessionsTable(store).get(id);
  return row && !row.deletedAt ? row : undefined;
}

export function logRows(store: DemoStore, id: string): LogRow[] {
  return logsTable(store).get(id)?.rows ?? [];
}

function gatewayData(value: unknown): string {
  return JSON.stringify(value);
}

/** A session's row changed: lists, headers and open views refetch it. */
export function announceUpdated(sessionId: string): void {
  emitGateway({ type: 'agent_session_updated', data: gatewayData({ agentSessionId: sessionId }) });
}

export function announceActivity(sessionId: string, text: string | null): void {
  emitGateway({
    type: 'agent_session_activity',
    data: gatewayData({ agentSessionId: sessionId, text }),
  });
}

export function announceRenamed(sessionId: string, name: string): void {
  emitGateway({
    type: 'agent_session_renamed',
    data: gatewayData({ agentSessionId: sessionId, name }),
  });
}

export function announceQueue(session: SessionRow): void {
  emitGateway({
    type: 'agent_session_queue',
    data: gatewayData({
      agentSessionId: session.id,
      entries: session.queue.map((entry) => ({
        actionId: entry.actionId,
        kind: entry.kind,
        prompt: entry.prompt,
        createdAt: entry.createdAt,
        actorUserId: entry.actorUserId,
      })),
    }),
  });
}

export function patchSession(
  store: DemoStore,
  id: string,
  patch: Partial<SessionRow>,
  announce = true
): SessionRow | undefined {
  const next = sessionsTable(store).update(id, patch);
  if (next && announce) announceUpdated(id);
  return next;
}

/**
 * Appends frames to a session's log with ascending times and sortable ids,
 * and delivers them to open subscriptions (and, when nobody may have the
 * session open, as a gateway frame that marks it moving).
 */
export function appendFrames(
  store: DemoStore,
  sessionId: string,
  drafts: readonly FrameDraft[],
  options: { at?: Date; quiet?: boolean } = {}
): LogRow[] {
  if (drafts.length === 0) return [];
  const table = logsTable(store);
  const current = table.get(sessionId) ?? { id: sessionId, rows: [], seq: 0 };
  let seq = current.seq;
  const last = current.rows[current.rows.length - 1];
  let time = Math.max(
    (options.at ?? new Date()).getTime(),
    last ? Date.parse(last.createdAt) + 1 : 0
  );
  const rows: LogRow[] = drafts.map((draft) => {
    seq += 1;
    const row: LogRow = {
      // The fold reads row ids as UUIDs; time orders rows, the id breaks ties.
      id: ids.uuid(`ai:log:${sessionId}:${seq}`),
      createdAt: new Date(time).toISOString(),
      ...(draft.userId ? { userId: draft.userId } : {}),
      direction: draft.direction,
      content: draft.content as LogRow['content'],
    };
    time += 1;
    return row;
  });
  table.upsert({ id: sessionId, rows: [...current.rows, ...rows], seq });
  if (!options.quiet) {
    publish(
      'agentSessionLogAppended',
      rows.map(toGraphqlEntry),
      (args) => args.sessionId === sessionId
    );
    emitGateway({
      type: 'agent_session_log',
      data: gatewayData({ agentSessionId: sessionId, entries: rows }),
    });
  }
  return rows;
}

export function toGraphqlEntry(row: LogRow) {
  return {
    __typename: 'GraphqlAgentSessionLogEntry',
    id: row.id,
    createdAt: row.createdAt,
    userId: row.userId ?? null,
    direction: row.direction,
    content: row.content,
  };
}

export type BotProfile = {
  id: string;
  name: string;
  handle: string;
  avatarUrl: string | null;
};

/** The REST session row (`GET /agent-sessions/{id}`). */
export function toSessionResponse(row: SessionRow, viewerId: string): AgentSessionResponse {
  return {
    id: row.id,
    name: row.name,
    ownerId: row.ownerId,
    botId: row.botId,
    harness: row.harness,
    model: row.model,
    acpSessionId: row.acpSessionId,
    status:
      row.status === 'disconnected'
        ? { kind: 'disconnected' }
        : { kind: 'event', event: row.status },
    canEdit: row.ownerId === viewerId,
    createdAt: row.createdAt,
    modifiedAt: row.updatedAt,
    sandboxSize: 'default',
    workspace: '/workspace',
    archivedAt: row.archivedAt ?? null,
    archivedBy: row.archivedBy ? 'user' : null,
    origin: row.origin as AgentSessionResponse['origin'],
    ...(row.instructions ? { instructions: row.instructions } : {}),
  } as AgentSessionResponse;
}
