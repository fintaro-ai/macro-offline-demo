/**
 * The agent's own interface, used like a visitor would: the panel opened
 * from the demo controls, a request typed into it, a chapter started from
 * it, and the controls of the run (pause, continue, next, speed, taking
 * over, stop, close).
 */
import type { Page } from 'playwright';
import type { DemoViewport } from '../../scripts/smoke';
import type { Locale } from './check';

type Labels = Record<Locale, string>;

const OPEN_DEMO_CONTROLS: Labels = {
  de: 'Demo-Steuerung öffnen',
  en: 'Open the demo controls',
};
const MORE_VIEWS: Labels = { de: 'Weitere Ansichten', en: 'More views' };
const LIVE_AGENT: Labels = { de: 'Live-Agent', en: 'Live agent' };
const PAUSE: Labels = { de: 'Pause', en: 'Pause' };
const RESUME: Labels = { de: 'Fortsetzen', en: 'Continue' };
const NEXT: Labels = { de: 'Nächster Schritt', en: 'Next step' };
const STOP: Labels = { de: 'Live-Agenten stoppen', en: 'Stop the live agent' };
const CLOSE: Labels = { de: 'Schließen', en: 'Close' };
const UNKNOWN_REQUEST: Labels = {
  de: 'Bitte einen Kaffee kochen',
  en: 'Please make a coffee',
};

const PANEL = '[data-demo-agent-panel]';
const CONTROLS = '[data-demo-agent-controls]';
const CURSOR = '[data-demo-agent-cursor]';
const WAIT_MS = 20_000;

type RunView = { status?: string; sceneIndex?: number; speed?: number };

async function runView(page: Page): Promise<RunView> {
  return page.evaluate(() => {
    const state = window.__MACRO_DEMO__?.agent?.state();
    return {
      status: state?.run?.status,
      sceneIndex: state?.run?.sceneIndex,
      speed: state?.speed,
    };
  });
}

async function waitForStatus(page: Page, status: string): Promise<void> {
  await page
    .locator(`[data-demo-agent-controls="${status}"]`)
    .waitFor({ state: 'visible', timeout: WAIT_MS });
}

async function openPanel(
  page: Page,
  locale: Locale,
  viewport: DemoViewport
): Promise<void> {
  if (viewport === 'phone') {
    await page.getByRole('button', { name: MORE_VIEWS[locale] }).click();
    await page.locator('[data-demo-more-agent]').click();
  } else {
    await page
      .getByRole('button', { name: OPEN_DEMO_CONTROLS[locale] })
      .click();
    await page
      .getByRole('button', { name: LIVE_AGENT[locale] })
      .first()
      .click();
  }
  await page.locator(PANEL).waitFor({ state: 'visible', timeout: WAIT_MS });
}

/** A real input outside the agent's interface: the visitor takes over. */
async function takeOver(page: Page, viewport: DemoViewport): Promise<void> {
  if (viewport === 'phone') {
    await page.keyboard.press('F8');
    return;
  }
  await page.mouse.move(700, 450);
  await page.mouse.wheel(0, 40);
}

/** Resolves what is wrong with the interface, or undefined when it works. */
export async function checkInterface(
  page: Page,
  locale: Locale,
  viewport: DemoViewport
): Promise<string | undefined> {
  const controls = page.locator(CONTROLS);
  const button = (label: Labels) =>
    controls.getByRole('button', { name: label[locale], exact: true });

  await openPanel(page, locale, viewport);
  const panel = page.locator(PANEL);

  // A request nobody understands is answered in the panel, with suggestions.
  await panel.locator('input').fill(UNKNOWN_REQUEST[locale]);
  await panel.locator('input').press('Enter');
  const transcript = panel.locator('[data-demo-agent-transcript] li');
  await transcript.nth(1).waitFor({ state: 'visible', timeout: WAIT_MS });
  if ((await transcript.count()) < 2) return 'the panel shows no answer';

  // The first chapter, started from the panel at reading speed.
  await panel.locator('ul li button').first().click();
  await panel.waitFor({ state: 'hidden', timeout: WAIT_MS });
  await waitForStatus(page, 'running');
  await page.locator(CURSOR).waitFor({ state: 'visible', timeout: WAIT_MS });

  await button(PAUSE).click();
  await waitForStatus(page, 'paused');
  await button(RESUME).click();
  await waitForStatus(page, 'running');

  await controls.getByText('2×', { exact: true }).click();
  if ((await runView(page)).speed !== 2) return 'the speed did not change';

  const before = (await runView(page)).sceneIndex ?? 0;
  await button(NEXT).click();
  await page.waitForFunction(
    (index) =>
      (window.__MACRO_DEMO__?.agent?.state().run?.sceneIndex ?? 0) > index,
    before,
    { timeout: WAIT_MS }
  );
  await waitForStatus(page, 'running');

  await takeOver(page, viewport);
  await waitForStatus(page, 'takeover');
  await button(RESUME).click();
  await waitForStatus(page, 'running');

  await button(STOP).click();
  await waitForStatus(page, 'stopped');
  await page.locator(CURSOR).waitFor({ state: 'hidden', timeout: WAIT_MS });

  await button(CLOSE).click();
  await controls.waitFor({ state: 'hidden', timeout: WAIT_MS });
  return undefined;
}
