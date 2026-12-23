/**
 * What the viewer of the tutorial does alone counts by its result in the
 * demo's data, and the story answers it.
 *
 *   bunx vitest run --project demo src/demo/seed/kira-day/own-try.test.ts
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createExample, type Example } from '../../agent/show/practice/example';
import { loadDemoDomains } from '../../handlers';
import { commsTables } from '../../handlers/channels-calls-notifications/model';
import { openRoom } from '../../handlers/documents-editors/sync/rooms';
import {
  emailTables,
  paragraphsHtml,
  threadMessages,
} from '../../handlers/email/model';
import { tasksTable } from '../../handlers/tasks-projects-databases/tasks';
import { handleDemoRequest } from '../../runtime/router';
import { setDemoStore } from '../../store/current';
import { ids } from '../../store/ids';
import { DemoStore } from '../../store/store';
import { loadDemoSeeds, seedWorld } from '..';
import { activateWorldPackById, demoPerson } from '../world';
import { KIRA_PACK } from '../world/kira';
import { tabletsAreChecked } from './own-list';
import {
  ASK_ASSISTANT,
  ASK_COLLEAGUE,
  beginOwnTry,
  ownMailLonger,
  ownMailSent,
  ownQuestionMissed,
  ownTask,
} from './own-try';
import { dayChannelId, endDay, startDay, withFreshMails } from './story';

vi.mock('../../agent/persona/current', async () => {
  const { housePersonaForKit } = await import('../../agent/persona/persona');
  return { bootHousePersona: () => housePersonaForKit('kira') };
});

const store = new DemoStore('de');
const OWN_MAIL = ids.uuid('email-thread:nordlicht-demo');
const DAY_TASK = ids.uuid('tpd:task:steinbauer-start');
let example: Example | undefined;

async function begin(): Promise<Example> {
  const begun = createExample(store);
  example = begun;
  await begun.begin(() => undefined);
  return begun;
}

const channelTexts = () =>
  commsTables(store)
    .messages.list(({ parentId }) => parentId === dayChannelId())
    .map(({ content }) => content);

const ownDraft = () =>
  threadMessages(store, OWN_MAIL).find(({ isDraft }) => isDraft)!;

/** As the composer saves it: with the mail it answers quoted below. */
function saveOwnDraft(text: string): void {
  emailTables(store).messages.update(ownDraft().id, {
    bodyText: text,
    bodyHtml: `${paragraphsHtml(text)}<div class="macro_quote gmail_quote"><blockquote>Zwei Fragen vorab.</blockquote></div>`,
  });
}

/** What the assistant makes of the draft at the viewer's wish. */
async function rewriteOwnDraft(instruction: string): Promise<void> {
  const response = await handleDemoRequest(
    new Request(
      `https://demo.invalid/email/email/threads/${OWN_MAIL}/draft-reply`,
      {
        method: 'POST',
        body: JSON.stringify({
          instruction,
          current_draft: ownDraft().bodyText,
        }),
      }
    )
  );
  const { text } = (await response.json()) as { text: string };
  saveOwnDraft(text);
}

async function postAsViewer(content: string): Promise<void> {
  const response = await handleDemoRequest(
    new Request(`https://demo.invalid/dss/messages/channel/${dayChannelId()}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, attachments: [], mentions: [] }),
    })
  );
  expect(response.ok).toBe(true);
}

beforeAll(async () => {
  activateWorldPackById(KIRA_PACK.id);
  await Promise.all([loadDemoDomains(), loadDemoSeeds()]);
  setDemoStore(store);
  await store.load({ locale: 'de', version: 1, seed: seedWorld, hooks: [] });
}, 180_000);

afterEach(async () => {
  vi.useRealTimers();
  await example?.leave();
  example = undefined;
});

describe('the viewer’s own try', () => {
  it.each([
    ['Wir freuen uns auf Dienstag.', true],
    ['Schreib noch, dass wir uns freuen.', true],
    ['Bitte freundlicher', false],
    ['kürzer', false],
    ['Schreib es bitte noch einmal', false],
  ])('counts a sentence more, not another tone: %s', async (wish, counts) => {
    await begin();
    beginOwnTry(store);
    expect(ownMailLonger(store)).toBe(false);

    await rewriteOwnDraft(wish);
    expect(ownMailLonger(store)).toBe(counts);
    expect(ownMailSent(store)).toBe(false);
  });

  it.each(['kürzer', 'Bitte freundlicher'])(
    'counts a sentence more in another tone, too: %s',
    async (tone) => {
      await begin();
      beginOwnTry(store);
      await rewriteOwnDraft(tone);
      saveOwnDraft(ownDraft().bodyText!.replace('Minuten', 'Minute'));
      expect(ownMailLonger(store)).toBe(false);

      await rewriteOwnDraft('Schreib noch, dass wir uns freuen.');
      expect(ownMailLonger(store)).toBe(true);
    }
  );

  const above = (words: string) => (text: string) =>
    text.replace('\n\nBeste Grüße', `\n\n${words}\n\nBeste Grüße`);
  it.each<[string, (text: string) => string, boolean]>([
    ['a letter gone', (text) => text.replace('Minuten', 'Minute'), false],
    ['a word gone', (text) => text.replace(' für Fragen.', '.'), false],
    ['an answer gone', (text) => text.replace(/\n\n1\.[^\n]+/, ''), false],
    ['the first letter of a sentence', above('W'), false],
    ['a sentence that goes on', above('Wir freuen uns auf'), false],
    ['a full stop', above('Wir freuen uns.'), true],
    ['a question', above('Passt Ihnen das?'), true],
  ])(
    'counts what the viewer writes themselves: %s',
    async (_, edit, counts) => {
      await begin();
      beginOwnTry(store);
      const { bodyText } = ownDraft();
      const edited = edit(bodyText!);
      expect(edited).not.toBe(bodyText);
      saveOwnDraft(edited);
      expect(ownMailLonger(store)).toBe(counts);
    }
  );

  it('finds the sentence in a mail that is gone already, too', async () => {
    await begin();
    beginOwnTry(store);
    const { id, bodyText } = ownDraft();
    const send = () => {
      const now = new Date().toISOString();
      emailTables(store).messages.update(id, {
        isDraft: false,
        isSent: true,
        sentAt: now,
      });
    };
    send();
    expect(ownMailLonger(store)).toBe(false);

    emailTables(store).messages.update(id, { isDraft: true, isSent: false });
    saveOwnDraft(above('Wir freuen uns.')(bodyText!));
    send();
    expect(ownMailLonger(store)).toBe(true);
  });

  const makeTask = (key: string) => {
    const seeded = tasksTable(store).get(DAY_TASK)!;
    const id = ids.uuid(key);
    const createdAt = new Date().toISOString();
    tasksTable(store).upsert({ ...seeded, id, createdAt });
    return id;
  };

  it('counts only a task made of the answer', async () => {
    await begin();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    beginOwnTry(store, ASK_COLLEAGUE);
    makeTask('own-try:before');
    expect(ownTask(store)).toBeUndefined();

    await postAsViewer('Steht die Schulung?');
    await vi.advanceTimersByTimeAsync(5000);
    expect(ownTask(store)).toBeUndefined();
    const made = makeTask('own-try:task');
    expect(ownTask(store)?.id).toBe(made);
  });

  it.each([
    [
      'the colleague',
      ASK_COLLEAGUE,
      'Steht die Schulung?',
      'die Schulung steht',
    ],
    ['the assistant', ASK_ASSISTANT, 'Wer ist dran?', 'Wer ist jetzt dran?'],
  ])('is answered once by %s', async (_, asked, question, answer) => {
    await begin();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    beginOwnTry(store, asked);
    const answers = () =>
      channelTexts().filter((text) => text.includes(answer)).length;

    await postAsViewer(question);
    expect(answers()).toBe(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(answers()).toBe(1);

    await postAsViewer(question);
    await vi.advanceTimersByTimeAsync(5000);
    expect(answers()).toBe(1);
  });

  it.each([
    [ASK_COLLEAGUE, 'steht die schuhlung schon', true],
    [ASK_COLLEAGUE, 'IST DAS TRAINING FERTIG', true],
    [ASK_COLLEAGUE, 'Wann werden die Leute geschult?', true],
    [ASK_COLLEAGUE, 'is the training ready?', true],
    [ASK_COLLEAGUE, 'asdf qwer', false],
    [ASK_COLLEAGUE, 'Wie geht es dir?', false],
    [ASK_ASSISTANT, 'wer is jetz drann', true],
    [ASK_ASSISTANT, 'Wer macht was?', true],
    [ASK_ASSISTANT, 'Was sind die nächsten Schritte?', true],
    [ASK_ASSISTANT, 'Welche Aufgabn gibt es noch?', true],
    [ASK_ASSISTANT, 'Was steht noch an?', true],
    [ASK_ASSISTANT, 'whose turn is it', true],
    [ASK_ASSISTANT, 'asdf qwer', false],
    [ASK_ASSISTANT, 'Wer bist du?', false],
    [ASK_ASSISTANT, 'Danke!', false],
  ])('only what fits is answered: %#', async (asked, question, fits) => {
    await begin();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    beginOwnTry(store, asked);
    await postAsViewer(question);
    await vi.advanceTimersByTimeAsync(5000);
    expect(channelTexts().includes(asked.answer.de)).toBe(fits);
    expect(ownQuestionMissed('subject')).toBe(!fits);
  });

  it('says what to ask instead, and answers that', async () => {
    await begin();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    beginOwnTry(store, ASK_ASSISTANT);
    await postAsViewer('asdf qwer');
    await vi.advanceTimersByTimeAsync(5000);
    expect(channelTexts().at(-1)).toBe(ASK_ASSISTANT.otherwise!.de);

    await postAsViewer('Wer ist jetzt dran?');
    await vi.advanceTimersByTimeAsync(5000);
    expect(channelTexts().at(-1)).toBe(ASK_ASSISTANT.answer.de);
  });

  it('leaves a question alone that names somebody else', async () => {
    await begin();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    beginOwnTry(store, ASK_COLLEAGUE);
    const { userId, name } = demoPerson('technik')!;
    const named = JSON.stringify({ userId, email: '', displayName: name });
    await postAsViewer(
      `<m-user-mention>${named}</m-user-mention> Steht die Schulung?`
    );
    await vi.advanceTimersByTimeAsync(5000);
    expect(channelTexts().join()).not.toContain('die Schulung steht');
    expect(ownQuestionMissed('person')).toBe(true);

    beginOwnTry(store, ASK_COLLEAGUE);
    expect(ownQuestionMissed('person')).toBe(false);
  });

  it.each([
    ['another case begins', () => startDay(store)],
    ['the show is over', endDay],
  ])('is not answered any more once %s', async (_, goesOn) => {
    await begin();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    beginOwnTry(store, ASK_COLLEAGUE);
    await goesOn();
    await postAsViewer('Steht die Schulung?');
    await vi.advanceTimersByTimeAsync(5000);
    expect(channelTexts().join()).not.toContain('die Schulung steht');
    endDay();
  });
});

describe('the list to tick', () => {
  it('has the tablets as its news, until the example goes back', async () => {
    const begun = await begin();
    const room = await openRoom(DAY_TASK, store);
    const text = () => JSON.stringify(room.doc.toJSON());
    const ticks = () =>
      [...text().matchAll(/"checked":(true|false)/g)].map(([, on]) => on);
    const before = text();
    expect(before).toContain('Die Filialliste ist da.');
    const sent = vi.spyOn(room, 'broadcastUpdates');

    await tabletsAreChecked(store);
    expect(text()).toContain('Die drei Tablets sind geprüft.');
    expect(text()).not.toContain('Die Filialliste ist da.');
    expect(ticks()).toEqual(['true', 'true', 'true', 'false', 'false']);
    expect(sent).toHaveBeenCalledOnce();

    await begun.begin(() => undefined);
    expect(text()).toBe(before);
  });
});

describe('the example a tutorial works on', () => {
  it('has its mails to answer, whatever the visitor did with them', async () => {
    const messages = () => threadMessages(store, OWN_MAIL);
    const draft = () => messages().find(({ isDraft }) => isDraft);
    const seeded = draft()!;
    emailTables(store).messages.update(seeded.id, { isDraft: false });
    const visitors = messages();

    const begun = createExample(store, withFreshMails);
    example = begun;
    for (const words of ['erste', 'zweite']) {
      await begun.begin(() => undefined);
      expect(draft()?.bodyText).toBe(seeded.bodyText);
      emailTables(store).messages.update(seeded.id, { bodyText: words });
    }

    await begun.leave();
    expect(messages()).toEqual(visitors);
    emailTables(store).messages.update(seeded.id, { isDraft: true });
  });

  it('begins anew each time and leaves the visitor’s data as it was', async () => {
    const task = tasksTable(store).get(DAY_TASK)!;
    const room = await openRoom(DAY_TASK, store);
    const before = JSON.stringify(room.doc.toJSON());

    const begun = await begin();
    const change = () => {
      tasksTable(store).update(DAY_TASK, { name: 'Von der Übung' });
      room.doc.getMap('own-try').set('ticked', true);
      room.doc.commit();
    };
    change();
    await begun.begin(() => undefined);
    expect(tasksTable(store).get(DAY_TASK)).toEqual(task);
    expect(JSON.stringify(room.doc.getMap('own-try').toJSON())).toBe('{}');

    change();
    await begun.leave();
    expect(tasksTable(store).get(DAY_TASK)).toEqual(task);
    const after = room.doc.toJSON();
    expect(JSON.stringify({ ...after, 'own-try': undefined })).toBe(before);
  });
});
