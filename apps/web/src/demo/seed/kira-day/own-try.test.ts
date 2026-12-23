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
import {
  ASK_ASSISTANT,
  ASK_COLLEAGUE,
  beginOwnTry,
  ownMailLonger,
  ownMailSent,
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

    const draft = threadMessages(store, OWN_MAIL).find(
      ({ isDraft }) => isDraft
    )!;
    const response = await handleDemoRequest(
      new Request(
        `https://demo.invalid/email/email/threads/${OWN_MAIL}/draft-reply`,
        {
          method: 'POST',
          body: JSON.stringify({
            instruction: wish,
            current_draft: draft.bodyText,
          }),
        }
      )
    );
    const { text } = (await response.json()) as { text: string };
    // As the composer saves it: with the mail it answers quoted below.
    emailTables(store).messages.update(draft.id, {
      bodyHtml: `${paragraphsHtml(text)}<div class="macro_quote gmail_quote"><blockquote>Zwei Fragen vorab.</blockquote></div>`,
    });
    expect(ownMailLonger(store)).toBe(counts);
    expect(ownMailSent(store)).toBe(false);
  });

  it('counts only a task made since it began', async () => {
    await begin();
    beginOwnTry(store);
    expect(ownTask(store)).toBeUndefined();

    const seeded = tasksTable(store).get(DAY_TASK)!;
    tasksTable(store).upsert({
      ...seeded,
      id: ids.uuid('own-try:task'),
      createdAt: new Date(Date.now() + 1000).toISOString(),
    });
    expect(ownTask(store)?.id).toBe(ids.uuid('own-try:task'));
  });

  it.each([
    ['the colleague', ASK_COLLEAGUE, 'die Schulung steht'],
    ['the assistant', ASK_ASSISTANT, 'Wer ist jetzt dran?'],
  ])('is answered once by %s', async (_, asked, answer) => {
    await begin();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    beginOwnTry(store, asked);
    const answers = () =>
      channelTexts().filter((text) => text.includes(answer)).length;

    await postAsViewer('Steht das schon?');
    expect(answers()).toBe(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(answers()).toBe(1);

    await postAsViewer('Danke!');
    await vi.advanceTimersByTimeAsync(5000);
    expect(answers()).toBe(1);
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
