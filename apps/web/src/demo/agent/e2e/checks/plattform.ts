/**
 * The checks of the group "plattform": the chapters agenten, routinen,
 * datenbanken, team-und-freigaben, benachrichtigungen and demo-welt, and one request per
 * command of `commands/plattform.ts`.
 */
import type { Page } from 'playwright';
import {
  type ChapterCheck,
  type CheckGroup,
  type CommandCase,
  type Locale,
  route,
  shows,
} from '../check';

const ROUTINE_NAME: Record<Locale, string> = {
  de: 'Montagsbericht Vertrieb DACH',
  en: 'Monday sales report DACH',
};

const RESET_TITLE: Record<Locale, string> = {
  de: 'Demo-Daten zurücksetzen?',
  en: 'Reset the demo data?',
};

/**
 * The notice that a document was shared is asserted inside the run (it fades
 * within seconds, before a check after the run could see it); afterwards the
 * Share dialog must be closed.
 */
async function shareDialogClosed(page: Page): Promise<string | undefined> {
  const open = await page
    .getByRole('dialog', { name: /^(Share|Teilen|Freigeben):/ })
    .first()
    .isVisible()
    .catch(() => false);
  return open ? 'the Share dialog is still open' : undefined;
}

const chapters: Record<string, ChapterCheck> = {
  // The new request's answer names the customer in a heading of its own.
  agenten: async (page) => {
    if (!/^\/agents\/.+/.test(route(page)))
      return `the route is ${route(page)}`;
    const answered = await page
      .getByRole('heading', { name: /Hofmann Maschinenbau/ })
      .last()
      .isVisible()
      .catch(() => false);
    return answered ? undefined : 'the answer about the customer is missing';
  },
  routinen: async (page, locale) => {
    if (route(page) !== '/routines') return `the route is ${route(page)}`;
    const listed = await page
      .getByRole('button', { name: ROUTINE_NAME[locale], exact: true })
      .first()
      .isVisible()
      .catch(() => false);
    return listed ? undefined : 'the new routine is not in the list';
  },
  // The last scene ends on the table again, with the new applicant in it.
  datenbanken: async (page) => {
    if (!/\/database\/.+/.test(route(page)))
      return `the route is ${route(page)}`;
    return (await shows(
      page,
      /Katharina Moser|Daniel Kainz|Eva Mittermayr|Philipp Gstrein|Nora Zimmermann/
    ))
      ? undefined
      : 'the new applicant is not in the table';
  },
  'team-und-freigaben': async (page) => {
    if (!/^\/drive\/md\/.+/.test(route(page))) {
      return `the route is ${route(page)}`;
    }
    return shareDialogClosed(page);
  },
  benachrichtigungen: async (page) => {
    if (!/^\/channels\/.+/.test(route(page))) {
      return `the route is ${route(page)}`;
    }
    return (await shows(page, /^(kaffeeküche|coffee-corner)$/))
      ? undefined
      : 'the muted channel is not on screen';
  },
  // The reset was cancelled: no confirmation is left and the world is intact.
  'demo-welt': async (page, locale) =>
    (await shows(page, RESET_TITLE[locale]))
      ? 'the reset confirmation is still open'
      : undefined,
};

const commands: CommandCase[] = [
  {
    command: 'start-agent-request',
    request: {
      de: 'Starte eine Agenten-Anfrage: Wie sieht unsere Pipeline aus?',
      en: 'Start an agent request: What does our pipeline look like?',
    },
    touch: false,
    verify: async (page) => {
      if (!/^\/agents\/.+/.test(route(page))) {
        return `the route is ${route(page)}`;
      }
      return (await shows(page, /Donautal Logistik AG/))
        ? undefined
        : 'the answer about the pipeline is missing';
    },
  },
  {
    command: 'create-routine',
    request: {
      de: 'Lege eine Routine an: Monats-KPIs',
      en: 'Create a routine: Monthly KPIs',
    },
    touch: false,
    verify: async (page) =>
      /^\/routines\/(?!new$).+/.test(route(page))
        ? undefined
        : `the route is ${route(page)}`,
  },
  {
    command: 'share-document',
    request: {
      de: 'Teile das Dokument Q1-2027-OKRs mit dem Kanal vertrieb',
      en: 'Share the document Q1 2027 OKRs with the channel sales',
    },
    touch: false,
    verify: async (page) => {
      if (!/^\/drive\/md\/.+/.test(route(page))) {
        return `the route is ${route(page)}`;
      }
      return shareDialogClosed(page);
    },
  },
  {
    command: 'add-database-row',
    request: {
      de: 'Füge in der Datenbank Bewerbungen eine Zeile hinzu: Anna Berger',
      en: 'Add a row to the database Applications: Anna Berger',
    },
    touch: false,
    verify: async (page) => {
      if (!/\/database\/.+/.test(route(page)))
        return `the route is ${route(page)}`;
      return (await shows(page, 'Anna Berger'))
        ? undefined
        : 'the new row is not in the table';
    },
  },
  {
    command: 'show-notifications',
    request: {
      de: 'Zeig mir meine Benachrichtigungen',
      en: 'Show my notifications',
    },
    touch: false,
    verify: async (page) =>
      route(page).startsWith('/notifications')
        ? undefined
        : `the route is ${route(page)}`,
  },
];

export const checks: CheckGroup = { chapters, commands };
