/**
 * The live agent is one of the demo's tools: a page opened without
 * `?demo-tools` has no agent. This check opens such a page and looks where
 * the agent would show: the test hook, the agent's layer, the demo controls,
 * the help menu, the phone's More menu and the start dialog.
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
const GUIDE: Labels = { de: 'Geführte Tour', en: 'Guided tour' };
const GUIDED_START: Labels = {
  de: 'Vom Live-Agenten führen lassen',
  en: 'Let the live agent guide you',
};

const WAIT_MS = 20_000;

/** What of the agent the page holds without anyone opening anything. */
async function agentInPage(page: Page): Promise<string | undefined> {
  return page.evaluate(() => {
    if (window.__MACRO_DEMO__?.agent !== undefined) return 'the test hook';
    if (document.querySelector('[data-demo-agent-ui]')) return 'its layer';
    if (document.querySelector('[data-demo-agent-panel]')) return 'its panel';
    return undefined;
  });
}

async function closeWithEscape(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
}

/** The demo controls and the help menu on desktop. */
async function desktopEntries(
  page: Page,
  locale: Locale
): Promise<string | undefined> {
  await page.getByRole('button', { name: OPEN_DEMO_CONTROLS[locale] }).click();
  // The guide's row shows that the controls are open.
  await page
    .getByRole('button', { name: new RegExp(GUIDE[locale], 'i') })
    .first()
    .waitFor({ state: 'visible', timeout: WAIT_MS });
  const row = page.getByRole('button', { name: LIVE_AGENT[locale] });
  if ((await row.count()) > 0) return 'the demo controls offer the agent';
  await closeWithEscape(page);

  await page.locator('[data-sidebar-next-item="help"]').click();
  await page
    .getByRole('menuitem')
    .first()
    .waitFor({ state: 'visible', timeout: WAIT_MS });
  const item = page.getByRole('menuitem', { name: LIVE_AGENT[locale] });
  if ((await item.count()) > 0) return 'the help menu offers the agent';
  await closeWithEscape(page);
  return undefined;
}

/** The More menu on phones, which holds the demo controls' row. */
async function phoneEntries(
  page: Page,
  locale: Locale
): Promise<string | undefined> {
  await page.getByRole('button', { name: MORE_VIEWS[locale] }).click();
  await page
    .locator('[data-demo-more-item]')
    .waitFor({ state: 'visible', timeout: WAIT_MS });
  if ((await page.locator('[data-demo-more-agent]').count()) > 0) {
    return 'the More menu offers the agent';
  }
  await closeWithEscape(page);
  return undefined;
}

/** The start dialog, opened the way the shell's own controls open it. */
async function startDialog(
  page: Page,
  locale: Locale
): Promise<string | undefined> {
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent('macro-demo:shell-open', { detail: 'start' })
    )
  );
  const dialog = page.locator('[data-demo-start-dialog]');
  await dialog.waitFor({ state: 'visible', timeout: WAIT_MS });
  if ((await dialog.getByRole('radio').count()) === 0) {
    return 'the start dialog shows no way to start';
  }
  const guided = dialog.getByText(GUIDED_START[locale], { exact: true });
  if ((await guided.count()) > 0) return 'the start dialog offers the agent';
  await closeWithEscape(page);
  return undefined;
}

/**
 * Resolves what of the agent a page without `?demo-tools` shows, or
 * undefined when it shows nothing. `page` is on such a page, loaded.
 */
export async function checkGate(
  page: Page,
  locale: Locale,
  viewport: DemoViewport
): Promise<string | undefined> {
  let stage = 'page';
  try {
    const held = await agentInPage(page);
    if (held) return `without ?demo-tools the page has ${held}`;

    stage = 'entry points';
    const entry =
      viewport === 'phone'
        ? await phoneEntries(page, locale)
        : await desktopEntries(page, locale);
    if (entry) return `without ?demo-tools ${entry}`;

    stage = 'start dialog';
    const start = await startDialog(page, locale);
    if (start) return `without ?demo-tools ${start}`;

    // Asking for the panel from elsewhere opens nothing either.
    stage = 'panel request';
    await page.evaluate(() =>
      window.dispatchEvent(
        new CustomEvent('macro-demo:shell-open', { detail: 'agent' })
      )
    );
    await page.waitForTimeout(400);
    const opened = await agentInPage(page);
    return opened ? `without ?demo-tools a request opens ${opened}` : undefined;
  } catch (error) {
    const reason =
      error instanceof Error ? error.message.split('\n')[0] : String(error);
    return `${stage}: ${reason}`;
  }
}
