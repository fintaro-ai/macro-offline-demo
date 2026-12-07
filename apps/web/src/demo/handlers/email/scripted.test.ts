/**
 * The scripted answer to a sent mail: the CRM contact written to answers in
 * the same thread after `REPLY_DELAY_MS`, once per thread and topic (an
 * offer gets its own answer asking for the contract), and the answer shows
 * on the company's CRM record through the company's domain.
 *
 *   bunx vitest run --project demo src/demo/handlers/email/scripted
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { executeDemoGraphql } from '../../graphql/executor';
import { handleDemoRequest } from '../../runtime/router';
import { loadDemoSeeds, seedWorld } from '../../seed';
import type { DemoCompanyRow } from '../../seed/world';
import { setDemoStore } from '../../store/current';
import { DemoStore } from '../../store/store';
import { loadDemoDomains } from '..';
import { emailTables } from './model';
import {
  offerAnswerLine,
  REPLY_DELAY_MS,
  replyTopic,
  scriptReply,
} from './scripted';

type Scheduled = { delayMs: number; run: () => void | Promise<void> };
const scheduled: Scheduled[] = [];

vi.mock('../../runtime/timing', async (actual) => ({
  ...(await actual<typeof import('../../runtime/timing')>()),
  scheduleDemoEvent: (delayMs: number, run: Scheduled['run']) => {
    scheduled.push({ delayMs, run });
    return () => {};
  },
}));

const store = new DemoStore('de');

const SEND =
  'mutation($input:SendEmailAttemptInput!){sendEmailAttempt(input:$input){attempt{status} thread{id}}}';

let company: DemoCompanyRow;
let contactEmail: string;

async function send(
  draftId: string,
  attemptId: string,
  message: { subject: string; bodyText: string; threadDbId?: string }
): Promise<string> {
  const linkId = emailTables(store).links.list()[0]!.id;
  const result = await executeDemoGraphql({
    query: SEND,
    variables: {
      input: {
        attempt: { linkId, attemptId },
        message: { draftId, to: [{ email: contactEmail }], ...message },
        attachmentIds: [],
        forwardedAttachmentIds: [],
      },
    },
  });
  expect(result.errors).toBeUndefined();
  const data = result.data as {
    sendEmailAttempt: { attempt: { status: string }; thread: { id: string } };
  };
  // Sent without a send time, the mail goes out at once.
  expect(data.sendEmailAttempt.attempt.status).toBe('SENT');
  return data.sendEmailAttempt.thread.id;
}

/** Lets the detached reply script run after the send settled. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 5; turn++) await Promise.resolve();
}

function inboundFrom(threadId: string) {
  return emailTables(store).messages.list(
    (message) =>
      message.threadId === threadId &&
      !message.isSent &&
      message.from?.email === contactEmail
  );
}

beforeAll(async () => {
  setDemoStore(store);
  await Promise.all([loadDemoDomains(), loadDemoSeeds()]);
  await store.load({ locale: 'de', version: 1, seed: seedWorld, hooks: [] });
  company = store
    .table<DemoCompanyRow>('companies')
    .list()
    .find((entry) => entry.key === 'steinbauer')!;
  contactEmail = company.contacts[0]!.email;
}, 120_000);

describe('reply topics', () => {
  it('tells an offer from other mail, in German and English', () => {
    expect(replyTopic('Ihr Angebot für den Umstieg')).toBe('offer');
    expect(replyTopic('Our offer for the Business plan')).toBe('offer');
    expect(replyTopic('Termin am Mittwoch')).toBe('general');
  });
});

describe('the scripted answer', () => {
  let threadId = '';

  it('answers a mail to a CRM contact once, after the delay', async () => {
    scheduled.length = 0;
    threadId = await send(
      'ba911111-1111-4211-8111-111111111111',
      'ba933333-3333-4333-8333-333333333333',
      { subject: 'Ihr Termin bei uns', bodyText: 'Danke für die Buchung.' }
    );
    await settle();
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0]?.delayMs).toBe(REPLY_DELAY_MS);
    // Nothing has arrived before the delay is over.
    expect(inboundFrom(threadId)).toHaveLength(0);
    await scheduled[0]?.run();
    const [reply] = inboundFrom(threadId);
    expect(reply?.subject).toBe('AW: Ihr Termin bei uns');
    expect(reply?.bodyText).toContain('Sehr geehrte Frau Hofer');
    expect(reply?.bodyText).toContain(company.contacts[0]!.name);

    // A second plain mail in the thread is not answered again.
    const send2 = emailTables(store).sends.list().at(-1)!;
    await scriptReply(store, send2);
    expect(scheduled).toHaveLength(1);
  });

  it('answers an offer in the same thread on its own, asking for the contract', async () => {
    await send(
      'ba911111-1111-4211-8111-222222222222',
      'ba933333-3333-4333-8333-444444444444',
      {
        subject: 'Ihr Termin bei uns',
        bodyText: 'Anbei unser Angebot für den Umstieg auf Business.',
        threadDbId: threadId,
      }
    );
    await settle();
    expect(scheduled).toHaveLength(2);
    await scheduled[1]?.run();
    const replies = inboundFrom(threadId);
    expect(replies).toHaveLength(2);
    expect(replies[1]?.bodyText).toContain(offerAnswerLine('de'));
  });

  it('shows the thread on the company record through its domain', async () => {
    const response = await handleDemoRequest(
      new Request('https://demo.invalid/dss/items/soup/ast', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          limit: 100,
          emailView: 'all',
          ecd: [company.domain],
        }),
      })
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toContain(threadId);

    // The sender is the company's CRM contact.
    const contact = await handleDemoRequest(
      new Request(
        `https://demo.invalid/dss/crm/contacts/by-email?email=${encodeURIComponent(contactEmail)}`
      )
    );
    expect(contact.status).toBe(200);
    const found = (await contact.json()) as {
      contact: { email: string } | null;
    };
    expect(found.contact?.email).toBe(contactEmail);
  });
});
