/** The team's side of the example day: the customer's channel and its tasks. */
import {
  HOUSE_AI,
  type SeedChannel,
} from '../channels-calls-notifications/channels';
import type { TaskSeed } from '../tasks-projects-databases/work';

export const DAY_CHANNEL: SeedChannel = {
  key: 'kunde-steinbauer',
  name: { de: 'kunde-steinbauer', en: 'customer-steinbauer' },
  type: 'private',
  owner: 'betreuung',
  members: ['lena', 'betreuung', 'technik'],
  createdDaysAgo: 12,
  viewedMinutesAgo: 20,
  messages: [
    {
      key: 'st1',
      from: 'betreuung',
      at: 'd-2 16:40',
      text: {
        de: 'Die Rösterei steigt mit allen acht Filialen um. Wir bereiten den Start vor.',
        en: 'The roastery is moving all eight branches. We are preparing the start.',
      },
    },
    {
      key: 'st5',
      from: 'betreuung',
      at: 'd-1 15:20',
      text: {
        de: 'Als Erstes machen wir die Anleitung für die Kaffeemühle.',
        en: 'First we write the instructions for the coffee grinder.',
      },
    },
    {
      key: 'st6',
      from: 'technik',
      at: 'd-1 15:35',
      text: {
        de: 'Passt. Jede Filiale bekommt eine Ansprechperson.',
        en: 'Good. Every branch gets one contact person.',
      },
    },
    {
      key: 'st2',
      from: 'lena',
      at: 'm-95',
      text: {
        de: '{@technik} Läuft der Assistent auch auf den Tablets der Rösterei? Schaust du bitte bis 14 Uhr nach? Danke!',
        en: '{@technik} Does the assistant also run on the roastery’s tablets? Could you check by 2 pm, please? Thanks!',
      },
    },
    {
      key: 'st3',
      from: 'technik',
      at: 'm-40',
      text: {
        de: 'Ja, mit einem aktuellen Browser. Die drei ältesten Geräte prüfen wir bis Montag.',
        en: 'Yes, with an up-to-date browser. We will check the three oldest devices by Monday.',
      },
      reactions: { '👍': ['lena'] },
    },
    {
      // The approval's card follows (`approval.ts`).
      key: 'st4',
      from: HOUSE_AI,
      at: 'm-12',
      text: {
        de: '{@lena} Punkt 2 hat die Technik beantwortet. Für Punkt 3 brauche ich dich.',
        en: '{@lena} The technical team answered point 2. For point 3 I need you.',
      },
    },
  ],
};

/**
 * What was planned before the day begins. None of it is about what a viewer
 * makes a task of in the show or the tutorial (the tablets, the training's
 * documents): the New task dialog would name it as similar.
 */
export const DAY_TASKS: readonly TaskSeed[] = [
  {
    key: 'steinbauer-zugang',
    t: {
      de: 'Rösterei Steinbauer: Kurze Anleitung für die Anmeldung schreiben',
      en: 'Rösterei Steinbauer: write short sign-in instructions',
    },
    s: 'p',
    p: 'h',
    a: ['betreuung'],
    by: 'lena',
    due: 0,
    tags: ['kunde'],
    companies: ['steinbauer'],
    age: 0,
    md: {
      de: '## Ziel\n\nEine halbe Seite, die mit der Antwort an die Kundin mitgeht.\n\n- [x] Anmeldung mit der Mailadresse, Schritt für Schritt\n- [ ] Von jemandem lesen lassen, der sich zum ersten Mal anmeldet',
      en: '## Goal\n\nHalf a page that goes along with the answer to the customer.\n\n- [x] Signing in with the email address, step by step\n- [ ] Have it read by someone who signs in for the first time',
    },
  },
  {
    key: 'steinbauer-schulung',
    t: {
      de: 'Rösterei Steinbauer: Termin für die Schulung abstimmen',
      en: 'Rösterei Steinbauer: agree on a date for the training',
    },
    s: 'b',
    p: 'm',
    a: ['betreuung'],
    by: 'lena',
    due: 7,
    tags: ['kunde'],
    companies: ['steinbauer'],
    age: 2,
  },
  {
    key: 'steinbauer-start',
    t: {
      de: 'Rösterei Steinbauer: Start vorbereiten',
      en: 'Rösterei Steinbauer: prepare the start',
    },
    s: 'p',
    p: 'm',
    a: ['betreuung'],
    by: 'lena',
    due: 5,
    tags: ['kunde'],
    companies: ['steinbauer'],
    age: 0,
    md: {
      de: '## Was wir für den Start brauchen\n\n- [x] Was Kira darf und was nicht · mit Frau Steinbauer festgelegt\n- [x] Anleitung für die Kaffeemühle · Betreuung\n- [ ] Filialliste · Frau Steinbauer, bis Freitag\n- [ ] Drei älteste Tablets prüfen · Technik, bis Montag\n- [ ] Ansprechperson je Filiale · Frau Steinbauer, bis Freitag\n\n**Neu:** Die Filialliste ist da.',
      en: '## What we need for the start\n\n- [x] What Kira may do and what not · agreed with Ms Steinbauer\n- [x] Instructions for the coffee grinder · Customer care\n- [ ] Branch list · Ms Steinbauer, by Friday\n- [ ] Check the three oldest tablets · Technical team, by Monday\n- [ ] Contact for each branch · Ms Steinbauer, by Friday\n\n**New:** The branch list is here.',
    },
  },
];
