/**
 * The scripted answer to a sent mail: the CRM contact written to answers in
 * the same thread after `REPLY_DELAY_MS`, once per thread and topic (an
 * offer gets its own answer asking for the contract), and the answer shows
 * on the company's CRM record through the company's domain.
 *
 *   bunx vitest run --project demo src/demo/handlers/email/scripted
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { executeDemoGraphql } from '../../graphql/executor';
import { handleDemoRequest } from '../../runtime/router';
import { loadDemoSeeds, seedWorld } from '../../seed';
import {
  activateWorldPackById,
  DEMO_PEOPLE,
  type DemoCompanyRow,
} from '../../seed/world';
import { ALPENBLICK_PACK } from '../../seed/world/alpenblick';
import { KIRA_PACK } from '../../seed/world/kira';
import { setDemoStore } from '../../store/current';
import { ids } from '../../store/ids';
import { DemoStore } from '../../store/store';
import { loadDemoDomains } from '..';
import { type EmailSendRow, emailTables, threadMessages } from './model';
import {
  knownContact,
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
  message: { subject: string; bodyText: string; threadDbId?: string },
  to: string = contactEmail
): Promise<string> {
  const linkId = emailTables(store).links.list()[0]!.id;
  const result = await executeDemoGraphql({
    query: SEND,
    variables: {
      input: {
        attempt: { linkId, attemptId },
        message: { draftId, to: [{ email: to }], ...message },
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

function inboundFrom(threadId: string, from: string = contactEmail) {
  return emailTables(store).messages.list(
    (message) =>
      message.threadId === threadId &&
      !message.isSent &&
      message.from?.email === from
  );
}

async function demoJson<T>(
  path: string,
  body?: unknown
): Promise<{ status: number; body: T }> {
  const response = await handleDemoRequest(
    new Request(`https://demo.invalid${path}`, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  );
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : {}) as T };
}

/**
 * A guest books the intro call on the public booking link with an address
 * at the company's domain; the booking route adds her as a new CRM contact.
 */
async function bookAsGuest(name: string, email: string): Promise<void> {
  const base = `/calendar/scheduling/public/${ids.uuid('scheduling-profile:lena')}/${ids.uuid('scheduling-event:intro')}`;
  const zone = 'Europe/Vienna';
  for (let ahead = 1; ahead <= 14; ahead++) {
    const day = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(Date.now() + ahead * 86_400_000));
    const slots = await demoJson<{ slots?: { startsAt: string }[] }>(
      `${base}/slots?date=${day}&timeZone=${encodeURIComponent(zone)}`
    );
    const slot = slots.body.slots?.[0];
    if (!slot) continue;
    const booked = await demoJson(`${base}/book`, {
      name,
      email,
      startsAt: slot.startsAt,
      timeZone: zone,
      requestId: `scripted-test:${email}`,
      answers: {},
    });
    expect(booked.status).toBe(200);
    return;
  }
  throw new Error('no free slot on the booking link');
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

describe('a contact the booking link added', () => {
  const guest = {
    name: 'Lisa Hammerl',
    email: 'l.hammerl@baeckerei-steinbauer.example',
  };

  it('answers mail to a guest the booking route made a CRM contact', async () => {
    expect(knownContact(store, guest.email)).toBeUndefined();
    await bookAsGuest(guest.name, guest.email);
    // The booking route added her to the company's contacts in the store.
    expect(knownContact(store, guest.email)?.contact.name).toBe(guest.name);

    scheduled.length = 0;
    const threadId = await send(
      'ba911111-1111-4211-8111-333333333333',
      'ba933333-3333-4333-8333-555555555555',
      { subject: 'Ihr Kennenlerntermin', bodyText: 'Danke für die Buchung.' },
      guest.email
    );
    await settle();
    const reply = scheduled.find((entry) => entry.delayMs === REPLY_DELAY_MS);
    expect(reply).toBeDefined();
    expect(inboundFrom(threadId, guest.email)).toHaveLength(0);
    await reply?.run();
    const [answer] = inboundFrom(threadId, guest.email);
    expect(answer?.subject).toBe('AW: Ihr Kennenlerntermin');
    expect(answer?.bodyText).toContain(guest.name);

    // The thread shows on her own CRM record, through her address.
    const record = await handleDemoRequest(
      new Request('https://demo.invalid/dss/items/soup/ast', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          limit: 100,
          emailView: 'all',
          eca: [guest.email],
        }),
      })
    );
    expect(record.status).toBe(200);
    expect(await record.text()).toContain(threadId);
    const contact = await handleDemoRequest(
      new Request(
        `https://demo.invalid/dss/crm/contacts/by-email?email=${encodeURIComponent(guest.email)}`
      )
    );
    const found = (await contact.json()) as {
      contact: { email: string; companyId?: string } | null;
    };
    expect(found.contact?.email).toBe(guest.email);
    expect(found.contact?.companyId).toBe(company.id);
  });
});

describe('the example day’s customers', () => {
  const day = new DemoStore('de');

  beforeAll(async () => {
    activateWorldPackById(KIRA_PACK.id);
    setDemoStore(day);
    await day.load({ locale: 'de', version: 1, seed: seedWorld, hooks: [] });
  }, 120_000);

  afterAll(() => {
    activateWorldPackById(ALPENBLICK_PACK.id);
    setDemoStore(store);
  });

  it.each([
    [
      'steinbauer-upgrade',
      () =>
        `Hallo ${DEMO_PEOPLE[0]?.firstName},\n\ndanke für die schnelle Antwort. Ich rufe dich heute noch an`,
    ],
    ['nordlicht-demo', () => 'das hilft uns weiter. Bis Dienstag!'],
  ])(
    'answer in the words of their own thread, once: %s',
    async (key, words) => {
      scheduled.length = 0;
      const threadId = ids.uuid(`email-thread:${key}`);
      const customers = () =>
        threadMessages(day, threadId).filter(
          (message) =>
            !message.isDraft && message.from?.email.includes('.example')
        );
      const draft = threadMessages(day, threadId).find(
        ({ isDraft }) => isDraft
      )!;
      const before = customers().length;
      const mailed: EmailSendRow = {
        id: ids.fresh(),
        linkId: draft.linkId,
        messageId: draft.id,
        threadId,
        status: 'SENT',
        sendTime: null,
        createdAt: draft.createdAt,
        updatedAt: draft.updatedAt,
        restoreBodyHtml: null,
        restoreBodyText: null,
        restoreBodyMacro: null,
      };
      await scriptReply(day, mailed);
      // An offer in it makes no second answer here.
      emailTables(day).messages.update(draft.id, { bodyText: 'Unser Angebot' });
      await scriptReply(day, mailed);
      expect(scheduled).toHaveLength(1);

      await scheduled[0]?.run();
      expect(customers()).toHaveLength(before + 1);
      expect(customers().at(-1)?.bodyText).toContain(words());
    }
  );
});
