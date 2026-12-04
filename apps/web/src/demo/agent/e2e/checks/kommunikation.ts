/**
 * The checks of the group "kommunikation": the chapters e-mail, kanaele,
 * kalender and ki-assistent, and the commands that reply to mail, post in a
 * channel, create an event and ask the AI.
 */
import type { Page } from 'playwright';
import {
  type ChapterCheck,
  type CheckGroup,
  type CommandCase,
  route,
  shows,
} from '../check';

const OFFER_SUBJECT = /Angebot AB-2026-118|Proposal AB-2026-118/;
const CHANNEL_ANSWER =
  /Sag Donautal für die ersten drei Monate|promise Donautal a named contact/;
const THREAD_ANSWER = /Danke euch beiden|Thanks, you two/;
const EVENT_TITLE = /Angebotsbesprechung Donautal|Offer meeting Donautal/;
const AI_SOURCE = /^(Quelle|Source):/;

/**
 * Whether the week on screen holds an event with this title. The title also
 * stands in the sidebar's upcoming list and in the weeks the grid keeps off
 * screen; only the live grid's day columns are grid cells in the viewport.
 */
async function inWeekGrid(page: Page, title: RegExp): Promise<boolean> {
  const event = page.locator('[role="gridcell"]').getByText(title).first();
  if (!(await event.isVisible().catch(() => false))) return false;
  const box = await event.boundingBox();
  const width = page.viewportSize()?.width ?? 0;
  return !!box && box.x >= 0 && box.x + box.width <= width;
}

const chapters: Record<string, ChapterCheck> = {
  // The sales channel, with the answer posted and the thread answered.
  kanaele: async (page, locale) => {
    if (!route(page).startsWith('/channels/')) {
      return `the route is ${route(page)}`;
    }
    if (!(await shows(page, CHANNEL_ANSWER))) {
      return `the posted message is not shown (${locale})`;
    }
    return (await shows(page, THREAD_ANSWER))
      ? undefined
      : `the thread reply is not shown (${locale})`;
  },
  // The week grid shows the event that was created.
  kalender: async (page, locale) => {
    if (!route(page).startsWith('/calendar')) {
      return `the route is ${route(page)}`;
    }
    return (await inWeekGrid(page, EVENT_TITLE))
      ? undefined
      : `the event is not in the week grid (${locale})`;
  },
  // The assistant's streamed answer, with its source line.
  'ki-assistent': async (page, locale) =>
    (await shows(page, AI_SOURCE))
      ? undefined
      : `the assistant's answer is not shown (${locale})`,
  // The chapter ends under Sent, with the thread it answered.
  'e-mail': async (page, locale) => {
    if (!route(page).startsWith('/mail')) return `the route is ${route(page)}`;
    const shown = await page
      .locator('[role="grid"]')
      .getByText(OFFER_SUBJECT)
      .first()
      .isVisible()
      .catch(() => false);
    return shown ? undefined : `the thread is not listed (${locale})`;
  },
};

const commands: CommandCase[] = [
  {
    command: 'reply-to-mail',
    request: {
      de: 'Antworte auf die Mail von Donautal',
      en: 'Reply to the mail from Donautal',
    },
    touch: false,
    verify: async (page, locale) => {
      if (!route(page).startsWith('/mail'))
        return `the route is ${route(page)}`;
      const listed = await page
        .locator('[role="grid"]')
        .getByText(OFFER_SUBJECT)
        .first()
        .isVisible()
        .catch(() => false);
      return listed ? undefined : `the thread is not under Sent (${locale})`;
    },
  },
  {
    command: 'post-in-channel',
    request: {
      de: 'Schreibe in den Kanal Vertrieb: Die Demo am Dienstag ist bestätigt',
      en: 'Post in channel sales: The demo on Tuesday is confirmed',
    },
    touch: false,
    verify: async (page, locale) =>
      (await shows(
        page,
        /Die Demo am Dienstag ist bestätigt|The demo on Tuesday is confirmed/
      ))
        ? undefined
        : `the message is not in the channel (${locale})`,
  },
  {
    command: 'create-event',
    request: {
      de: 'Lege einen Termin mit Donautal für nächste Woche an',
      en: 'Create an event with Donautal next week',
    },
    touch: false,
    verify: async (page, locale) => {
      if (!route(page).startsWith('/calendar')) {
        return `the route is ${route(page)}`;
      }
      return (await inWeekGrid(page, /^(Besprechung|Meeting) Donautal$/))
        ? undefined
        : `the event is not in the week grid (${locale})`;
    },
  },
  {
    command: 'ask-ai',
    request: {
      de: 'Lass die KI das Jour-fixe-Protokoll zusammenfassen',
      en: 'Ask the AI to summarise the Jour fixe minutes',
    },
    touch: false,
    verify: async (page, locale) =>
      (await shows(page, AI_SOURCE))
        ? undefined
        : `the assistant's answer is not shown (${locale})`,
  },
];

export const checks: CheckGroup = { chapters, commands };
