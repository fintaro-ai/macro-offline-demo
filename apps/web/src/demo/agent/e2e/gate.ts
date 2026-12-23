/**
 * The live agent and the demo shell that holds it are the demo's tools: a
 * page opened without `?demo-tools` is macro main and nothing else, even with
 * `?demo-shell`. This check opens such a page and looks where they would
 * show: the test hook, the agent's layer, the demo controls, the help menu,
 * the phone's More menu, the start dialog and the UI kit variants' route.
 */
import type { Page } from 'playwright';
import { GALLERY_ROUTE_PATH } from '../../gallery/request';
import { NETZPLAN_ROUTE_PATH } from '../../netzplan/request';
import type { DemoViewport } from '../../scripts/smoke';
import { VARIANTS, variantRoutePath } from '../../variants/registry';
import type { Locale } from './check';

type Labels = Record<Locale, string>;

const MORE_VIEWS: Labels = { de: 'Weitere Ansichten', en: 'More views' };
const LIVE_AGENT: Labels = { de: 'Live-Agent', en: 'Live agent' };
const TOUR_THIS_VIEW: Labels = {
  de: 'Rundgang durch diese Ansicht',
  en: 'Tour this view',
};

const EXAMPLES: Labels = {
  de: 'Beispiele ansehen und ausprobieren',
  en: 'See examples and try them',
};

const WAIT_MS = 20_000;

/** What of the agent the page holds without anyone opening anything. */
async function agentInPage(page: Page): Promise<string | undefined> {
  return page.evaluate(() => {
    if (window.__MACRO_DEMO__?.agent !== undefined) return 'the test hook';
    if (document.querySelector('[data-demo-agent-ui]')) return 'its layer';
    if (document.querySelector('[data-demo-agent-panel]')) return 'its panel';
    if (document.querySelector('[data-demo-keyboard-practice]'))
      return 'the keyboard practice';
    return undefined;
  });
}

async function closeWithEscape(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
}

/** Whether any part of the demo shell is in the page. */
async function shellInPage(page: Page): Promise<string | undefined> {
  return page.evaluate(() => {
    if (document.querySelector('[data-demo-shell-trigger]'))
      return 'the Demo button';
    if (document.querySelector('[data-demo-panel]')) return 'the demo controls';
    if (document.querySelector('[data-demo-start-dialog]'))
      return 'the start dialog';
    return undefined;
  });
}

/** The help menu on desktop: the product's items only. */
async function desktopEntries(
  page: Page,
  locale: Locale
): Promise<string | undefined> {
  await page.locator('[data-sidebar-next-item="help"]').click();
  await page
    .getByRole('menuitem')
    .first()
    .waitFor({ state: 'visible', timeout: WAIT_MS });
  for (const label of [LIVE_AGENT, TOUR_THIS_VIEW, EXAMPLES]) {
    const item = page.getByRole('menuitem', { name: label[locale] });
    if ((await item.count()) > 0)
      return `the help menu offers "${label[locale]}"`;
  }
  await closeWithEscape(page);
  return undefined;
}

/** The More menu on phones: no row of the demo controls. */
async function phoneEntries(
  page: Page,
  locale: Locale
): Promise<string | undefined> {
  await page.getByRole('button', { name: MORE_VIEWS[locale] }).click();
  await page.waitForTimeout(600);
  if ((await page.locator('[data-demo-more-item]').count()) > 0) {
    return 'the More menu offers the demo controls';
  }
  if ((await page.locator('[data-demo-more-agent]').count()) > 0) {
    return 'the More menu offers the agent';
  }
  await closeWithEscape(page);
  return undefined;
}

/**
 * The app's hotkeys stay as in macro main: a key event a script dispatches
 * (not a person's key) opens nothing. The demo lets only the agent's own,
 * marked key events through, and only with the demo's tools.
 */
async function scriptedKeys(page: Page): Promise<string | undefined> {
  await page.evaluate(() => {
    for (const type of ['keydown', 'keyup']) {
      document.body.dispatchEvent(
        new KeyboardEvent(type, {
          key: 'k',
          code: 'KeyK',
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
        })
      );
    }
  });
  await page.waitForTimeout(500);
  const opened = await page.locator('[role="dialog"]').count();
  return opened > 0 ? 'a scripted key press opens the command menu' : undefined;
}

/** Shell requests from elsewhere (start dialog, controls, agent) open nothing. */
async function shellRequests(page: Page): Promise<string | undefined> {
  for (const surface of ['start', 'panel', 'guide', 'about', 'agent']) {
    await page.evaluate(
      (detail) =>
        window.dispatchEvent(
          new CustomEvent('macro-demo:shell-open', { detail })
        ),
      surface
    );
  }
  await page.waitForTimeout(600);
  const opened = (await shellInPage(page)) ?? (await agentInPage(page));
  return opened ? `a request opens ${opened}` : undefined;
}

/**
 * The UI kit variants (`src/demo/variants`) are demo tools too: each
 * variant's route draws nothing of a kit (`KitRoot`'s `data-kit`, a kit's
 * live frame or Warmthunder's root) and sends the page home.
 */
async function variantRoute(page: Page): Promise<string | undefined> {
  for (const variant of VARIANTS) {
    await page.evaluate((path) => {
      location.hash = `#${path}`;
    }, variantRoutePath(variant.id));
    await page.waitForTimeout(1_500);
    const drawn = await page.evaluate(() => {
      const root = document.querySelector(
        '[data-kit], [data-kit-live-frame], [data-wt-root]'
      );
      return root
        ? (root.getAttribute('data-demo-variant') ??
            root.getAttribute('data-kit-live-frame') ??
            '?')
        : undefined;
    });
    if (drawn !== undefined)
      return `the ${variant.id} route opens the ${drawn} variant`;
  }
  return undefined;
}

/**
 * The gallery (`#/demo-gallery`) needs `?demo-gallery` or `?demo-tools`; on a
 * plain page its route draws nothing of the gallery and sends the page home.
 */
async function galleryRoute(page: Page): Promise<string | undefined> {
  await page.evaluate((path) => {
    location.hash = `#${path}`;
  }, GALLERY_ROUTE_PATH);
  await page.waitForTimeout(1_500);
  const drawn = await page.locator('[data-demo-gallery]').count();
  return drawn > 0 ? 'the gallery route opens' : undefined;
}

/**
 * The Netzplan (`#/netzplan`) needs `?demo-map` or `?demo-tools`; on a plain
 * page its route draws nothing of it and sends the page home.
 */
async function netzplanRoute(page: Page): Promise<string | undefined> {
  await page.evaluate((path) => {
    location.hash = `#${path}`;
  }, NETZPLAN_ROUTE_PATH);
  await page.waitForTimeout(1_500);
  const drawn = await page.locator('[data-demo-netzplan]').count();
  return drawn > 0 ? 'the Netzplan route opens' : undefined;
}

/**
 * Resolves what of the agent or the demo shell a page without `?demo-tools`
 * shows, or undefined when it shows nothing. `page` is on such a page, loaded.
 */
export async function checkGate(
  page: Page,
  locale: Locale,
  viewport: DemoViewport
): Promise<string | undefined> {
  let stage = 'page';
  try {
    const held = (await agentInPage(page)) ?? (await shellInPage(page));
    if (held) return `without ?demo-tools the page has ${held}`;

    stage = 'entry points';
    const entry =
      viewport === 'phone'
        ? await phoneEntries(page, locale)
        : await desktopEntries(page, locale);
    if (entry) return `without ?demo-tools ${entry}`;

    stage = 'scripted keys';
    const scripted = await scriptedKeys(page);
    if (scripted) return `without ?demo-tools ${scripted}`;

    stage = 'shell requests';
    const opened = await shellRequests(page);
    if (opened) return `without ?demo-tools ${opened}`;

    stage = 'variant route';
    const variant = await variantRoute(page);
    if (variant) return `without ?demo-tools ${variant}`;

    stage = 'gallery route';
    const gallery = await galleryRoute(page);
    if (gallery) return `without ?demo-tools ${gallery}`;

    stage = 'Netzplan route';
    const netzplan = await netzplanRoute(page);
    return netzplan ? `without ?demo-tools ${netzplan}` : undefined;
  } catch (error) {
    const reason =
      error instanceof Error ? error.message.split('\n')[0] : String(error);
    return `${stage}: ${reason}`;
  }
}
