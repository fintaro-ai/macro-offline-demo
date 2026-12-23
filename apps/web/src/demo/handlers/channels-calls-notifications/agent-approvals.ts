/**
 * Approvals an agent asks for (`/agent-requests/approvals/:id` of document
 * storage, `features/agent-requests` in the app): the live state behind the
 * card in a channel, and the two answers. The SyncLogin pages
 * (`demo/synclogin/requests`) answer the same row through `answerApproval`,
 * so a decision made on either side shows on both.
 *
 * An answer has a visible result when its request brings a `followUp`: the
 * agent says so in the channel, and the open point of a mail draft gets the
 * sentence that fits the answer.
 */
import { queryClient } from '@app/lib/queries/client';
import { agentRequestKeys } from '../../../features/agent-requests/queries/keys';
import { json, status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import { detach, scheduleDemoEvent } from '../../runtime/timing';
import type { DemoStore } from '../../store/store';
import { agentBlocked, agentsPaused } from '../../synclogin/emergency';
import { rewriteDeviceDraft } from '../email/device-draft';
import { emailTables, htmlToText, snippetOf } from '../email/model';
import { emitRefreshEmail } from '../email/ops';
import { postMessage } from './messages';
import {
  type AgentApprovalRow,
  type ApprovalFollowUp,
  answerSwaps,
  commsTables,
  ctxViewer,
  nowIso,
  timeOf,
} from './model';

/** The agent needs a moment before it answers in the channel. */
const FOLLOW_UP_MS = 900;
const MINUTE_MS = 60_000;

export type ApprovalAnswer = 'approved' | 'declined';

/** The state as the card and the SyncLogin pages show it: open runs out. */
export function approvalStatus(
  row: AgentApprovalRow,
  now = Date.now()
): AgentApprovalRow['status'] | 'expired' {
  return row.status === 'open' && timeOf(row.expiresAt) <= now
    ? 'expired'
    : row.status;
}

/** The card knows no revoked state: an approval taken back reads as declined. */
function cardStatus(row: AgentApprovalRow) {
  const current = approvalStatus(row);
  return current === 'revoked' ? 'declined' : current;
}

/** When an approval given for a time ends; none for a single one. */
export function approvedUntil(row: AgentApprovalRow): number | undefined {
  return row.windowMinutes === null || row.answeredAt === null
    ? undefined
    : timeOf(row.answeredAt) + row.windowMinutes * MINUTE_MS;
}

/**
 * Files an open request. Asked under the same id once before, its card must
 * not come with the answer it got then.
 */
export function askForApproval(store: DemoStore, row: AgentApprovalRow): void {
  commsTables(store).agentApprovals.upsert(row);
  queryClient.resetQueries({
    queryKey: agentRequestKeys.approval._def,
    predicate: ({ queryKey }) => queryKey.includes(row.id),
  });
}

/** Whether the emergency stop or a block of its own holds the request's agent. */
function agentHeld({ agentUserId }: AgentApprovalRow): boolean {
  return agentsPaused() || agentBlocked(agentUserId);
}

function apiState(row: AgentApprovalRow, viewer: string) {
  const current = cardStatus(row);
  return {
    status: current,
    answeredBy: row.answeredBy,
    answeredAt: row.answeredAt,
    expiresAt: row.expiresAt,
    canAnswer:
      current === 'open' && !agentHeld(row) && row.addressedTo.includes(viewer),
  };
}

/** The thread's draft while it holds `text`; none once it is sent or changed. */
function draftWith(store: DemoStore, threadId: string, text: string) {
  return emailTables(store).messages.list(
    (message) =>
      message.isDraft &&
      message.threadId === threadId &&
      Boolean(message.bodyHtml?.includes(text))
  )[0];
}

/**
 * Swaps passages of the thread's draft, wherever the draft keeps them: all in
 * one write, because the device's own copy refuses a second one that started
 * from the same text.
 */
function rewriteDraft(
  store: DemoStore,
  threadId: string,
  swaps: ReturnType<typeof answerSwaps>
): void {
  const [draft] = swaps.flatMap(
    ({ from }) => draftWith(store, threadId, from) ?? []
  );
  if (!draft) return;
  const replace = (text: string) =>
    swaps.reduce((now, { from, to }) => now.replace(from, () => to), text);
  const swap = (text: string | null) => text && replace(text);
  const bodyHtml = swap(draft.bodyHtml);
  const next = emailTables(store).messages.update(draft.id, {
    bodyHtml,
    bodyText: swap(draft.bodyText),
    bodyReplyless: swap(draft.bodyReplyless),
    bodyMacro: swap(draft.bodyMacro),
    snippet: snippetOf(bodyHtml ? htmlToText(bodyHtml) : null),
    updatedAt: nowIso(),
  });
  emitRefreshEmail('upsert_message', draft.linkId);
  detach(
    rewriteDeviceDraft(next ?? draft, replace),
    'the draft on this device'
  );
}

/** Acts on the answer; returns what the agent says about it. */
function applyFollowUp(
  store: DemoStore,
  passed: boolean,
  { approved, declined, draft }: ApprovalFollowUp
): string {
  const said = passed ? approved : declined;
  if (!draft) return said;
  const [answer, note] = passed
    ? [draft.answer, draft.approvedNote]
    : [draft.declined, draft.declinedNote];
  rewriteDraft(store, draft.threadId, answerSwaps(draft, passed));
  return draftWith(store, draft.threadId, answer) ? `${said} ${note}` : said;
}

function announce(
  store: DemoStore,
  { channelId, agentUserId }: AgentApprovalRow,
  content: string
): void {
  if (!channelId) return;
  scheduleDemoEvent(FOLLOW_UP_MS, () => {
    postMessage(store, {
      parent: { type: 'channel', id: channelId },
      senderId: agentUserId,
      content,
      notificationPolicy: 'Silent',
    });
  });
}

/** An approval can be taken back until its time or its draft is gone. */
export function approvalRevocable(
  store: DemoStore,
  row: AgentApprovalRow
): boolean {
  if (row.status !== 'approved') return false;
  const until = approvedUntil(row);
  if (until !== undefined && until <= Date.now()) return false;
  const draft = row.followUp?.draft;
  return !draft || Boolean(draftWith(store, draft.threadId, draft.answer));
}

/**
 * Answers an open request as `viewer`, or takes an approval back (`declined`
 * on an approved one, SyncLogin's revoke). Undefined when it is not open to
 * this answer any more. While the emergency stop or a block holds the agent, it
 * gets no approval.
 */
export function answerApproval(
  store: DemoStore,
  id: string,
  viewer: string,
  answer: ApprovalAnswer,
  windowMinutes: number | null = null
): AgentApprovalRow | undefined {
  const table = commsTables(store).agentApprovals;
  const row = table.get(id);
  if (!row) return undefined;
  const revokes = answer === 'declined' && approvalRevocable(store, row);
  if (approvalStatus(row) !== 'open' && !revokes) return undefined;
  if (agentHeld(row) && answer === 'approved') return undefined;
  // The draft changes first, so whoever watches the row sees it with its effect.
  const said =
    row.followUp && applyFollowUp(store, answer === 'approved', row.followUp);
  const answered = table.update(id, {
    status: revokes ? 'revoked' : answer,
    answeredBy: viewer,
    answeredAt: nowIso(),
    windowMinutes: answer === 'approved' ? windowMinutes : null,
  });
  if (said) announce(store, row, said);
  return answered;
}

function answerRoute(ctx: DemoCtx, answer: ApprovalAnswer) {
  const viewer = ctxViewer(ctx);
  const row = commsTables(ctx.store).agentApprovals.get(ctx.params.id ?? '');
  if (!row) return status(404, { message: 'Request not found' });
  if (!row.addressedTo.includes(viewer))
    return status(403, { message: 'Only the people asked can answer' });
  // Repeating an answer returns the same state; another one is too late.
  if (cardStatus(row) === answer) return json(apiState(row, viewer));
  const answered =
    approvalStatus(row) === 'open'
      ? answerApproval(ctx.store, row.id, viewer, answer)
      : undefined;
  return answered
    ? json(apiState(answered, viewer))
    : status(409, { message: 'Request is no longer open' });
}

defineRoutes(
  'dss',
  (r) => {
    r.get('/agent-requests/approvals/:id', (ctx) => {
      const row = commsTables(ctx.store).agentApprovals.get(
        ctx.params.id ?? ''
      );
      return row
        ? json(apiState(row, ctxViewer(ctx)))
        : status(404, { message: 'Request not found' });
    });
    r.post('/agent-requests/approvals/:id/approve', (ctx) =>
      answerRoute(ctx, 'approved')
    );
    r.post('/agent-requests/approvals/:id/decline', (ctx) =>
      answerRoute(ctx, 'declined')
    );
  },
  'channels-calls-notifications'
);
