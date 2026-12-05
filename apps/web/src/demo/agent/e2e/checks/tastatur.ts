/**
 * The keyboard chapter and its two requests: the show presses every shortcut
 * of the lessons as real key events (a phone only shows them), and the
 * practice request starts "Du bist dran". The practice itself, pressed with
 * Playwright's keyboard, is `../keyboard.ts`.
 */
import type { Page } from 'playwright';
import type { ChapterCheck, CheckGroup, CommandCase } from '../check';
import { route } from '../check';

/** The phone viewport is narrower than any desktop one. */
function isPhone(page: Page): boolean {
  return (page.viewportSize()?.width ?? 1440) < 700;
}

/** What the show must have done, and left behind. */
const showed: ChapterCheck = async (page) => {
  const { lessons, shown } = await page.evaluate(() => {
    const keyboard = window.__MACRO_DEMO__?.agent?.keyboard;
    return { lessons: keyboard?.lessons() ?? [], shown: keyboard?.shown() };
  });
  if (!shown || lessons.length === 0)
    return 'the keyboard test hook is missing';

  const ids = lessons.map((lesson) => lesson.id);
  const explained = ids.filter((id) => !shown.explained.includes(id));
  if (explained.length > 0) return `not shown: ${explained.join(', ')}`;

  if (isPhone(page)) {
    // No keyboard: the keys are shown and said, and nothing is pressed.
    return shown.pressed.length === 0
      ? undefined
      : `a phone pressed ${shown.pressed.join(', ')}`;
  }

  const missed = ids.filter((id) => !shown.pressed.includes(id));
  if (missed.length > 0) return `not pressed: ${missed.join(', ')}`;
  if (shown.pressed.filter((id) => id === 'toggle-navigation').length !== 2) {
    return 'the navigation was not hidden and shown again';
  }

  // Everything the show opened is closed again.
  const left = await page.evaluate(() => ({
    keys: document.querySelector('[data-demo-fx-keys]') !== null,
    hidden:
      document.querySelector('[data-view-sidebar-toggle="expand"]') !== null,
    split: location.hash.includes('/~/'),
  }));
  if (left.keys) return 'the large keys stayed on screen';
  if (left.hidden) return 'the navigation stayed hidden';
  if (left.split) return 'the second pane stayed open';
  return route(page) === '/home' ? undefined : `the route is ${route(page)}`;
};

/** The practice a request starts: its bar asks for a shortcut; then it stops. */
const practising: ChapterCheck = async (page) => {
  try {
    await page.waitForFunction(
      () => window.__MACRO_DEMO__?.agent?.keyboard?.state().active === true,
      undefined,
      { timeout: 20_000 }
    );
    await page
      .locator('[data-demo-keyboard-practice] [data-demo-keys-prompt]')
      .waitFor({ state: 'visible', timeout: 20_000 });
  } catch {
    return 'the practice did not start from the request';
  } finally {
    await page.evaluate(() => window.__MACRO_DEMO__?.agent?.keyboard?.stop());
  }
  await page.waitForTimeout(800);
  const bars = await page.locator('[data-demo-keyboard-practice]').count();
  return bars === 0 ? undefined : 'the practice bar stayed after stopping';
};

const commands: CommandCase[] = [
  {
    command: 'show-shortcuts',
    request: {
      de: 'Zeig mir die Tastenkürzel',
      en: 'Show me the keyboard shortcuts',
    },
    verify: showed,
  },
  {
    command: 'practice-shortcuts',
    touch: false,
    request: { de: 'Shortcuts üben', en: 'Practise keyboard shortcuts' },
    verify: practising,
  },
];

export const checks: CheckGroup = {
  chapters: { tastatur: showed },
  commands,
};
