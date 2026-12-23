/** The guide the customer needs first; one line of it no longer matches the call. */
import { HOUSE_AI } from '../channels-calls-notifications/channels';
import type { DemoDocSpec } from '../documents-editors/types';

export const DAY_DOCUMENTS: readonly DemoDocSpec[] = [
  {
    key: 'anleitung-kaffeemuehle',
    fileType: 'md',
    name: { de: 'Kaffeemühle reinigen', en: 'Cleaning the coffee grinder' },
    owner: 'betreuung',
    teamAccess: 'edit',
    createdDaysAgo: 1,
    updatedHoursAgo: 1,
    history: [{ person: 'betreuung', hoursAgo: 20 }],
    comments: [
      {
        key: 'wie-oft',
        phrase: { de: 'einmal pro Woche', en: 'once a week' },
        author: HOUSE_AI,
        text: {
          de: 'Hier steht „einmal pro Woche“. Frau Steinbauer sagt „jeden Abend“. Was gilt?',
          en: 'It says “once a week” here. Ms Steinbauer says “every evening”. Which one counts?',
        },
        hoursAgo: 0.1,
      },
    ],
  },
];
