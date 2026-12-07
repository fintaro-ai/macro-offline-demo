/**
 * End-to-end check of "Du bist dran": the practice runs in the real page and
 * the keys are pressed with Playwright's keyboard (trusted events, like a
 * person's). One session covers a wrong press, the hint after two, a right
 * press with its real result on screen, a German keyboard's slash (Shift+7),
 * a two-key sequence with a quick retry, skips, the summary and its progress
 * kept locally. A phone has no keyboard: the practice refuses there.
 */
import type { Page } from 'playwright';
import type { DemoViewport } from '../../scripts/smoke';
import type { Locale } from './check';

const WAIT_MS = 20_000;
const PROGRESS_KEY = 'macro-demo:keyboard-practice';
/** The lessons of the practice, in order, with the keys that answer them. */
const FIRST_LESSONS = ['command-menu', 'search', 'create', 'go-home'];

type PracticeState = {
  active: boolean;
  phase: string | undefined;
  lessonId: string | undefined;
  done: number;
  total: number;
  wrong: number;
  matched: number;
  known: string[];
  summary: unknown;
};

async function stateOf(page: Page): Promise<PracticeState | undefined> {
  return page.evaluate(
    () => window.__MACRO_DEMO__?.agent?.keyboard?.state() as PracticeState
  );
}

/** Waits until the practice asks for this lesson and takes presses. */
async function waitForLesson(page: Page, lessonId: string): Promise<void> {
  await page.waitForFunction(
    (id) => {
      const state = window.__MACRO_DEMO__?.agent?.keyboard?.state();
      return state?.lessonId === id && state.phase === 'asking';
    },
    lessonId,
    { timeout: WAIT_MS }
  );
}

function visible(page: Page, selector: string): Promise<boolean> {
  return page
    .locator(selector)
    .first()
    .isVisible()
    .catch(() => false);
}

async function waitVisible(page: Page, selector: string): Promise<void> {
  await page.locator(selector).first().waitFor({
    state: 'visible',
    timeout: WAIT_MS,
  });
}

/** A phone has no hardware keyboard: the practice says no and shows nothing. */
async function phone(page: Page): Promise<string | undefined> {
  const started = await page.evaluate(() =>
    window.__MACRO_DEMO__?.agent?.keyboard?.startPractice()
  );
  if (started !== 'touch') return `a phone started the practice (${started})`;
  const state = await stateOf(page);
  if (state?.active) return 'the practice is active on a phone';
  if (await visible(page, '[data-demo-keyboard-practice]')) {
    return 'the practice bar shows on a phone';
  }
  return undefined;
}

/** Presses, then waits for the page to take the press in. */
async function press(page: Page, keys: string): Promise<void> {
  await page.keyboard.press(keys);
  await page.waitForTimeout(150);
}

/** The hash route on screen, without its query. */
function routeOf(page: Page): Promise<string> {
  return page.evaluate(
    () => location.hash.replace(/^#/, '').split('?')[0] ?? ''
  );
}

/**
 * A slash typed on a German keyboard: Shift+7, which the browser reports as
 * key "/" with Shift held. Playwright's keyboard has a US layout, so the
 * press goes through the DevTools protocol (trusted, like a person's).
 */
async function pressGermanSlash(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const key = {
    key: '/',
    code: 'Digit7',
    windowsVirtualKeyCode: 55,
    modifiers: 8,
  };
  await cdp.send('Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    key: 'Shift',
    code: 'ShiftLeft',
    windowsVirtualKeyCode: 16,
    modifiers: 8,
  });
  await cdp.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    text: '/',
    ...key,
  });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
  await cdp.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Shift',
    code: 'ShiftLeft',
    windowsVirtualKeyCode: 16,
  });
  await cdp.detach();
  await page.waitForTimeout(150);
}

/** The step the check is at, to say where a wait ran out. */
let stage = 'start';

async function desktop(page: Page): Promise<string | undefined> {
  await page.evaluate(() => {
    window.__MACRO_DEMO__?.agent?.keyboard?.forgetProgress();
  });

  const started = await page.evaluate(() =>
    window.__MACRO_DEMO__?.agent?.keyboard?.startPractice({ all: true })
  );
  if (started !== 'started') return `the practice did not start (${started})`;
  await waitForLesson(page, FIRST_LESSONS[0] ?? '');
  await waitVisible(page, '[data-demo-keyboard-practice]');
  await waitVisible(page, '[data-demo-keys-prompt="command-menu"]');

  const first = await stateOf(page);
  if (!first || first.total < 10) return `only ${first?.total} lessons`;
  const progress = await page.locator('[data-demo-keys-progress]').innerText();
  if (progress.trim() !== `1/${first.total}`) return `progress is ${progress}`;

  stage = 'wrong press';
  // A wrong press is named and held back: the app does nothing with it.
  await press(page, 'j');
  await waitVisible(page, '[data-demo-keys-feedback="wrong"]');
  if ((await stateOf(page))?.wrong !== 1)
    return 'a wrong press was not counted';
  if (await visible(page, '[role="dialog"]'))
    return 'a wrong press opened a dialog';

  stage = 'hint';
  // After two wrong presses the answer shows by itself.
  await press(page, 'Control+j');
  await waitVisible(page, '[data-demo-keys-hint]');
  const hint = await page.locator('[data-demo-keys-hint]').innerText();
  if (!/K/i.test(hint)) return `the hint does not show the key: ${hint}`;

  stage = 'right press';
  // The right press goes through: the real command menu opens, and is praised.
  await press(page, 'Control+k');
  await waitVisible(page, '[data-demo-keys-feedback="right"]');
  await waitVisible(page, '[role="dialog"]');
  await waitForLesson(page, 'search');
  if (await visible(page, '[role="dialog"]')) {
    return 'the next lesson started with the command menu still open';
  }

  stage = 'german slash';
  // A German keyboard types "/" with Shift: it counts, and the search opens.
  await pressGermanSlash(page);
  await waitVisible(page, '[data-demo-keys-feedback="right"]');
  await page.waitForFunction(
    () => location.hash.startsWith('#/search'),
    undefined,
    { timeout: WAIT_MS }
  );
  await waitForLesson(page, 'create');

  stage = 'single key';
  // A single key, right at the first press; its dialog is the real one.
  await press(page, 'c');
  await waitVisible(page, '[data-demo-keys-feedback="right"]');
  await waitVisible(page, '[role="dialog"]');
  await waitForLesson(page, 'go-home');

  stage = 'sequence';
  // "Go home" starts away from home, so its result shows.
  const start = await routeOf(page);
  if (!start.startsWith('/tasks')) return `go home starts on ${start}`;
  // A sequence: the first key waits for the second, a wrong one starts over.
  await press(page, 'g');
  await waitVisible(page, '[data-demo-keys-feedback="partial"]');
  if ((await stateOf(page))?.matched !== 1)
    return 'the leader key did not count';
  await press(page, 'x');
  await waitVisible(page, '[data-demo-keys-feedback="wrong"]');
  if ((await stateOf(page))?.matched !== 0)
    return 'a wrong key kept the sequence';
  // A quick retry: the app left its "go to" scope with the wrong key.
  await press(page, 'g');
  await press(page, 'h');
  await waitVisible(page, '[data-demo-keys-feedback="right"]');
  await page.waitForFunction(
    () => location.hash.startsWith('#/home'),
    undefined,
    { timeout: WAIT_MS }
  );

  stage = 'skip the rest';
  // Skip the rest: the summary counts what happened.
  const total = first.total;
  for (;;) {
    const before = await stateOf(page);
    if (!before || before.phase === 'finished') break;
    if (before.phase !== 'asking') {
      await page.waitForTimeout(100);
      continue;
    }
    await page.locator('[data-demo-keys-skip]').click();
    await page.waitForFunction(
      (id) => {
        const state = window.__MACRO_DEMO__?.agent?.keyboard?.state();
        return state?.phase === 'finished' || state?.lessonId !== id;
      },
      before.lessonId,
      { timeout: WAIT_MS }
    );
  }
  await waitVisible(page, '[data-demo-keys-summary]');

  const done = await stateOf(page);
  const summary = done?.summary as
    | { total: number; correct: number; firstTry: number; skipped: number }
    | undefined;
  if (!summary) return 'no summary at the end';
  if (summary.total !== total) return `the summary counts ${summary.total}`;
  if (summary.correct !== 4) return `${summary.correct} right, expected 4`;
  if (summary.firstTry !== 2)
    return `${summary.firstTry} at the first press, expected 2`;
  if (summary.skipped !== total - 4) return `${summary.skipped} skipped`;

  stage = 'progress kept';
  // Only what was right at the first press is kept, and only in this browser.
  const kept = await page.evaluate(
    (key) => localStorage.getItem(key),
    PROGRESS_KEY
  );
  if (!kept || JSON.parse(kept).known?.join() !== 'search,create') {
    return `the progress kept is ${kept}`;
  }

  stage = 'again and stop';
  // Again starts over; Stop leaves nothing on the page.
  await page.locator('[data-demo-keys-again]').click();
  await waitForLesson(page, 'command-menu');
  await page.locator('[data-demo-keys-stop]').click();
  await page.waitForFunction(
    () => document.querySelector('[data-demo-keyboard-practice]') === null,
    undefined,
    { timeout: WAIT_MS }
  );
  if ((await stateOf(page))?.active)
    return 'the practice stayed active after Stop';

  await page.evaluate(() => {
    window.__MACRO_DEMO__?.agent?.keyboard?.forgetProgress();
  });
  return undefined;
}

/** Resolves what is wrong with the practice, or undefined when it works. */
export async function checkKeyboard(
  page: Page,
  _locale: Locale,
  viewport: DemoViewport
): Promise<string | undefined> {
  stage = 'start';
  try {
    return viewport === 'phone' ? await phone(page) : await desktop(page);
  } catch (error) {
    const reason =
      error instanceof Error ? error.message.split('\n')[0] : String(error);
    const state = await stateOf(page).catch(() => undefined);
    const bar = await page
      .locator('[data-demo-keyboard-practice]')
      .innerText()
      .catch(() => '');
    return `${stage}: ${reason} (${JSON.stringify({ ...state, summary: undefined })} ${bar.replace(/\s+/g, ' ')})`;
  } finally {
    await page
      .evaluate(() => window.__MACRO_DEMO__?.agent?.keyboard?.stop())
      .catch(() => undefined);
  }
}
