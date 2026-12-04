/**
 * The checks of the group "fintaro": the three training chapters of the AI
 * intern (offer, inbox, booking) and the requests that address it. The
 * training flow itself (show a task, repeat it) runs in `fintaro-training.ts`.
 */
import {
  type ChapterCheck,
  type CheckGroup,
  type CommandCase,
  type Locale,
  route,
  shows,
} from '../check';

/** The thread of the customer the offer goes to (the seed's tender), in both worlds. */
const OFFER_SUBJECT = /SWF-2026-031/;

const MEETING: Record<Locale, RegExp> = {
  de: /Präsentation .*Feldkirch/,
  en: /Presentation .*Feldkirch/,
};

const chapters: Record<string, ChapterCheck> = {
  // Ends under Sent with the thread the offer was written in.
  'fintaro-angebot': async (page) => {
    if (!route(page).startsWith('/mail')) return `the route is ${route(page)}`;
    const listed = await page
      .locator('[role="grid"]')
      .getByText(OFFER_SUBJECT)
      .first()
      .isVisible()
      .catch(() => false);
    return listed ? undefined : 'the offer thread is not listed under Sent';
  },
  // Ends in the inbox; routine mail was put away or none was left.
  'fintaro-postfach': async (page) =>
    route(page).startsWith('/mail') ? undefined : `the route is ${route(page)}`,
  // Ends in the calendar with the meeting it booked, when its hour is in view.
  'fintaro-termin': async (page, locale) => {
    if (!route(page).startsWith('/calendar')) {
      return `the route is ${route(page)}`;
    }
    return (await shows(page, MEETING[locale]))
      ? undefined
      : 'the booked meeting is not on the calendar';
  },
};

const commands: CommandCase[] = [
  {
    command: 'fintaro-introduce',
    request: { de: 'Wer sind Sie?', en: 'Who are you?' },
    verify: async (page) =>
      (await page
        .locator('[data-demo-agent-bubble]')
        .getByText(/KI|AI/)
        .first()
        .isVisible()
        .catch(() => false))
        ? undefined
        : 'the agent did not say that it is an AI',
  },
  {
    command: 'fintaro-train',
    request: {
      de: 'Wie bringe ich Fintaro etwas bei?',
      en: 'How do I train Fintaro?',
    },
  },
  {
    command: 'fintaro-replay-lesson',
    request: {
      de: 'Fintaro, wiederholen Sie das nochmal',
      en: 'Fintaro, repeat what I showed you',
    },
  },
  {
    command: 'fintaro-inbox',
    request: {
      de: 'Fintaro, sortieren Sie das Postfach',
      en: 'Fintaro, tidy my inbox',
    },
    verify: async (page) =>
      route(page).startsWith('/mail')
        ? undefined
        : `the route is ${route(page)}`,
  },
];

export const checks: CheckGroup = { chapters, commands };
