/**
 * What a group of chapters and commands adds to the end-to-end check
 * (`agent-e2e.ts`): what each chapter must leave on screen, and one request
 * per command with its result. One file per group in `checks/`; the check
 * loads every file there, so adding one needs no other edit.
 */
import type { Page } from 'playwright';

export type Locale = 'de' | 'en';

/** Resolves what is wrong with the result on screen, or undefined when it is right. */
export type ChapterCheck = (
  page: Page,
  locale: Locale
) => Promise<string | undefined>;

/** One request for a command, and the result it must leave on screen. */
export type CommandCase = {
  /** The id of the command the request must select. */
  command: string;
  request: Record<Locale, string>;
  /** False leaves the case out on phones (a command with `touch: false`). */
  touch?: boolean;
  verify?: ChapterCheck;
};

export type CheckGroup = {
  /** By chapter id. */
  chapters?: Readonly<Record<string, ChapterCheck>>;
  commands?: readonly CommandCase[];
};

/** The hash route on screen, without its query: `/tasks`. */
export function route(page: Page): string {
  return new URL(page.url()).hash.replace(/^#/, '').split('?')[0] ?? '';
}

/** Whether the text shows somewhere on the page. */
export async function shows(
  page: Page,
  text: string | RegExp
): Promise<boolean> {
  return page
    .getByText(text)
    .first()
    .isVisible()
    .catch(() => false);
}

/** Whether the list on screen (a grid) shows the text. */
export async function gridShows(page: Page, text: string): Promise<boolean> {
  return page
    .locator('[role="grid"]')
    .getByText(text)
    .first()
    .isVisible()
    .catch(() => false);
}
