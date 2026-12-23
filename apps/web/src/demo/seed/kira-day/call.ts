/** The customer's phone call in the afternoon: what was agreed, and by whom. */
import type { DialpadCallSpec } from '../channels-calls-notifications/dialpad';
import type { DemoText } from '../world';

/** The day's call and what its page says beside the record (`call-page.ts`). */
export type DayCall = Omit<DialpadCallSpec, 'caller'> & {
  /** Everyone in the call agreed to the written record. */
  agreedToRecord: boolean;
};

/** Stands in for the call of the same key: its id and caller stay. */
export const DAY_CALL: DayCall = {
  key: 'steinbauer-filialen',
  at: 'm-10',
  minutes: 6,
  direction: 'inbound',
  withoutRoute: true,
  unlisted: true,
  agreedToRecord: true,
  lines: [
    // The record starts with the question whether there may be one.
    [
      'me',
      'Darf das Gespräch mitgeschrieben werden?',
      'May this call be written down?',
    ],
    ['caller', 'Ja, gern.', 'Yes, of course.'],
    [
      'caller',
      'Danke für deine Antwort, so machen wir es.',
      'Thank you for your answer, that is how we will do it.',
    ],
    [
      'me',
      'Schön! Mit welchen drei Filialen fangen wir an?',
      'Great! Which three branches do we start with?',
    ],
    ['caller', 'Mit Nord, Mitte und Süd.', 'With North, Centre and South.'],
    [
      'me',
      'Gut. Die Anleitung für die Kaffeemühle ist fast fertig.',
      'Good. The instructions for the coffee grinder are almost ready.',
    ],
    [
      'caller',
      'Sehr gut, die brauchen wir zuerst. Die Mühle reinigen wir jeden Abend.',
      'Very good, we need those first. We clean it every evening.',
    ],
    [
      'me',
      'Und wer ist in jeder Filiale die Ansprechperson?',
      'And who is the contact in each branch?',
    ],
    [
      'caller',
      'Das kläre ich bis Freitag, dann bekommst du auch die Filialliste.',
      'I will find that out by Friday, and send you the branch list then, too.',
    ],
  ],
  recap: {
    de: 'Start mit den drei Filialen Nord, Mitte und Süd. Filialliste und Ansprechpersonen schickt die Kundin bis Freitag.',
    en: 'Start with the three branches North, Centre and South. The customer sends the branch list and the contacts by Friday.',
  },
  actions: [
    {
      de: 'Filialliste schicken · Frau Steinbauer, bis Freitag',
      en: 'Send the branch list · Ms Steinbauer, by Friday',
    },
    {
      de: 'Anleitung für die Kaffeemühle fertig machen · Betreuung',
      en: 'Finish the instructions for the coffee grinder · Customer care',
    },
    {
      de: 'Ansprechperson je Filiale nennen · Frau Steinbauer, bis Freitag',
      en: 'Name a contact for each branch · Ms Steinbauer, by Friday',
    },
  ],
};

/** What the house AI says about it in the channel, once the call was held. */
export const DAY_CALL_SUMMARY: DemoText = {
  de: '**Anruf mit der Rösterei**\n\n- **Ausgemacht:** Start mit Nord, Mitte und Süd.\n- **Frau Steinbauer:** schickt bis Freitag die Filialliste und nennt die Ansprechpersonen.\n- **Betreuung:** macht die Anleitung für die Kaffeemühle fertig.',
  en: '**Call with the roastery**\n\n- **Agreed:** start with North, Centre and South.\n- **Ms Steinbauer:** sends the branch list and names the contacts by Friday.\n- **Customer care:** finishes the instructions for the coffee grinder.',
};
