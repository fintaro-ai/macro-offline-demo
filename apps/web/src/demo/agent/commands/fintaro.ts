/**
 * What the agent does on request as its persona: introduce itself as an AI
 * intern, explain how to train it, repeat a lesson the visitor showed it, and
 * run its three training chapters (offer, inbox, booking). Requests name the
 * persona or its role ("Fintaro", "Praktikant", "intern") so they never take
 * over the basic commands.
 */
import type {
  AgentCommand,
  Choice,
  CommandGroup,
} from '../core/catalogue';
import { type AgentChapter, say, scene } from '../core/script';
import { lessonScript } from '../lessons/replay';
import { loadLessons } from '../lessons/training';
import { personaPhrase } from '../persona/persona';
import { FINTARO_OFFER_CHAPTER } from '../scripts/fintaro-angebot';
import { FINTARO_MAIL_CHAPTER } from '../scripts/fintaro-postfach';
import { personaOf } from '../scripts/fintaro-steps';
import { FINTARO_BOOKING_CHAPTER } from '../scripts/fintaro-termin';

/** Who a request addresses: the persona's name or its job title. */
const ADDRESSEE = ['fintaro', 'praktikant*', 'intern', 'ki praktikant*'];

const INTRODUCE: AgentCommand = {
  id: 'fintaro-introduce',
  titleKey: 'demo.fintaroCommandIntroduce',
  exampleKeys: ['demo.fintaroExampleIntroduce'],
  keywords: [
    [
      'wer bist du',
      'stell dich vor',
      'stellen sie sich vor',
      'wer sind sie',
      'who are you',
      'introduce yourself',
      'what are you',
    ],
  ],
  params: [],
  touch: true,
  reply: (_params, context) => context.t('demo.fintaroReplyIntroduce'),
  build: (_params, context) => [
    scene('introduce', context.t('demo.fintaroCommandIntroduce'), [
      say(
        personaPhrase(
          personaOf(context),
          'greeting',
          context.locale,
          context.t
        )
      ),
    ]),
  ],
};

const TRAIN: AgentCommand = {
  id: 'fintaro-train',
  titleKey: 'demo.fintaroCommandTrain',
  exampleKeys: ['demo.fintaroExampleTrain'],
  keywords: [
    ADDRESSEE,
    [
      'anlern*',
      'beibring*',
      'beizubring*',
      // "Wie bringe ich Fintaro etwas bei?": the verb is split in a question.
      'etwas bei',
      'was bei',
      'aufgabe* bei',
      'train*',
      'teach*',
      'lehr*',
      'vormach*',
      'ausbild*',
    ],
  ],
  params: [],
  touch: true,
  reply: (_params, context) =>
    context.t('demo.fintaroReplyTrain', { name: personaOf(context).name }),
  build: (_params, context) => [
    scene('train', context.t('demo.fintaroCommandTrain'), [
      say(
        context.t('demo.fintaroReplyTrain', { name: personaOf(context).name })
      ),
    ]),
  ],
};

const REPLAY: AgentCommand = {
  id: 'fintaro-replay-lesson',
  titleKey: 'demo.fintaroCommandReplay',
  exampleKeys: ['demo.fintaroExampleReplay'],
  keywords: [
    ADDRESSEE,
    ['wiederhol*', 'repeat*', 'replay*', 'nochmal', 'erneut', 'again'],
  ],
  params: [
    {
      name: 'lesson',
      labelKey: 'demo.fintaroParamLesson',
      kind: 'choice',
      source: 'fintaroLessons',
    },
  ],
  touch: true,
  reply: (params, context) => {
    const lessons = context.world.fintaroLessons ?? [];
    if (lessons.length === 0) {
      return context.t('demo.fintaroReplyNoLesson', {
        name: personaOf(context).name,
      });
    }
    return context.t('demo.fintaroReplyReplay', {
      lesson: context.label('fintaroLessons', params.lesson ?? lessons[0]?.id),
    });
  },
  build: (params, context) => {
    const lessons = loadLessons();
    const lesson =
      lessons.find((entry) => entry.id === params.lesson) ?? lessons[0];
    if (!lesson) {
      return [
        scene('replay', context.t('demo.fintaroCommandReplay'), [
          say(
            context.t('demo.fintaroReplyNoLesson', {
              name: personaOf(context).name,
            })
          ),
        ]),
      ];
    }
    return lessonScript(lesson, context).scenes;
  },
};

/** A command that plays one of Fintaro's training chapters. */
function chapterCommand(
  id: string,
  chapter: AgentChapter,
  topic: readonly string[],
  titleKey: AgentCommand['titleKey'],
  exampleKey: AgentCommand['exampleKeys'][number]
): AgentCommand {
  return {
    id,
    titleKey,
    exampleKeys: [exampleKey],
    keywords: [ADDRESSEE, topic],
    params: [],
    touch: chapter.touch,
    reply: (_params, context) =>
      context.t('demo.fintaroReplyChapter', {
        chapter: context.t(chapter.titleKey),
      }),
    build: (_params, context) => chapter.build(context),
  };
}

const OFFER = chapterCommand(
  'fintaro-offer',
  FINTARO_OFFER_CHAPTER,
  ['angebot*', 'offer*', 'quote*'],
  'demo.fintaroCommandOffer',
  'demo.fintaroExampleOffer'
);

const INBOX = chapterCommand(
  'fintaro-inbox',
  FINTARO_MAIL_CHAPTER,
  ['postfach*', 'posteingang*', 'inbox', 'sortier*', 'aufraeum*', 'tidy', 'sort*'],
  'demo.fintaroCommandInbox',
  'demo.fintaroExampleInbox'
);

const BOOKING = chapterCommand(
  'fintaro-booking',
  FINTARO_BOOKING_CHAPTER,
  ['termin*', 'meeting*', 'buch*', 'book*', 'kalender*', 'calendar*'],
  'demo.fintaroCommandBooking',
  'demo.fintaroExampleBooking'
);

function lessonChoices(): Choice[] {
  return loadLessons().map((lesson) => ({
    id: lesson.id,
    label: lesson.title,
    names: [lesson.title],
  }));
}

export const FINTARO_COMMANDS: CommandGroup = {
  commands: [INTRODUCE, TRAIN, REPLAY, OFFER, INBOX, BOOKING],
  sources: {
    // What the visitor taught the agent, newest first.
    fintaroLessons: lessonChoices,
  },
};
