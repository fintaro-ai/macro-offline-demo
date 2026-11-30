import { beforeAll, expect, it } from 'vitest';
import { executeDemoGraphql } from '../../graphql/executor';
import { setDemoStore } from '../../store/current';
import { DemoStore } from '../../store/store';
import { seedWorld } from '../../seed';
import '../../seed/auth';
import '../../seed/email';
import './index';
import { emailTables } from './model';

const store = new DemoStore('de');
const write = (query: string, input: unknown) =>
  executeDemoGraphql({ query, variables: { input } });
const save =
  'mutation($input:SaveEmailDraftInput!){saveEmailDraft(input:$input){draftId draft{id subject draftGeneration} thread{id}}}';
const draftId = 'aa911111-1111-4211-8111-111111111111';
const threadId = 'aa922222-2222-4222-8222-222222222222';
beforeAll(async () => {
  setDemoStore(store);
  await store.load({ locale: 'de', version: 99491, seed: seedWorld, hooks: [] });
});
it('seeds the real German mailbox, opens a thread and returns prepared reader content', async () => {
  const db = emailTables(store);
  expect(db.threads.count()).toBe(18);
  const row = db.threads.list()[0]!;
  const response = await write(
    'query($input:EmailThreadInput!){user{emailThread(input:$input){id messages(offset:0,limit:3){id subject preparedBody(version:1){html sourceLength}}}}}',
    { threadId: row.id }
  );
  expect(response.errors).toBeUndefined();
  const data = response.data as {
    user: {
      emailThread: { messages: { subject: string; preparedBody: { html: string } }[] };
    };
  };
  expect(data.user.emailThread.messages[0]?.preparedBody.html.length).toBeGreaterThan(50);
});
it('replays a local draft, schedules one synthetic send and restores it on cancel', async () => {
  const db = emailTables(store);
  const input = {
    draftId,
    threadDbId: threadId,
    subject: 'Planung',
    bodyText: 'Testnachricht',
    to: [{ email: 'assistenz@alpenblick.example' }],
  };
  expect((await write(save, input)).errors).toBeUndefined();
  expect(
    (await write(save, { ...input, subject: 'Planung morgen' })).errors
  ).toBeUndefined();
  expect(db.messages.count((m) => m.id === draftId)).toBe(1);
  const link = db.messages.get(draftId)!.linkId;
  const attempt = { linkId: link, attemptId: 'aa933333-3333-4333-8333-333333333333' };
  const sendInput = {
    attempt,
    message: { ...input, sendTime: new Date(Date.now() + 3600000).toISOString() },
    attachmentIds: [],
    forwardedAttachmentIds: [],
  };
  const result = await write(
    'mutation($input:SendEmailAttemptInput!){sendEmailAttempt(input:$input){attempt{status} thread{id}}}',
    sendInput
  );
  expect(result.errors).toBeUndefined();
  expect(db.sends.get(attempt.attemptId)?.status).toBe('ACCEPTED');
  const cancel = await write(
    'mutation($input:EmailSendAttemptInput!){cancelEmailSend(input:$input){attempt{status}}}',
    attempt
  );
  expect(cancel.errors).toBeUndefined();
  expect(db.sends.get(attempt.attemptId)?.status).toBe('CANCELLED');
  expect(db.messages.get(draftId)?.scheduledSendStatus).toBeNull();
  expect((await write(save, input)).errors).toBeDefined();
  const generation = db.messages.get(draftId)!.draftGeneration;
  const gone = await write(
    'mutation($input:DeleteEmailDraftInput!){deleteEmailDraft(input:$input){deleted threadDeleted}}',
    { draftId, draftGeneration: generation }
  );
  expect(gone.errors).toBeUndefined();
  expect(db.threads.get(threadId)).toBeUndefined();
});
it('delivers once into the local Sent view when a completed attempt is retried', async () => {
  const db = emailTables(store);
  const message = {
    draftId: 'ca911111-1111-4211-8111-111111111111',
    subject: 'Rückmeldung',
    bodyText: 'Danke',
    to: [{ email: 'assistenz@alpenblick.example' }],
  };
  const attempt = {
    linkId: db.links.list()[0]!.id,
    attemptId: 'ca933333-3333-4333-8333-333333333333',
  };
  const input = { attempt, message, attachmentIds: [], forwardedAttachmentIds: [] };
  const mutation =
    'mutation($input:SendEmailAttemptInput!){sendEmailAttempt(input:$input){attempt{status} thread{id}}}';
  for (let replay = 0; replay < 2; replay++) {
    const sent = await write(mutation, input);
    expect(sent.errors).toBeUndefined();
    expect(sent.data).toMatchObject({
      sendEmailAttempt: { attempt: { status: 'SENT' } },
    });
  }
  const sent = db.messages.get(message.draftId)!;
  expect(db.messages.count((m) => m.id === message.draftId)).toBe(1);
  expect(db.sends.count((s) => s.id === attempt.attemptId)).toBe(1);
  const view = await write(
    'query($input:SoupInput!){user{soup(input:$input){items{... on GraphqlSoupEmailThread{id}}}}}',
    {
      initial: {
        limit: 100,
        emailView: 'SENT',
        filters: { emailFilter: { tree: { literal: { shared: 'EXCLUDE' } } } },
      },
    }
  );
  expect(view.errors).toBeUndefined();
  expect(view.data).toMatchObject({
    user: { soup: { items: expect.arrayContaining([{ id: sent.threadId }]) } },
  });
});
it('serves folder rows, label metadata and a seeded PDF through the actual demo routes', async () => {
  const db = emailTables(store);
  const response = await write(
    'query($input:SoupInput!){user{soup(input:$input){items{__typename ... on GraphqlSoupEmailThread{id pagePreview(page:"inbox"){subject}}}}}}',
    {
      initial: {
        limit: 100,
        emailView: 'INBOX',
        filters: { emailFilter: { tree: { literal: { shared: 'EXCLUDE' } } } },
      },
    }
  );
  expect(response.errors).toBeUndefined();
  const data = response.data as {
    user: { soup: { items: { id: string; pagePreview: { subject: string } }[] } };
  };
  expect(data.user.soup.items.length).toBeGreaterThan(0);
  expect(data.user.soup.items[0]?.pagePreview.subject).toBeTruthy();
  const { handleDemoRequest } = await import('../../runtime/router');
  const api = (path: string) =>
    handleDemoRequest(new Request('https://demo.invalid/email/' + path));
  const labels = await api('email/labels');
  expect(labels.status).toBe(200);
  expect((await labels.json()).labels[0]).toMatchObject({
    type_: 'User',
    provider_label_id: expect.any(String),
  });
  const row = db.messages
    .list()
    .flatMap((m) => m.attachments)
    .find((a) => a.asset?.startsWith('pdf:'))!;
  const attachment = await api('email/attachments/' + row.id);
  expect(attachment.status).toBe(200);
  expect((await attachment.json()).attachment.data_url).toMatch(
    /^data:application\/pdf;base64,JVBER/
  );
  const invitation = db.messages
    .list()
    .flatMap((m) => m.attachments)
    .find((a) => a.asset?.startsWith('ics:'))!;
  const responseIcs = await api('email/attachments/' + invitation.id);
  expect(responseIcs.status).toBe(200);
  const file = (await responseIcs.json()).attachment;
  const ics = atob(file.data_url.split(',')[1]);
  expect(file.size_bytes).toBe(ics.length);
  expect(ics).toContain('BEGIN:VCALENDAR');
  expect(ics).toMatch(/UID:[^\r\n]+@alpenblick\.example/);
  expect(ics).toContain('DTSTART');
});

it('does not expose a synthetic mailbox to a different viewer', async () => {
  const owner = store.session;
  const thread = emailTables(store).threads.list()[0]!;
  store.setSession({ signedIn: true, userId: 'macro|other@alpenblick.example' });
  try {
    const read = await write(
      'query($input:EmailThreadInput!){user{emailThread(input:$input){id}}}',
      { threadId: thread.id }
    );
    expect(read.data).toEqual({ user: { emailThread: null } });
  } finally {
    store.setSession(owner);
  }
});
