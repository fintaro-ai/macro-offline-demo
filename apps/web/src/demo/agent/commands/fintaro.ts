/**
 * What the agent does on request as its persona: introduce itself as an AI
 * intern, explain how to train it, repeat a lesson the visitor showed it, and
 * run its three training chapters (offer, inbox, booking). Requests name the
 * persona or its role ("Fintaro", "Kira", "Praktikant", "intern") so they
 * never take over the basic commands. Every title and example names the
 * persona through `{{name}}`.
 */
import type {
  AgentCommand,
  Choice,
  CommandGroup,
  Phrases,
} from '../core/catalogue';
import { type AgentChapter, personaLocale, say, scene } from '../core/script';
import { lessonScript } from '../lessons/replay';
import { loadLessons } from '../lessons/training';
import { personaParams, personaPhrase } from '../persona/persona';
import { FINTARO_OFFER_CHAPTER } from '../scripts/fintaro-angebot';
import { FINTARO_MAIL_CHAPTER } from '../scripts/fintaro-postfach';
import { personaOf } from '../scripts/fintaro-steps';
import { FINTARO_BOOKING_CHAPTER } from '../scripts/fintaro-termin';

/** Who a request addresses: the persona's name or its job title. */
const ADDRESSEE = 'demoAgentCommands.fintaroAddressee';

const INTRODUCE: AgentCommand = {
  id: 'fintaro-introduce',
  titleKey: 'demo.fintaroCommandIntroduce',
  exampleKeys: ['demo.fintaroExampleIntroduce'],
  keywords: ['demoAgentCommands.fintaroIntroduce'],
  params: [],
  touch: true,
  reply: (_params, context) =>
    context.t('demo.fintaroReplyIntroduce', personaParams(personaOf(context))),
  build: (_params, context) => [
    scene(
      'introduce',
      context.t(
        'demo.fintaroCommandIntroduce',
        personaParams(personaOf(context))
      ),
      [
        say(
          personaPhrase(
            personaOf(context),
            'greeting',
            personaLocale(context),
            context.t
          )
        ),
      ]
    ),
  ],
};

const TRAIN: AgentCommand = {
  id: 'fintaro-train',
  titleKey: 'demo.fintaroCommandTrain',
  exampleKeys: ['demo.fintaroExampleTrain'],
  keywords: [ADDRESSEE, 'demoAgentCommands.fintaroTrain'],
  params: [],
  touch: true,
  reply: (_params, context) =>
    context.t('demo.fintaroReplyTrain', { name: personaOf(context).name }),
  build: (_params, context) => [
    scene(
      'train',
      context.t('demo.fintaroCommandTrain', personaParams(personaOf(context))),
      [
        say(
          context.t('demo.fintaroReplyTrain', { name: personaOf(context).name })
        ),
      ]
    ),
  ],
};

const REPLAY: AgentCommand = {
  id: 'fintaro-replay-lesson',
  titleKey: 'demo.fintaroCommandReplay',
  exampleKeys: ['demo.fintaroExampleReplay'],
  keywords: [ADDRESSEE, 'demoAgentCommands.fintaroReplay'],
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
  topic: Phrases,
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
        chapter: context.t(chapter.titleKey, personaParams(personaOf(context))),
      }),
    build: (_params, context) => chapter.build(context),
  };
}

const OFFER = chapterCommand(
  'fintaro-offer',
  FINTARO_OFFER_CHAPTER,
  'demoAgentCommands.fintaroOffer',
  'demo.fintaroCommandOffer',
  'demo.fintaroExampleOffer'
);

const INBOX = chapterCommand(
  'fintaro-inbox',
  FINTARO_MAIL_CHAPTER,
  'demoAgentCommands.fintaroInbox',
  'demo.fintaroCommandInbox',
  'demo.fintaroExampleInbox'
);

const BOOKING = chapterCommand(
  'fintaro-booking',
  FINTARO_BOOKING_CHAPTER,
  'demoAgentCommands.fintaroBooking',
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
