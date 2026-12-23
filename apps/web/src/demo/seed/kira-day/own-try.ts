/**
 * What a tutorial's viewer does alone in the example day, read from the
 * demo's data, and what others in the story answer to it.
 */

import { typing } from '../../handlers/channels-calls-notifications/live';
import {
  onViewerPost,
  postMessage,
} from '../../handlers/channels-calls-notifications/messages';
import {
  callAgentUserId,
  mentionedUserIds,
} from '../../handlers/channels-calls-notifications/model';
import { htmlToText, threadMessages } from '../../handlers/email/model';
import {
  type TaskRow,
  tasksTable,
} from '../../handlers/tasks-projects-databases/tasks';
import { scheduleDemoEvent } from '../../runtime/timing';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { DEMO_PACK, demoPerson } from '../world';
import { type Asked, expectedQuestion, expectQuestion } from './expected';
import { DAY_REPLIES } from './replies';
import { dayState } from './state';
import { dayChannelId } from './story';

/** The mail the viewer answers alone, by its key in the mail seed. */
const OWN_MAIL = 'nordlicht-demo';
const TYPES_AFTER_MS = 900;
const ANSWERS_AFTER_MS = 3200;

/** A question about the training, passed on to the colleague who prepares it. */
export const ASK_COLLEAGUE: Asked = {
  who: 'colleague',
  answer: {
    de: 'Ja, die Schulung steht. 60 Minuten, online. Die Unterlagen schicke ich bis Mittwoch.',
    en: 'Yes, the training is ready. 60 minutes, online. I will send the documents by Wednesday.',
  },
};

/** After the call: who does what now. */
export const ASK_ASSISTANT: Asked = {
  who: 'assistant',
  answer: {
    de: '**Wer ist jetzt dran?**\n\n- **Frau Steinbauer:** Ansprechpersonen und Filialliste, bis Freitag.\n- **Technik:** drei älteste Tablets, bis Montag.\n- **Betreuung:** Anleitung für die Kaffeemühle.',
    en: '**Whose turn is it?**\n\n- **Ms Steinbauer:** contacts and branch list, by Friday.\n- **Technical team:** three oldest tablets, by Monday.\n- **Customer care:** instructions for the coffee grinder.',
  },
};

let since = '';

/** The second reply in one tone, without a word of the viewer's. */
type OwnMail = {
  sentences: readonly string[];
  /** What only this tone begins with. */
  opening: readonly string[];
};

/** As it was written, then in each tone the viewer may ask for. */
let ownMails: readonly OwnMail[] = [];

/** The viewer's own try begins: only what they do from now on counts. */
export function beginOwnTry(store: DemoStore, expects?: Asked): void {
  expectQuestion(expects);
  since = new Date().toISOString();
  const written = ownMailText(store);
  // Another tone changes the words around the numbered answers.
  const answers = written.split('\n').filter((line) => /^\d+[.)]\s/.test(line));
  const tones = Object.values(DAY_REPLIES[OWN_MAIL].tones[store.locale]);
  ownMails = [
    { sentences: sentencesOf(written), opening: [] },
    ...tones.map(({ opening, closing, signOff }) => ({
      sentences: [opening, ...answers, closing, signOff].flatMap(sentencesOf),
      opening: sentencesOf(opening),
    })),
  ];
}

function userIdOf(who: Asked['who']): string | undefined {
  if (who === 'colleague') return demoPerson('betreuung')?.userId;
  const personaId = DEMO_PACK.houseAi?.personaId;
  return personaId && callAgentUserId(personaId);
}

onViewerPost((store, { parentId, content, threadId }) => {
  const asked = expectedQuestion();
  if (!asked || parentId !== dayChannelId()) return;
  const { who, answer } = asked;
  const userId = userIdOf(who);
  if (!userId) return;
  // Named somebody else, the question is theirs.
  const mentioned = mentionedUserIds(content);
  if (mentioned.length > 0 && !mentioned.includes(userId)) return;
  expectQuestion(undefined);
  scheduleDemoEvent(TYPES_AFTER_MS, () =>
    typing(parentId, userId, true, threadId)
  );
  scheduleDemoEvent(ANSWERS_AFTER_MS, () => {
    typing(parentId, userId, false, threadId);
    postMessage(store, {
      parent: { type: 'channel', id: parentId },
      senderId: userId,
      content: answer[store.locale],
      threadId,
      notificationPolicy: 'Silent',
    });
  });
});

/** The task the viewer made. */
export function ownTask(store: DemoStore): TaskRow | undefined {
  const [task] = tasksTable(store).list(({ createdAt }) => createdAt >= since);
  return task;
}

const sentencesOf = (text: string): string[] =>
  text
    .split(/(?<=[.!?:])\s+|\n+/)
    .map((sentence) => sentence.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

/** Neither a word on its way to being one, nor the number before an answer. */
const isWhole = (sentence: string) => /\p{L}.*[.!?]$/u.test(sentence);

/** The draft's own text; the composer saves the quoted mail below it. */
function ownMailText(store: DemoStore): string {
  const threadId = ids.uuid(`email-thread:${OWN_MAIL}`);
  const draft = threadMessages(store, threadId).find(({ isDraft }) => isDraft);
  const [written = ''] = (draft?.bodyHtml ?? '').split(/<div[^>]*macro_quote/);
  return htmlToText(written);
}

/**
 * The second customer's reply has a sentence more than before, and a new one:
 * the viewer had it added, or wrote it. A word changed is no sentence more,
 * and neither is another tone, which has a number of sentences of its own.
 */
export function ownMailLonger(store: DemoStore): boolean {
  const sentences = sentencesOf(ownMailText(store));
  const [asWritten, ...inTones] = ownMails;
  const before =
    inTones.find(({ opening }) =>
      opening.some((sentence) => sentences.includes(sentence))
    ) ?? asWritten;
  if (!before) return false;

  const known = new Set(ownMails.flatMap((mail) => mail.sentences));
  const whole = sentences.filter(isWhole);
  return (
    whole.length > before.sentences.filter(isWhole).length &&
    whole.some((sentence) => !known.has(sentence))
  );
}

/** The second customer's reply is on its way. */
export function ownMailSent(store: DemoStore): boolean {
  return dayState(store).sent(OWN_MAIL);
}
