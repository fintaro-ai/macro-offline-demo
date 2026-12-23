/**
 * What the assistant brings to the example day: who waits for an answer,
 * whose answer is missing, and the note on the drafted reply.
 */
import type { DemoText } from '../world';

/** An open mail thread in the For you feed, on either side of the wait. */
export type DaySuggestion = {
  key: string;
  action: 'reply' | 'follow_up';
  from: string;
  title: DemoText;
  summary: DemoText;
  importance: number;
  /** Fragments of the thread's subject, first match wins. */
  thread: string[][];
  /** The thread's key in the mail seed, and which of its messages is the drafted reply. */
  mail: string;
  draft: number;
};

/** The day's customer by its company key (`DEMO_COMPANIES`), and their thread by its key in the mail seed. */
export const DAY_CUSTOMER = 'steinbauer';
export const DAY_CUSTOMER_MAIL = 'steinbauer-upgrade';

export const DAY_SUGGESTIONS: readonly DaySuggestion[] = [
  {
    key: 'reply-steinbauer',
    action: 'reply',
    from: 'Rösterei Steinbauer',
    title: {
      de: 'Rösterei Steinbauer antworten',
      en: 'Reply to Rösterei Steinbauer',
    },
    summary: {
      de: 'Drei Fragen zum Umstieg, Antwort bis Freitag.',
      en: 'Three questions about the move, answer by Friday.',
    },
    importance: 96,
    thread: [['acht filialen'], ['eight branches']],
    mail: DAY_CUSTOMER_MAIL,
    draft: 3,
  },
  {
    key: 'reply-nordlicht',
    action: 'reply',
    from: 'Nordlicht Energie',
    title: {
      de: 'Nordlicht Energie antworten',
      en: 'Reply to Nordlicht Energie',
    },
    summary: {
      de: 'Zwei Fragen vor der Vorführung.',
      en: 'Two questions before the demo.',
    },
    importance: 84,
    thread: [['zwei fragen zur'], ['two questions about']],
    mail: 'nordlicht-demo',
    draft: 1,
  },
  {
    key: 'waiting-talbach',
    action: 'follow_up',
    from: 'Gemeindewerke Talbach',
    title: {
      de: 'Bei den Gemeindewerken Talbach nachfragen',
      en: 'Follow up with Gemeindewerke Talbach',
    },
    summary: {
      de: 'Seit sechs Tagen keine Antwort. Die Nachfrage liegt bereit.',
      en: 'No answer for six days. The follow-up is ready.',
    },
    importance: 63,
    thread: [['kurzes gespräch'], ['short call about']],
    mail: 'sent-talbach-gespraech',
    draft: 1,
  },
];

/** How the viewer has decided about the roastery's start (`state.ts`). */
export type DayStart = 'open' | 'declined' | 'three' | 'all';

/** What the answers about the day's customers follow (`state.ts`). */
export type DayState = {
  start: DayStart;
  /** Whether the reply in a thread, by its key in the mail seed, is on its way. */
  sent: (mail: string) => boolean;
};

/** The start's own line in the note on the draft. */
const START_NOTES: Record<DayStart, DemoText> = {
  open: {
    de: '**Start mit drei Filialen:** offen, das entscheidest du.',
    en: '**Starting with three branches:** open, that is your decision.',
  },
  declined: {
    de: '**Start mit drei Filialen:** nicht zugesagt, so hast du es entschieden.',
    en: '**Starting with three branches:** not promised, that was your decision.',
  },
  three: {
    de: '**Start mit drei Filialen:** beantwortet, du hast es freigegeben.',
    en: '**Starting with three branches:** answered, you approved it.',
  },
  all: {
    de: '**Start mit allen acht Filialen:** beantwortet, du hast es freigegeben.',
    en: '**Starting with all eight branches:** answered, you approved it.',
  },
};

/**
 * The note on the draft in the customer's thread: what is answered, what is
 * open. The technical team's answer goes into the draft along with the
 * viewer's own.
 */
export function dayReplyNote(start: DayStart): DemoText {
  const [tabletsDe, tabletsEn] =
    start === 'open'
      ? ['offen, das weiß die Technik', 'open, the technical team knows']
      : ['beantwortet, von der Technik', 'answered, by the technical team'];
  const { de, en } = START_NOTES[start];
  return {
    de: `1. **Zugang:** beantwortet, Anmeldung mit der Mailadresse.
2. **Tablets:** ${tabletsDe}.
3. ${de}`,
    en: `1. **Access:** answered, sign in with the email address.
2. **Tablets:** ${tabletsEn}.
3. ${en}`,
  };
}

/** Where things stand with a customer, in a few lines. */
export type DayStanding = {
  note: DemoText;
  /** The mail it is about, by fragments of its subject: linked below. */
  thread?: string[][];
};

/** The roastery before the day's call, by what the viewer decided. */
const ROASTERY_STANDINGS: Record<DayStart, DemoText> = {
  open: {
    de: `**Ausgemacht:** alle acht Filialen steigen um.

**Offen:** ob drei Filialen anfangen, das entscheidest du. Die drei ältesten Tablets prüft die Technik bis Montag.

**Noch fragen:** Welche drei Filialen wären das?`,
    en: `**Agreed:** all eight branches are moving.

**Open:** whether three branches start first, that is your decision. The technical team checks the three oldest tablets by Monday.

**Still to ask:** which three branches would that be?`,
  },
  declined: {
    de: `**Ausgemacht:** alle acht Filialen steigen um.

**Offen:** der Start mit drei Filialen. Du hast ihn nicht zugesagt und meldest dich vor Freitag.

**Noch fragen:** Warum möchte die Rösterei klein anfangen?`,
    en: `**Agreed:** all eight branches are moving.

**Open:** the start with three branches. You did not promise it and will get back to them before Friday.

**Still to ask:** why does the roastery want to start small?`,
  },
  three: {
    de: `**Ausgemacht:** Start mit drei Filialen, die anderen fünf danach.

**Offen:** die drei ältesten Tablets. Die Technik prüft bis Montag.

**Noch fragen:** Mit welchen drei Filialen fangen wir an?`,
    en: `**Agreed:** start with three branches, the other five after that.

**Open:** the three oldest tablets. The technical team checks them by Monday.

**Still to ask:** which three branches do we start with?`,
  },
  all: {
    de: `**Ausgemacht:** Start mit allen acht Filialen.

**Offen:** die drei ältesten Tablets. Die Technik prüft bis Montag.

**Noch fragen:** Wer ist in jeder Filiale die Ansprechperson?`,
    en: `**Agreed:** start with all eight branches.

**Open:** the three oldest tablets. The technical team checks them by Monday.

**Still to ask:** who is the contact in each branch?`,
  },
};

function nordlichtNote(answered: boolean): DemoText {
  return answered
    ? {
        de: `**Ausgemacht:** Vorführung am Dienstag um 14:00.

**Offen:** nichts. Beide Antworten an Frau Carstens sind drin.`,
        en: `**Agreed:** a demo on Tuesday at 14:00.

**Open:** nothing. The two questions from Ms Carstens are answered.`,
      }
    : {
        de: `**Ausgemacht:** Vorführung am Dienstag um 14:00.

**Offen:** zwei Fragen von Frau Carstens. Mein Entwurf liegt bereit.`,
        en: `**Agreed:** a demo on Tuesday at 14:00.

**Open:** two questions from Ms Carstens. My draft is ready.`,
      };
}

/** By company key; other customers are answered from the CRM. */
export const DAY_STANDINGS: Readonly<
  Record<string, (state: DayState) => DayStanding>
> = {
  [DAY_CUSTOMER]: ({ start }) => ({ note: ROASTERY_STANDINGS[start] }),
  nordlicht: ({ sent }) => ({
    note: nordlichtNote(sent('nordlicht-demo')),
    thread: [['zwei fragen zur'], ['two questions about']],
  }),
};

/** What the team agreed on the day before, for the morning's answer. */
export const DAY_TEAM_YESTERDAY: DemoText = {
  de: `1. **Betreuung:** Als Erstes kommt die Anleitung für die Kaffeemühle.
2. **Technik:** Jede Filiale bekommt eine Ansprechperson.`,
  en: `1. **Customer care:** The instructions for the coffee grinder come first.
2. **Technical team:** Every branch gets one contact person.`,
};

/** What there is to say without anything to look up, and what one can ask. */
export const DAY_SMALL_TALK = {
  help: {
    de: 'Ich helfe dir bei Mails, Kunden, Aufgaben und Dokumenten.',
    en: 'I help you with mail, customers, tasks and documents.',
  },
  nothing: {
    de: 'Dazu habe ich nichts gefunden.',
    en: 'I found nothing about that.',
  },
  examples: {
    de: `Frag mich zum Beispiel:

- „Wer wartet auf mich?“
- „Was ist bei Nordlicht offen?“
- „Darf das Mahlwerk nass werden?“`,
    en: `Ask me, for example:

- “Who is waiting for me?”
- “What is open with Nordlicht?”
- “May the grinder get wet?”`,
  },
} as const satisfies Record<string, DemoText>;

/** What a branch may ask about the day's guide (`document.ts`). */
export type DayGuideQuestion = {
  /** Gets folded text; the first question that is meant answers. */
  asks: (question: string) => boolean;
  /** The answer, from the words of the guide as they are now. */
  answer: (guide: string) => DemoText;
};

/** Fragments of the guide's name, first match wins. */
export const DAY_GUIDE = [
  ['kaffeemühle reinigen'],
  ['cleaning the coffee grinder'],
];

const GRINDER = /mahlwerk|muehle|grinder/;
const HOW_OFTEN = /wie oft|how often/;
const WATER = /wasser|nass|feucht|wasch|spuel|\bwet\b|damp|water|wash|rins/;
/** The bean container may be rinsed, as the guide itself says. */
const CONTAINER = /behaelter|container/;

/** Anything else about the guide is looked up in it, like in any document. */
export const DAY_GUIDE_QUESTIONS: readonly DayGuideQuestion[] = [
  {
    asks: (question) => GRINDER.test(question) && HOW_OFTEN.test(question),
    answer: (guide) =>
      /jeden Abend|every evening/i.test(guide)
        ? {
            de: 'Jeden Abend. So steht es in der Anleitung.',
            en: 'Every evening. That is what the guide says.',
          }
        : {
            de: 'Einmal pro Woche. So steht es in der Anleitung.',
            en: 'Once a week. That is what the guide says.',
          },
  },
  {
    asks: (question) =>
      GRINDER.test(question) &&
      WATER.test(question) &&
      !CONTAINER.test(question),
    answer: () => ({
      de: 'Nein. Das Mahlwerk nie mit Wasser reinigen, nur mit dem Pinsel.',
      en: 'No. Never clean the grinder itself with water, only with the brush.',
    }),
  },
];
