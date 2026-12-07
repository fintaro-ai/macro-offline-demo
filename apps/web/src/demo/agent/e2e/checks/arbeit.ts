/**
 * The checks of the group "arbeit": the chapters dokumente,
 * projekte-und-board, crm, suche, einstellungen and onboarding, and one
 * request per command of `commands/arbeit.ts`.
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

const COMMENT: Record<Locale, string> = {
  de: 'Bitte bis Freitag Rückmeldung zu dieser Idee, danke!',
  en: 'Please send feedback on this idea by Friday, thanks!',
};

const NOTE: Record<Locale, string> = {
  de: 'Einkauf hat die Rückfragen zum Vertrag geklärt.',
  en: 'Procurement has settled the open contract questions.',
};

const DARK: Record<Locale, RegExp> = {
  de: /^Dunkel$/,
  en: /^Dark$/,
};

/** Whether a radio of the appearance page is selected. */
async function isSelected(page: Page, name: RegExp): Promise<boolean> {
  return page
    .getByRole('radio', { name })
    .first()
    .isChecked()
    .catch(() => false);
}

/** Whether the page has the phone layout, where settings are a sheet. */
function isPhone(page: Page): boolean {
  return (page.viewportSize()?.width ?? 1440) < 600;
}

/** Whether some element showing the text is visible (the first match may be hidden). */
async function someVisible(
  page: Page,
  text: string | RegExp
): Promise<boolean> {
  return (await page.getByText(text).filter({ visible: true }).count()) > 0;
}

const chapters: Record<string, ChapterCheck> = {
  dokumente: async (page, locale) => {
    // A phone opens the document alone (`/md/…`), the desktop in Drive.
    if (!/^(\/drive)?\/md\/.+/.test(route(page))) {
      return `the route is ${route(page)}`;
    }
    return (await someVisible(page, COMMENT[locale]))
      ? undefined
      : 'the comment under the document is missing';
  },
  // The chapter ends on the saved view "Project timeline" of Tasks.
  'projekte-und-board': async (page) => {
    if (!/^\/tasks(\/|$)/.test(route(page))) {
      return `the route is ${route(page)}`;
    }
    if ((await page.locator('[data-gantt-bar]').count()) === 0) {
      return 'the project timeline shows no bars';
    }
    return (await someVisible(page, /Release 4\.3/))
      ? undefined
      : 'the project is not on screen';
  },
  crm: async (page, locale) => {
    if (!/\/company\/[^/]+$/.test(route(page))) {
      return `the route is ${route(page)}`;
    }
    return (await shows(page, NOTE[locale]))
      ? undefined
      : 'the note at the customer is missing';
  },
  suche: async (page) =>
    /(^|\/)md\/.+/.test(route(page))
      ? undefined
      : `the route is ${route(page)}`,
  einstellungen: async (page) => {
    // A phone's settings are a sheet: the chapter closes it at its end.
    if (isPhone(page)) {
      return (await page.getByRole('dialog').count()) === 0
        ? undefined
        : 'a sheet is still open';
    }
    return route(page) === '/settings/appearance'
      ? undefined
      : `the route is ${route(page)}`;
  },
  onboarding: async (page) => {
    if (isPhone(page)) {
      return (await page.getByRole('dialog').count()) === 0
        ? undefined
        : 'a sheet is still open';
    }
    return route(page).startsWith('/settings')
      ? undefined
      : `the route is ${route(page)}`;
  },
};

const commands: CommandCase[] = [
  {
    command: 'open-document',
    request: {
      de: 'Öffne das Dokument Preisliste 2027',
      en: 'Open the document Price list 2027',
    },
    verify: async (page) =>
      /(^|\/)md\/.+/.test(route(page))
        ? undefined
        : `the route is ${route(page)}`,
  },
  {
    command: 'move-deal',
    request: {
      de: 'Schiebe den Deal Donautal auf Verhandlung',
      en: 'Move the deal Donautal to Negotiation',
    },
    touch: false,
    verify: async (page, locale) => {
      if (!/^\/companies\/pipeline\/.+/.test(route(page))) {
        return `the route is ${route(page)}`;
      }
      const stage =
        locale === 'de' ? /^Phase: Verhandlung/ : /^Stage: Negotiation/;
      const moved = await page
        .getByRole('row', { name: /Donautal Logistik/ })
        .getByRole('button', { name: stage })
        .first()
        .isVisible()
        .catch(() => false);
      return moved ? undefined : 'the deal is not in the new stage';
    },
  },
  {
    command: 'search',
    request: {
      de: 'Suche nach Preisliste',
      en: 'Search for price list',
    },
    verify: async (page) => {
      if (route(page) !== '/search') return `the route is ${route(page)}`;
      return (await shows(page, /(Preisliste|Price list) 2027/))
        ? undefined
        : 'the price list is not among the hits';
    },
  },
  {
    command: 'switch-theme',
    request: {
      de: 'Schalte auf den dunklen Modus',
      en: 'Switch to dark mode',
    },
    verify: async (page, locale) => {
      // A phone shows the appearance in the settings sheet, on any route.
      if (!isPhone(page) && route(page) !== '/settings/appearance') {
        return `the route is ${route(page)}`;
      }
      return (await isSelected(page, DARK[locale]))
        ? undefined
        : 'the dark colour scheme is not selected';
    },
  },
];

export const checks: CheckGroup = { chapters, commands };
