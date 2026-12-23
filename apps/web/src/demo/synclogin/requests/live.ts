import { queryClient } from '@app/lib/queries/client';
import { type Accessor, createSignal, onCleanup } from 'solid-js';
import { agentRequestKeys } from '../../../features/agent-requests/queries/keys';
import {
  type ApprovalAnswer,
  answerApproval,
  approvalStatus,
  approvedUntil,
} from '../../handlers/channels-calls-notifications/agent-approvals';
import {
  type AgentApprovalRow,
  COMMS_TABLES,
  commsTables,
  viewerId,
} from '../../handlers/channels-calls-notifications/model';
import { getDemoStore } from '../../store/current';
import type { DemoStore } from '../../store/store';
import { agentBlocked, markAgentBlocked } from '../emergency';
import { addSampleApprovals } from './samples';

/** The viewer's requests: what waits, soonest to run out first, and the rest. */
export type ApprovalLists = {
  waiting: AgentApprovalRow[];
  decided: AgentApprovalRow[];
};

function readRows(store: DemoStore): AgentApprovalRow[] {
  const viewer = viewerId(store);
  return commsTables(store).agentApprovals.list((row) =>
    row.addressedTo.includes(viewer)
  );
}

const MINUTE_MS = 60_000;

/** Until a request runs out or a remaining time reads differently. */
function untilNextChange(rows: readonly AgentApprovalRow[]): number {
  const now = Date.now();
  const ends = rows
    .flatMap((row) => [Date.parse(row.expiresAt), approvedUntil(row) ?? 0])
    .filter((end) => end > now);
  return Math.min(MINUTE_MS, ...ends.map((end) => end - now + 1));
}

/**
 * The requests SyncLogin shows, live: the row a channel card answers is the
 * one shown here. A brand without a request of its own gets the samples. Every
 * read copies the rows, so what a row says about the time is worked out again.
 */
export function createApprovalRows(): Accessor<AgentApprovalRow[]> {
  const store = getDemoStore();
  if (commsTables(store).agentApprovals.count() === 0)
    addSampleApprovals(store);
  const [rows, setRows] = createSignal<AgentApprovalRow[]>([]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const read = () => {
    clearTimeout(timer);
    const next = readRows(store);
    setRows(next.map((row) => ({ ...row })));
    timer = setTimeout(read, untilNextChange(next));
  };
  read();
  const unsubscribe = store.on((change) => {
    if (change.table === COMMS_TABLES.agentApprovals) read();
  });
  onCleanup(() => {
    clearTimeout(timer);
    unsubscribe();
  });
  return rows;
}

export function approvalLists(rows: readonly AgentApprovalRow[]) {
  const lists: ApprovalLists = { waiting: [], decided: [] };
  for (const row of rows)
    (approvalStatus(row) === 'open' ? lists.waiting : lists.decided).push(row);
  lists.waiting.sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  lists.decided.sort((a, b) =>
    (b.answeredAt ?? b.expiresAt).localeCompare(a.answeredAt ?? a.expiresAt)
  );
  return lists;
}

/** Channel cards read their request's state again. */
function refreshCards(): void {
  queryClient.invalidateQueries({ queryKey: agentRequestKeys.approval._def });
}

/** Answers a request here and lets its channel card read the new state. */
export function answerRequest(
  id: string,
  answer: ApprovalAnswer,
  windowMinutes: number | null = null
): boolean {
  const store = getDemoStore();
  const asker = commsTables(store).agentApprovals.get(id)?.agentUserId;
  if (answer === 'approved' && asker && agentBlocked(asker)) return false;
  const row = answerApproval(store, id, viewerId(store), answer, windowMinutes);
  refreshCards();
  return row !== undefined;
}

/** Blocks one agent: its open requests are declined, its approvals end. */
export function blockAgent(agentUserId: string): void {
  markAgentBlocked(agentUserId, true);
  const store = getDemoStore();
  for (const row of readRows(store))
    if (row.agentUserId === agentUserId)
      answerApproval(store, row.id, viewerId(store), 'declined');
  refreshCards();
}

/** Lifts the block; what it ended stays ended, the agent asks anew. */
export function unblockAgent(agentUserId: string): void {
  markAgentBlocked(agentUserId, false);
}
