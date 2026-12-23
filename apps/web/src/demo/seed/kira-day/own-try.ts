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
/** What the second reply may say without a word of the viewer's. */
let knownSentences = new Set<string>();

/** The viewer's own try begins: only what they do from now on counts. */
export function beginOwnTry(store: DemoStore, expects?: Asked): void {
  expectQuestion(expects);
  since = new Date().toISOString();
  const tones = Object.values(DAY_REPLIES[OWN_MAIL].tones[store.locale]);
  knownSentences = new Set([
    ...ownMailSentences(store),
    ...tones.flatMap((copy) => Object.values(copy).flatMap(sentencesOf)),
  ]);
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

/** The draft's own sentences; the composer saves the quoted mail below them. */
function ownMailSentences(store: DemoStore): string[] {
  const threadId = ids.uuid(`email-thread:${OWN_MAIL}`);
  const draft = threadMessages(store, threadId).find(({ isDraft }) => isDraft);
  const [written = ''] = (draft?.bodyHtml ?? '').split(/<div[^>]*macro_quote/);
  return sentencesOf(htmlToText(written));
}

/** The viewer had something of their own added to the second customer's reply, or did it. */
export function ownMailLonger(store: DemoStore): boolean {
  return ownMailSentences(store).some(
    (sentence) => !knownSentences.has(sentence)
  );
}

/** The second customer's reply is on its way. */
export function ownMailSent(store: DemoStore): boolean {
  return dayState(store).sent(OWN_MAIL);
}
