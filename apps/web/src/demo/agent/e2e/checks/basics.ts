/**
 * The checks of the two reference chapters and the five basic commands: the
 * pattern for the other groups' files in this folder.
 */
import type { Page } from 'playwright';
import {
  type ChapterCheck,
  type CheckGroup,
  type CommandCase,
  gridShows,
  type Locale,
  route,
} from '../check';

const TASK_TITLE: Record<Locale, string> = {
  de: 'Angebot Donautal nachfassen',
  en: 'Follow up on the Donautal offer',
};

const APPLY_BRAND: Record<Locale, (name: string) => string> = {
  de: (name) => `${name} anwenden`,
  en: (name) => `Apply ${name}`,
};

/**
 * The names of the brands the Branding Studio offers to apply: every brand
 * but the one that is applied.
 */
async function brandsToApply(page: Page, locale: Locale): Promise<string[]> {
  const pattern = new RegExp(`^${APPLY_BRAND[locale]('(.+)')}$`);
  const names = await page
    .getByRole('button', { name: pattern })
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label') ?? '')
    );
  return names.map((name) => pattern.exec(name)?.[1] ?? name);
}

const chapters: Record<string, ChapterCheck> = {
  'home-und-aufgabe': async (page, locale) => {
    if (route(page) !== '/tasks') return `the route is ${route(page)}`;
    if (await gridShows(page, TASK_TITLE[locale]))
      return 'the tour submitted a task';
    const draft = await page.evaluate(() => {
      const saved: unknown = JSON.parse(
        localStorage.getItem('task-composer-draft') ?? 'null'
      );
      return saved &&
        typeof saved === 'object' &&
        'title' in saved &&
        typeof saved.title === 'string'
        ? saved.title
        : undefined;
    });
    return draft === TASK_TITLE[locale]
      ? undefined
      : 'the task draft is missing';
  },
  // The chapter ends with the brand it started with: the reset demo's
  // Original Macro, so the studio offers the others and not that one.
  branding: async (page, locale) => {
    if (!route(page).startsWith('/branding-studio')) {
      return `the route is ${route(page)}`;
    }
    const offered = await brandsToApply(page, locale);
    if (offered.length === 0) return 'the studio offers no brand';
    return offered.some((name) => /^Original Macro$/.test(name))
      ? `the brand was not restored (offered: ${offered.join(', ')})`
      : undefined;
  },
};

const commands: CommandCase[] = [
  {
    command: 'show-area',
    request: {
      de: 'Zeig mir die Vertriebspipeline',
      en: 'Show me the sales pipeline',
    },
    verify: async (page) =>
      route(page).startsWith('/companies')
        ? undefined
        : `the route is ${route(page)}`,
  },
  {
    command: 'create-task',
    request: {
      de: 'Lege eine Aufgabe für Sophie an: Angebot nachfassen, fällig Freitag',
      en: 'Create a task for Sophie: follow up on the offer, due Friday',
    },
    verify: async (page, locale) => {
      if (!route(page).startsWith('/tasks'))
        return `the route is ${route(page)}`;
      const title =
        locale === 'de' ? 'Angebot nachfassen' : 'follow up on the offer';
      const field = page
        .getByRole('dialog')
        .getByRole('textbox', { name: 'Title', exact: true });
      if (!(await field.isVisible()) || (await field.textContent()) !== title) {
        return 'the draft was not left open for review';
      }
      return (await gridShows(page, title))
        ? 'the agent submitted a task'
        : undefined;
    },
  },
  {
    command: 'switch-brand',
    // The reset demo shows Original Macro, so the command switches away from it.
    request: {
      de: 'Wechsle die Marke zu Fintaro Brand Kit',
      en: 'Switch the brand to Fintaro Brand Kit',
    },
    verify: async (page, locale) => {
      const offered = await brandsToApply(page, locale);
      if (offered.length === 0) return 'the studio offers no brand';
      return offered.some((name) =>
        /^Fintaro · Brand Kit \(offiziell\)$/.test(name)
      )
        ? 'the official Fintaro kit is not applied'
        : undefined;
    },
  },
  {
    command: 'start-chapter',
    request: {
      de: 'Starte das Kapitel Branding',
      en: 'Start the chapter Branding',
    },
  },
];

export const checks: CheckGroup = { chapters, commands };
