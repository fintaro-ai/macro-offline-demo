/**
 * One approval from the question to its effect: the state the channel card
 * reads, what an answer changes in the mail draft and says in the channel,
 * taking it back, and the answers that come too late.
 *
 *   bunx vitest run --project demo src/demo/handlers/channels-calls-notifications/agent-approvals.test.ts
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeAgentRequestPayload } from '../../../features/agent-requests/queries/decode';
import { seedWorld } from '../../seed';
import {
  DAY_APPROVAL_ANSWER,
  DAY_APPROVAL_DECLINED,
  DAY_APPROVAL_OPEN,
  DAY_TABLETS,
  dayApprovalId,
} from '../../seed/kira-day/approval';
import { activateWorldPackById, DEMO_PEOPLE } from '../../seed/world';
import { KIRA_PACK } from '../../seed/world/kira';
import { setDemoStore } from '../../store/current';
import { ids } from '../../store/ids';
import { DemoStore } from '../../store/store';
import { markAgentBlocked, pauseAgents } from '../../synclogin/emergency';
import '../../seed/auth';
import '../../seed/channels-calls-notifications';
import '../../seed/email';
import { emailTables } from '../email/model';
import {
  type ApprovalAnswer,
  answerApproval,
  approvalRevocable,
  approvalStatus,
  approvedUntil,
} from './agent-approvals';
import { commsTables, viewerId } from './model';

activateWorldPackById(KIRA_PACK.id);
const ID = dayApprovalId(ids);

let store: DemoStore;

function answer(value: ApprovalAnswer, windowMinutes?: number) {
  const row = answerApproval(store, ID, viewerId(store), value, windowMinutes);
  // The agent takes a moment before it writes in the channel.
  vi.runAllTimers();
  return row;
}

const request = () => commsTables(store).agentApprovals.get(ID)!;
const draft = () =>
  emailTables(store).messages.list(
    (message) =>
      message.isDraft &&
      message.threadId === request().followUp?.draft?.threadId
  )[0];
const lastMessage = () =>
  commsTables(store)
    .messages.list((message) => message.parentId === request().channelId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .at(-1);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  store = new DemoStore('de');
  setDemoStore(store);
  await store.load({ locale: 'de', version: 1, seed: seedWorld, hooks: [] });
  return () => vi.useRealTimers();
});

describe('the example day’s approval', () => {
  it('waits in the customer’s channel as a card the app can read', () => {
    const activity = commsTables(store).activities.list(
      (row) => row.action === 'agent_requested'
    );
    expect(activity).toHaveLength(1);
    expect(activity[0]?.parentId).toBe(request().channelId);
    expect(decodeAgentRequestPayload(activity[0]?.payload)).toMatchObject({
      requestId: ID,
      kind: 'approval',
      danger: 'contact_outsider',
      addressedTo: [DEMO_PEOPLE[0]!.userId],
    });
    expect(approvalStatus(request())).toBe('open');
    expect(lastMessage()?.senderId).toBe(request().agentUserId);
  });

  it('writes both open answers into the draft and says so', () => {
    expect(answer('approved')?.status).toBe('approved');
    expect(draft()?.bodyHtml).toContain(DAY_APPROVAL_ANSWER.de);
    expect(draft()?.bodyHtml).toContain(DAY_TABLETS.answer.de);
    expect(draft()?.bodyText).not.toContain(DAY_APPROVAL_OPEN.de);
    expect(draft()?.bodyText).not.toContain(DAY_TABLETS.open.de);
    expect(lastMessage()?.content).toContain('stehen jetzt im Entwurf');
    expect(lastMessage()?.senderId).toBe(request().agentUserId);
  });

  it('promises nothing when declined, in a draft that can go out', () => {
    answer('declined');
    expect(draft()?.bodyText).toContain(DAY_APPROVAL_DECLINED.de);
    expect(draft()?.bodyHtml).toContain(DAY_TABLETS.answer.de);
    expect(draft()?.bodyText).not.toContain('[');
    expect(lastMessage()?.content).toContain(
      'Gut, ich sage nichts zu. Unter Punkt 3 steht jetzt, dass du dich vor Freitag meldest'
    );
  });

  it('takes an approval back while the draft is unsent', () => {
    answer('approved', 60);
    expect(request().windowMinutes).toBe(60);
    expect(approvalRevocable(store, request())).toBe(true);
    answer('declined');
    expect(request()).toMatchObject({
      status: 'revoked',
      windowMinutes: null,
    });
    expect(draft()?.bodyText).toContain(DAY_APPROVAL_DECLINED.de);
    expect(draft()?.bodyText).not.toContain(DAY_APPROVAL_ANSWER.de);
  });

  it('ends an approval given for a time', () => {
    answer('approved', 15);
    const until = approvedUntil(request())!;
    expect(until - Date.parse(request().answeredAt!)).toBe(15 * 60_000);
    commsTables(store).agentApprovals.update(ID, {
      answeredAt: new Date(Date.now() - 16 * 60_000).toISOString(),
    });
    expect(approvalRevocable(store, request())).toBe(false);
  });

  it('keeps an approval whose reply is sent', () => {
    answer('approved');
    emailTables(store).messages.update(draft()!.id, { isDraft: false });
    expect(approvalRevocable(store, request())).toBe(false);
    expect(answer('declined')).toBeUndefined();
    expect(request().status).toBe('approved');
  });

  it('says nothing about a draft the person already changed', () => {
    emailTables(store).messages.remove(draft()!.id);
    answer('approved');
    expect(lastMessage()?.content).toBe('Danke!');
  });

  it('waits while the emergency stop holds the agents', () => {
    pauseAgents(true);
    expect(answer('approved')).toBeUndefined();
    pauseAgents(false);
    expect(answer('approved')?.status).toBe('approved');
    // Taking an approval back only ever takes access away.
    pauseAgents(true);
    expect(answer('declined')?.status).toBe('revoked');
    pauseAgents(false);
  });

  it('waits while its agent is blocked', () => {
    const { agentUserId } = request();
    markAgentBlocked(agentUserId, true);
    expect(answer('approved')).toBeUndefined();
    markAgentBlocked(agentUserId, false);
    expect(answer('approved')?.status).toBe('approved');
  });

  it('refuses an answer after it ran out', () => {
    commsTables(store).agentApprovals.update(ID, {
      expiresAt: new Date(Date.now() - 1000).toISOString(),
    });
    expect(approvalStatus(request())).toBe('expired');
    expect(answer('approved')).toBeUndefined();
  });
});
