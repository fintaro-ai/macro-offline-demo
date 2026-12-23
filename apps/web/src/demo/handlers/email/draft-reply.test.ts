/**
 * Draft reply without a model: a rewrite keeps the example customer's
 * numbered answers and changes the wording around them, a new reply is saved
 * as a draft to the latest message, and only drafts it wrote carry its footer.
 *
 *   bunx vitest run --project demo src/demo/handlers/email/draft-reply
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { handleDemoRequest } from '../../runtime/router';
import { loadDemoSeeds, seedWorld } from '../../seed';
import {
  DAY_APPROVAL_ANSWER,
  dayApprovalId,
  ownApproval,
  ownApprovalId,
} from '../../seed/kira-day/approval';
import { activateWorldPackById } from '../../seed/world';
import { ALPENBLICK_PACK } from '../../seed/world/alpenblick';
import { KIRA_PACK } from '../../seed/world/kira';
import { setDemoStore } from '../../store/current';
import { ids } from '../../store/ids';
import { DemoStore } from '../../store/store';
import { loadDemoDomains } from '..';
import { answerApproval } from '../channels-calls-notifications/agent-approvals';
import { commsTables } from '../channels-calls-notifications/model';
import { DRAFT_REPLY_MS } from './draft-reply';
import { draftTone, writeReply } from './draft-reply-text';
import { emailTables, threadMessages } from './model';
import { deleteDraft } from './ops';

const waited: number[] = [];
vi.mock('../../runtime/timing', async (actual) => ({
  ...(await actual<typeof import('../../runtime/timing')>()),
  delay: async (ms: number) => {
    waited.push(ms);
  },
}));

type Reply = { outcome?: string; draft_id?: string; text?: string };

const DAY_THREAD = ids.uuid('email-thread:steinbauer-upgrade');
const FORMAL_THREAD = ids.uuid('email-thread:nordlicht-demo');
const network = vi.fn(async () => new Response(null, { status: 599 }));

/** The numbered answers of a text, in order. */
const points = (text: string) =>
  text.split('\n').filter((line) => /^\d+\. /.test(line));

async function ask(
  threadId: string,
  body: { instruction?: string; current_draft?: string } = {}
): Promise<{ status: number; body: Reply }> {
  const response = await handleDemoRequest(
    new Request(
      `https://demo.invalid/email/email/threads/${threadId}/draft-reply`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    )
  );
  return { status: response.status, body: (await response.json()) as Reply };
}

async function origins(threadId: string): Promise<string[]> {
  const response = await handleDemoRequest(
    new Request(
      `https://demo.invalid/email/email/threads/${threadId}/draft-reply/origins`
    )
  );
  const body = (await response.json()) as { origins: { draft_id: string }[] };
  return body.origins.map((origin) => origin.draft_id);
}

beforeAll(async () => {
  vi.stubGlobal('fetch', network);
  activateWorldPackById(KIRA_PACK.id);
  await Promise.all([loadDemoDomains(), loadDemoSeeds()]);
}, 180_000);

afterAll(() => {
  activateWorldPackById(ALPENBLICK_PACK.id);
  vi.unstubAllGlobals();
});

describe.each([
  {
    locale: 'de' as const,
    shorter: 'Bitte kürzer',
    warmer: 'Etwas freundlicher',
    thanks: 'vielen Dank für deine freundliche Nachricht',
    warm: 'Herzliche Grüße',
    kurz: 'kurz zu deinen Fragen:',
    general: 'vielen Dank für die Nachricht zu',
    more: 'Schreib noch, dass wir heute telefonieren.',
    added: 'Wir telefonieren heute.',
    formalWarm:
      'vielen Dank für Ihre freundliche Nachricht. Sehr gern beantworte ich Ihre Fragen:',
    formalShort: 'kurz zu Ihren Fragen:',
    otherThread: /\b(?:du|dir|dein\w*)\b|Gespräch|drei/i,
    all: 'Wir starten mit allen acht Filialen.',
  },
  {
    locale: 'en' as const,
    shorter: 'Shorter, please',
    warmer: 'A bit warmer',
    thanks: 'Thank you so much for your kind message',
    warm: 'Warm regards',
    kurz: 'Briefly, on your questions:',
    general: 'Thank you for your message about',
    more: 'Also say that we will talk today.',
    added: 'We will talk today.',
    formalWarm:
      'Thank you so much for your kind message. I am very happy to answer your questions:',
    formalShort: 'Briefly, on your questions:',
    otherThread: /conversation|three|next steps/i,
    all: 'We start with all eight branches.',
  },
])('Draft reply in the example day ($locale)', (words) => {
  const store = new DemoStore(words.locale);
  const viewer = () => store.session.userId ?? '';
  const drafts = (threadId: string) =>
    threadMessages(store, threadId).filter((message) => message.isDraft);
  let prepared = '';

  beforeAll(async () => {
    setDemoStore(store);
    await store.load({
      locale: words.locale,
      version: 1,
      seed: seedWorld,
      hooks: [],
    });
    prepared = drafts(DAY_THREAD)[0]?.bodyText ?? '';
  }, 120_000);

  it('knows the prepared draft as one of its own', async () => {
    expect(points(prepared)).toHaveLength(3);
    expect(await origins(DAY_THREAD)).toEqual([drafts(DAY_THREAD)[0]?.id]);
  });

  it('writes a shorter and a warmer version around the same three answers', async () => {
    waited.length = 0;
    const before = drafts(DAY_THREAD).map((draft) => draft.updatedAt);
    const short = await ask(DAY_THREAD, {
      instruction: words.shorter,
      current_draft: prepared,
    });
    expect(waited).toContain(DRAFT_REPLY_MS);
    expect(short.body.outcome).toBe('rewritten');
    const shortText = short.body.text ?? '';
    expect(points(shortText)).toEqual(points(prepared));
    expect(shortText).toContain(words.kurz);
    expect(shortText.length).toBeLessThan(prepared.length);
    // Greeting and name stay.
    expect(shortText.split('\n')[0]).toBe(prepared.split('\n')[0]);
    expect(shortText.split('\n').at(-1)).toBe(prepared.split('\n').at(-1));

    const warm = await ask(DAY_THREAD, {
      instruction: words.warmer,
      current_draft: shortText,
    });
    const warmText = warm.body.text ?? '';
    expect(points(warmText)).toEqual(points(prepared));
    expect(warmText).toContain(words.thanks);
    expect(warmText).toContain(words.warm);
    expect(warmText).not.toContain(words.kurz);
    expect(warmText.length).toBeGreaterThan(prepared.length);

    // Asked again, nothing piles up.
    const again = await ask(DAY_THREAD, {
      instruction: words.shorter,
      current_draft: warmText,
    });
    expect(again.body.text).toBe(shortText);
    // The composer saves a rewrite, not the answer.
    expect(drafts(DAY_THREAD).map((draft) => draft.updatedAt)).toEqual(before);
  });

  it('rewrites each prepared mail in its own form of address', async () => {
    const formal = drafts(FORMAL_THREAD)[0]?.bodyText ?? '';
    const rewrite = async (instruction: string, current_draft: string) =>
      (await ask(FORMAL_THREAD, { instruction, current_draft })).body.text ??
      '';

    const warm = await rewrite(words.warmer, formal);
    expect(warm).toContain(words.formalWarm);
    expect(warm).not.toMatch(words.otherThread);
    expect(points(warm)).toEqual(points(formal));

    const short = await rewrite(words.shorter, warm);
    expect(short).toContain(words.formalShort);
    expect(short).not.toContain(words.formalWarm);
    expect(points(short)).toEqual(points(formal));

    // Another wish brings the prepared wording back.
    expect(await rewrite('', short)).toContain(
      formal.split('\n\n').slice(0, 2).join('\n\n')
    );
  });

  it('adds one more point as a sentence and leaves the rest as it is', async () => {
    const { body } = await ask(DAY_THREAD, {
      instruction: words.more,
      current_draft: prepared,
    });
    const paragraphs = prepared.trim().split('\n\n');
    // Above the closing words and the sign-off.
    paragraphs.splice(-2, 0, words.added);
    expect(body.text).toBe(paragraphs.join('\n\n'));

    const { body: short } = await ask(DAY_THREAD, {
      instruction: words.shorter,
      current_draft: body.text,
    });
    expect(short.text).toContain(words.added);
  });

  it('keeps what the person added themselves', async () => {
    const added = 'PS: 0815.';
    const [greeting, ...rest] = prepared.split('\n\n');
    const { body } = await ask(DAY_THREAD, {
      instruction: words.warmer,
      current_draft: [greeting, added, ...rest].join('\n\n'),
    });
    expect(body.text).toContain(added);
    expect(points(body.text ?? '')).toEqual(points(prepared));
  });

  it('answers with the draft that is there instead of a second one', async () => {
    const { body } = await ask(DAY_THREAD);
    expect(body).toEqual({
      outcome: 'existing',
      draft_id: drafts(DAY_THREAD)[0]?.id,
    });
    expect(drafts(DAY_THREAD)).toHaveLength(1);
  });

  it('writes a discarded draft again, with the approved answer', async () => {
    const [seeded] = drafts(DAY_THREAD);
    deleteDraft(store, seeded!.id);
    expect(drafts(DAY_THREAD)).toHaveLength(0);
    answerApproval(store, dayApprovalId(ids), viewer(), 'approved');

    const { body } = await ask(DAY_THREAD, { instruction: '' });
    expect(body.outcome).toBe('created');
    const [draft] = drafts(DAY_THREAD);
    const customer = threadMessages(store, DAY_THREAD).findLast(
      (message) => !message.isDraft
    );
    expect(draft).toMatchObject({
      id: body.draft_id,
      replyingToId: customer?.id,
      isSent: false,
    });
    expect(draft?.to.map(({ email }) => email)).toEqual([
      customer?.from?.email,
    ]);
    expect(points(draft?.bodyText ?? '')).toHaveLength(3);
    expect(draft?.bodyText).toContain(DAY_APPROVAL_ANSWER[words.locale]);
    expect(draft?.bodyText).not.toContain('[');
    expect(draft?.bodyHtml).toContain('<p>1. ');
    expect(await origins(DAY_THREAD)).toEqual([body.draft_id]);
  });

  it('follows a second request’s approval, too', async () => {
    const { agentApprovals } = commsTables(store);
    const first = agentApprovals.get(dayApprovalId(ids))!;
    agentApprovals.upsert(
      ownApproval(
        { ...first, status: 'open', answeredBy: null, answeredAt: null },
        ids,
        (choice) => choice[words.locale]
      )
    );
    answerApproval(store, ownApprovalId(ids), viewer(), 'approved');
    deleteDraft(store, drafts(DAY_THREAD)[0]!.id);

    await ask(DAY_THREAD, { instruction: '' });
    const text = drafts(DAY_THREAD)[0]?.bodyText ?? '';
    expect(text).toContain(words.all);
    expect(text).not.toContain(DAY_APPROVAL_ANSWER[words.locale]);
  });

  it('answers any other mail from its subject, and says nothing more', async () => {
    const thread = emailTables(store)
      .threads.list()
      .find(({ id, ownerId }) => {
        const messages = threadMessages(store, id);
        const last = messages.at(-1);
        return (
          ownerId === viewer() &&
          id !== DAY_THREAD &&
          last?.subject &&
          !last.isDraft &&
          !last.isSent
        );
      })!;
    const subject = threadMessages(store, thread.id).at(-1)?.subject ?? '';
    const { body } = await ask(thread.id, { instruction: '' });
    expect(body.outcome).toBe('created');
    const text = drafts(thread.id)[0]?.bodyText ?? '';
    expect(text).toContain(words.general);
    expect(text).toContain(subject.replace(/^(?:(?:re|aw|wg|fwd?): )+/i, ''));

    const { body: short } = await ask(thread.id, {
      instruction: words.shorter,
      current_draft: text,
    });
    expect((short.text ?? '').length).toBeLessThan(text.length);
  });

  it('writes nothing in a thread that is not the viewer’s own', async () => {
    const { status } = await ask(ids.uuid('email-thread:nowhere'));
    expect(status).toBe(404);
  });

  it('asks nobody outside the page', () => {
    expect(network).not.toHaveBeenCalled();
  });
});

describe('the wording', () => {
  it('reads the tone from the instruction, shorter first', () => {
    expect(draftTone('kürzer bitte')).toBe('shorter');
    expect(draftTone('kurz, aber freundlich')).toBe('shorter');
    expect(draftTone('Make it friendlier')).toBe('warmer');
    expect(draftTone('')).toBe('plain');
  });

  const general = {
    text: '',
    locale: 'de' as const,
    kind: 'mail' as const,
    subject: 'AW: Termin',
    greeting: 'Guten Tag,',
    name: 'Das Team',
  };

  it.each([
    [
      'Schreib, dass Dienstag um 10 Uhr passt.',
      'Ich gebe gern Bescheid, dass Dienstag um 10 Uhr passt.',
    ],
    ['Sag ihnen, dass wir am Freitag anrufen', 'Wir rufen am Freitag an.'],
    ['Teile mit, dass wir kommen können!', 'Wir können kommen.'],
  ])('takes over what the instruction wants said: %s', (instruction, said) => {
    expect(writeReply({ ...general, instruction })).toBe(
      [
        'Guten Tag,',
        'vielen Dank für die Nachricht zu „Termin“.',
        said,
        'Bei Fragen bin ich gern erreichbar.',
        'Freundliche Grüße\nDas Team',
      ].join('\n\n')
    );
  });

  it.each([
    ['Wir freuen uns auf Dienstag', 'Wir freuen uns auf Dienstag.'],
    ['Sag, wir freuen uns!', 'Wir freuen uns!'],
    ['Schreib dazu: Bis Dienstag', 'Bis Dienstag.'],
    ['„Ich rufe kurz an.“', 'Ich rufe kurz an.'],
    ['Say we look forward to it', 'We look forward to it.'],
  ])('takes a given sentence over word for word: %s', (instruction, said) => {
    const text = 'Guten Tag,\n\n1. Ja.\n\nBeste Grüße\nDas Team';
    expect(writeReply({ ...general, instruction, text })).toBe(
      `Guten Tag,\n\n1. Ja.\n\n${said}\n\nBeste Grüße\nDas Team`
    );
  });

  it.each([
    'Ich hätte es gern kurz',
    'Wir wollen es freundlicher',
    'Schreib es netter, bitte',
    'Formuliere das neu',
  ])('never writes a wish for the wording into the mail: %s', (instruction) => {
    const text = 'Guten Tag,\n\n1. Ja.\n\nBeste Grüße\nDas Team';
    const written = writeReply({ ...general, instruction, text });
    expect(written).toContain('1. Ja.');
    expect(written).not.toContain(instruction);
    expect(written).not.toMatch(/bitte/i);
  });

  it('cuts the person’s own paragraphs to their first sentence when shorter', () => {
    const text = writeReply({
      ...general,
      instruction: 'kürzer',
      text: 'Hallo zusammen,\n\ndie Unterlagen sind z. B. ab Montag fertig. Wir schicken sie dann gleich.\n\nLG\nDas Team',
    });
    expect(text).toBe(
      'Hallo zusammen,\n\ndie Unterlagen sind z. B. ab Montag fertig.\n\nBeste Grüße\nDas Team'
    );
  });

  it('leaves out a subject the mail does not have', () => {
    const text = writeReply({ ...general, instruction: '', subject: 'Re: ' });
    expect(text).toContain('vielen Dank für die Nachricht. Ich sehe');
  });
});
