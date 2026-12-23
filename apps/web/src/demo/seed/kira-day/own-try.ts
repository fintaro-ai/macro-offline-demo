/**
 * What a tutorial's viewer does alone in the example day, read from the
 * demo's data, and what others in the story answer to it.
 */
import uFuzzy from '@leeoniya/ufuzzy';
import { fold } from '../../handlers/ai-agents-routines-search/shared/corpus';
import { typing } from '../../handlers/channels-calls-notifications/live';
import {
  onViewerPost,
  postMessage,
} from '../../handlers/channels-calls-notifications/messages';
import {
  callAgentUserId,
  mentionedUserIds,
  plainText,
} from '../../handlers/channels-calls-notifications/model';
import { htmlToText, threadMessages } from '../../handlers/email/model';
import {
  type TaskRow,
  tasksTable,
} from '../../handlers/tasks-projects-databases/tasks';
import { scheduleDemoEvent } from '../../runtime/timing';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { DEMO_PACK, type DemoText, demoPerson } from '../world';
import { type Asked, expectedQuestion, expectQuestion } from './expected';
import { DAY_REPLIES } from './replies';
import { dayState } from './state';
import { dayChannelId } from './story';

/** The mail the viewer answers alone, by its key in the mail seed. */
const OWN_MAIL = 'nordlicht-demo';
const TYPES_AFTER_MS = 900;
const ANSWERS_AFTER_MS = 3200;

/** One slip in each word; short words would then be other words. */
const WITH_SLIPS = new uFuzzy({ intraMode: 1 });

const saysOneOf = (question: string, words: readonly string[]) =>
  words.some((word) => WITH_SLIPS.filter([question], word)?.length);

const TRAINING =
  /schul|\bkurs|\btrain|\bteach|\bcourse|\bsession|\bwebinar|\bseminar|\bworkshop/;
const TRAINING_WORDS = ['schulung', 'training', 'einweisung', 'einfuehrung'];

/** A question about the training, passed on to the colleague who prepares it. */
export const ASK_COLLEAGUE: Asked = {
  who: 'colleague',
  fits: (question) =>
    TRAINING.test(question) || saysOneOf(question, TRAINING_WORDS),
  answer: {
    de: 'Ja, die Schulung steht. 60 Minuten, online. Die Unterlagen schicke ich bis Mittwoch.',
    en: 'Yes, the training is ready. 60 minutes, online. I will send the documents by Wednesday.',
  },
};

const WHO_DOES_IT =
  /\b(wer|wem|who)\b.*\b(jetzt|nun|mach|muss|soll|kuemmer|uebern|erledig|tut\b|was\b|now|what|does|do\b|must|should)/;
const WHAT_IS_LEFT =
  /\bdran|\breihe\b|\bzu tun\b|\bto.?dos?\b|\bnaechste|\bgeht.*\bweiter\b|\bwas\b.*\b(offen|fehlt|noch|steht.*an)\b|\bturn\b|\bnext\b|\btasks?\b|\bwhat\b.*\b(open|missing|left)\b/;
const WHOSE_TURN_WORDS = ['aufgabe', 'naechste', 'zustaendig', 'responsible'];

/** After the call: who does what now. */
export const ASK_ASSISTANT: Asked = {
  who: 'assistant',
  fits: (question) =>
    WHO_DOES_IT.test(question) ||
    WHAT_IS_LEFT.test(question) ||
    saysOneOf(question, WHOSE_TURN_WORDS),
  otherwise: {
    de: 'Dazu weiß ich hier nichts. Frag mich zum Beispiel: „Kira, wer ist jetzt dran?“',
    en: 'I know nothing about that here. Ask me, for example: “Kira, whose turn is it now?”',
  },
  answer: {
    de: '**Wer ist jetzt dran?**\n\n- **Frau Steinbauer:** Ansprechpersonen und Filialliste, bis Freitag.\n- **Technik:** drei älteste Tablets, bis Montag.\n- **Betreuung:** Anleitung für die Kaffeemühle.',
    en: '**Whose turn is it?**\n\n- **Ms Steinbauer:** contacts and branch list, by Friday.\n- **Technical team:** three oldest tablets, by Monday.\n- **Customer care:** instructions for the coffee grinder.',
  },
};

let since = '';
/** When the answer came; what the viewer makes of it is later than that. */
let answeredAt: string | undefined;

/** Why the viewer's last question gets no answer: whom or what it asks. */
type Missed = 'person' | 'subject';
let missed: Missed | undefined;

export function ownQuestionMissed(how: Missed): boolean {
  return missed === how;
}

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
  answeredAt = undefined;
  missed = undefined;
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
  const userId = userIdOf(asked.who);
  if (!userId) return;

  const reply = (text: DemoText, isWanted: () => boolean) => {
    scheduleDemoEvent(TYPES_AFTER_MS, () => {
      if (isWanted()) typing(parentId, userId, true, threadId);
    });
    scheduleDemoEvent(ANSWERS_AFTER_MS, () => {
      typing(parentId, userId, false, threadId);
      if (!isWanted()) return;
      if (text === asked.answer) answeredAt = new Date().toISOString();
      postMessage(store, {
        parent: { type: 'channel', id: parentId },
        senderId: userId,
        content: text[store.locale],
        threadId,
        notificationPolicy: 'Silent',
      });
    });
  };

  missed = missedBy(asked, userId, content);
  if (!missed) {
    expectQuestion(undefined);
    reply(asked.answer, () => true);
  } else if (missed === 'subject' && asked.otherwise) {
    // Asked again in the meantime, or on another case: no longer wanted.
    reply(asked.otherwise, () => expectedQuestion() === asked);
  }
});

function missedBy(
  { fits }: Asked,
  userId: string,
  content: string
): Missed | undefined {
  // Named somebody else, the question is theirs.
  const mentioned = mentionedUserIds(content);
  if (mentioned.length > 0 && !mentioned.includes(userId)) return 'person';
  return fits(fold(plainText(content, content.length))) ? undefined : 'subject';
}

/** The task the viewer made of the answer. */
export function ownTask(store: DemoStore): TaskRow | undefined {
  const from = answeredAt;
  if (!from) return undefined;
  const [task] = tasksTable(store).list(({ createdAt }) => createdAt >= from);
  return task;
}

const sentencesOf = (text: string): string[] =>
  text
    .split(/(?<=[.!?:])\s+|\n+/)
    .map((sentence) => sentence.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

/** Neither a word on its way to being one, nor the number before an answer. */
const isWhole = (sentence: string) => /\p{L}.*[.!?]$/u.test(sentence);

/**
 * The reply's own text, as a draft or as it went out since; the composer
 * saves the quoted mail below it.
 */
function ownMailText(store: DemoStore): string {
  const threadId = ids.uuid(`email-thread:${OWN_MAIL}`);
  const mails = threadMessages(store, threadId);
  const reply =
    mails.find(({ isDraft }) => isDraft) ??
    mails.find(({ isSent, sentAt }) => isSent && (sentAt ?? '') >= since);
  const [written = ''] = (reply?.bodyHtml ?? '').split(/<div[^>]*macro_quote/);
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
