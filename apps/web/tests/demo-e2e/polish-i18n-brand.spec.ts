/**
 * Demo end-to-end check for the translated, branded entry screens: welcome and
 * sign-in, the start of onboarding, Home (its composer, empty states, filters
 * and tabs; the help menu offers no tour without `?demo-tools`, as in the
 * product) and Settings → Appearance, on a desktop and a phone, in German and
 * English. The demo opens with the original brand, so every "Macro" stays.
 *
 *   bun tests/demo-e2e/polish-i18n-brand.spec.ts http://localhost:3005/ \
 *     [--out=<screenshot dir>] [--json=<report file>] \
 *     [--viewport=desktop|phone] [--locale=de|en]
 *
 * Prints one JSON report and exits 1 when a step failed, a request tried to
 * leave the page, or the page threw.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Page } from 'playwright';
import {
  type DemoViewport,
  demoUrl,
  loadPlaywright,
  openDemoContext,
  waitForDemo,
  waitForQuiet,
} from '../../src/demo/scripts/smoke';
import type { PartialDictionary } from '../../src/lib/i18n/dictionary';
import de from '../../src/lib/i18n/locales/de';
import en from '../../src/lib/i18n/locales/en';

type Locale = 'de' | 'en';
type Step = { name: string; ok: boolean; detail?: string; ms: number };

const GERMAN: PartialDictionary = de;

/**
 * The shared dev server's HMR socket reloads every open page whenever a file
 * changes; a check loads fresh pages, so Vite's socket stays silent.
 */
const NO_HMR = `(() => {
  const Native = window.WebSocket;
  function Patched(url, protocols) {
    const list = Array.isArray(protocols) ? protocols : [protocols];
    if (list.includes('vite-hmr') || list.includes('vite-ping')) {
      const fake = new EventTarget();
      Object.assign(fake, { readyState: 0, url: String(url), protocol: '', send() {}, close() {} });
      return fake;
    }
    return new Native(url, protocols);
  }
  Patched.prototype = Native.prototype;
  Object.assign(Patched, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 });
  window.WebSocket = Patched;
})();`;

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

/** A message in `locale` as `t()` shows it (the original brand keeps "Macro"). */
function label(
  locale: Locale,
  key: string,
  params: Record<string, string | number> = {}
): string {
  const [namespace, message] = key.split('.') as [keyof typeof en, string];
  const english = (en[namespace] as Record<string, unknown>)[message];
  const german = (GERMAN[namespace] as Record<string, unknown> | undefined)?.[
    message
  ];
  const value = locale === 'de' && german ? german : english;
  const template =
    typeof value === 'string'
      ? value
      : (value as { other: string } | undefined)?.other;
  if (!template) throw new Error(`No message ${key}`);
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, name: string) =>
    String(params[name] ?? `{{${name}}}`)
  );
}

class Run {
  readonly steps: Step[] = [];
  readonly screenshots: string[] = [];
  constructor(
    readonly page: Page,
    readonly locale: Locale,
    readonly viewport: DemoViewport,
    readonly baseUrl: string,
    readonly outDir: string
  ) {}

  l(key: string, params?: Record<string, string | number>): string {
    return label(this.locale, key, params);
  }

  async step(name: string, run: () => Promise<void>): Promise<void> {
    const started = Date.now();
    try {
      await run();
      this.steps.push({ name, ok: true, ms: Date.now() - started });
    } catch (error) {
      this.steps.push({
        name,
        ok: false,
        detail:
          error instanceof Error
            ? error.message.split('\n').slice(0, 3).join(' | ')
            : String(error),
        ms: Date.now() - started,
      });
    }
  }

  async shot(name: string): Promise<void> {
    const file = join(
      this.outDir,
      `${this.viewport}-${this.locale}-${name}.png`
    );
    await this.page.screenshot({ path: file }).catch(() => undefined);
    this.screenshots.push(file);
  }

  async open(start: string | undefined, route: string): Promise<void> {
    const url = demoUrl(
      { baseUrl: this.baseUrl, locale: this.locale, start: start as never },
      route
    );
    await this.page.goto(url, { waitUntil: 'commit', timeout: 300_000 });
    await waitForDemo(this.page, 600, 300_000);
  }

  async settle(): Promise<void> {
    await waitForQuiet(this.page, 300, 15_000);
  }

  async text(value: string): Promise<void> {
    await this.page
      .getByText(value, { exact: false })
      .first()
      .waitFor({ timeout: 30_000 });
  }

  button(name: string) {
    return this.page.getByRole('button', { name, exact: true }).first();
  }
}

async function signIn(run: Run): Promise<void> {
  const { page } = run;
  await run.step(
    'welcome page is translated, in the original brand',
    async () => {
      await run.open('signed-out', '/');
      await run.text(run.l('auth.welcome'));
      await run.text(run.l('auth.tagline'));
      await run.button(run.l('auth.continueWithGoogle')).waitFor();
      const kit = await page.evaluate(
        () => document.documentElement.dataset.brandKit ?? null
      );
      if (kit) throw new Error(`a Branding Studio kit applied: ${kit}`);
      await run.shot('01-welcome');
    }
  );

  await run.step('email sign-in: code form, change email, back', async () => {
    await run.button(run.l('auth.continueWithEmail')).click();
    await page.locator('input#email').fill('clara.neumann@alpenblick.example');
    await run.button(run.l('auth.continue')).click();
    // Under the dev server the demo fills the code itself and signs in.
    const change = run.button(run.l('auth.changeEmail'));
    await change.waitFor({ timeout: 20_000 }).catch(() => undefined);
    if (await change.isVisible().catch(() => false)) {
      await run.shot('02-verify');
      await change.click();
      await run.button(run.l('auth.backToSignIn')).click();
      await run.button(run.l('auth.continueWithGoogle')).waitFor();
    } else {
      await run.settle();
      await run.shot('02-signed-in');
    }
  });
}

async function onboarding(run: Run): Promise<void> {
  const { page } = run;
  await run.step('onboarding intro: accents keep the brand mark', async () => {
    await run.open('onboarding', '/');
    await run.text(run.l('onboarding.createWorkspace'));
    const mark = page.locator('[data-brand-mark]').first();
    const before = await mark.evaluate((el) => getComputedStyle(el).color);
    for (const accent of ['accentCoral', 'accentSky', 'accentMint']) {
      await page
        .getByRole('radio', { name: run.l(`onboarding.${accent}`) })
        .check({ force: true });
      const after = await mark.evaluate((el) => getComputedStyle(el).color);
      if (after !== before)
        throw new Error(`accent recoloured the mark: ${before} → ${after}`);
    }
    await run.button(run.l('onboarding.playAccentBurst')).click();
    await run.shot('03-onboarding');
  });

  await run.step('onboarding: features, then the security step', async () => {
    await page
      .getByRole('button', { name: run.l('onboarding.getStarted') })
      .click();
    await run.text(run.l('onboarding.whichFeatures'));
    await page
      .getByRole('button', { name: run.l('onboarding.featureCrm') })
      .click();
    await page
      .getByRole('button', { name: run.l('onboarding.continue') })
      .last()
      .click();
    await run.settle();
    await run.text(run.l('onboarding.trustBody').slice(0, 40));
    await run.shot('04-security');
    await page.getByRole('button', { name: run.l('onboarding.back') }).click();
    await run.text(run.l('onboarding.whichFeatures'));
  });
}

async function home(run: Run): Promise<void> {
  const { page } = run;
  await run.step('home opens without a tour and in the language', async () => {
    await run.open('signed-in', '/home');
    await run.settle();
    await page.waitForTimeout(1500);
    if (
      await page
        .locator('.view-tour-card')
        .isVisible()
        .catch(() => false)
    )
      throw new Error('a tour opened by itself');
    if (run.viewport === 'desktop') {
      await run.text(run.l('agentComposer.greetingWork'));
    } else {
      await page
        .getByRole('radio', { name: run.l('home.noise') })
        .or(page.getByRole('tab', { name: run.l('home.noise') }))
        .or(page.getByRole('button', { name: run.l('home.noise') }))
        .first()
        .click();
      await run.settle();
      await page
        .getByRole('radio', { name: run.l('home.signal') })
        .or(page.getByRole('tab', { name: run.l('home.signal') }))
        .or(page.getByRole('button', { name: run.l('home.signal') }))
        .first()
        .click();
    }
    await run.shot('05-home');
  });

  if (run.viewport === 'desktop') {
    await run.step(
      "help menu is the product's, without demo items",
      async () => {
        await page
          .getByRole('button', { name: run.l('nav.help') })
          .first()
          .click();
        await page
          .getByRole('menuitem', { name: run.l('nav.helpCall') })
          .waitFor();
        await run.shot('06-help');
        for (const key of ['tours.tourThisView', 'demo.agentMenuItem']) {
          const item = page.getByRole('menuitem', { name: run.l(key) });
          if ((await item.count()) > 0)
            throw new Error(`help menu offers ${key}`);
        }
        await page.keyboard.press('Escape');
      }
    );

    await run.step('home filter menu opens and resets', async () => {
      await page
        .getByRole('button', { name: run.l('home.filter') })
        .first()
        .click();
      await run.text(run.l('home.filterStatus'));
      await page
        .getByRole('menuitemradio', { name: run.l('home.filterUnread') })
        .or(
          page.getByRole('menuitemcheckbox', {
            name: run.l('home.filterUnread'),
          })
        )
        .or(page.getByRole('menuitem', { name: run.l('home.filterUnread') }))
        .first()
        .click();
      await page.keyboard.press('Escape');
      await run.settle();
    });
  } else {
    await run.step('home filter drawer opens', async () => {
      await page
        .getByRole('button', { name: run.l('home.filter') })
        .first()
        .click();
      await run.text(run.l('home.filterStatus'));
      await page.keyboard.press('Escape');
    });
  }
}

async function appearance(run: Run): Promise<void> {
  const { page } = run;
  await run.step('settings → appearance is translated', async () => {
    await page.evaluate(() => {
      location.hash = '#/settings/appearance';
    });
    await run.settle();
    await run.text(run.l('settingsAppearance.colorThemeBody'));
    await run.text(run.l('settingsAppearance.monochromeIcons'));
    await run.shot('07-appearance');
  });

  await run.step('appearance: modes, theme picker and switches', async () => {
    const group = page.getByRole('group', {
      name: run.l('settingsAppearance.appearanceMode'),
    });
    for (const mode of ['modeDark', 'modeLight', 'modeSystem']) {
      await group
        .getByRole('radio', { name: run.l(`settingsAppearance.${mode}`) })
        .check({ force: true });
    }
    await run.text(run.l('settingsAppearance.systemHint'));
    for (const name of ['monochromeIcons', 'showTooltips']) {
      const control = page.getByRole('switch', {
        name: run.l(`settingsAppearance.${name}`),
      });
      await control.click();
      await control.click();
    }
  });
}

async function runOne(
  baseUrl: string,
  viewport: DemoViewport,
  locale: Locale,
  outDir: string
) {
  const browser = await loadPlaywright().chromium.launch();
  const { context, collector } = await openDemoContext(browser, {
    baseUrl,
    viewport,
    locale,
  });
  await context.addInitScript(NO_HMR);
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const run = new Run(page, locale, viewport, baseUrl, outDir);
  await run.step('fresh world', async () => {
    const url = demoUrl({ baseUrl, locale, reset: true }, '/home');
    await page.goto(url, { waitUntil: 'commit', timeout: 300_000 });
    await waitForDemo(page, 600, 300_000);
  });
  await signIn(run);
  await onboarding(run);
  await home(run);
  await appearance(run);
  const unhandled = await page
    .evaluate(() => window.__MACRO_DEMO__?.unhandled ?? [])
    .catch(() => []);
  await browser.close();
  return {
    viewport,
    locale,
    steps: run.steps,
    externalRequests: collector.externalRequests,
    pageErrors: collector.pageErrors,
    consoleErrors: collector.consoleErrors.slice(0, 20),
    unhandled,
    screenshots: run.screenshots,
  };
}

const baseUrl = process.argv[2] ?? 'http://localhost:3005/';
const outDir = resolve(argument('out') ?? '/tmp/demo-e2e-polish-i18n-brand');
mkdirSync(outDir, { recursive: true });
const viewports: DemoViewport[] = argument('viewport')
  ? [argument('viewport') as DemoViewport]
  : ['desktop', 'phone'];
const locales: Locale[] = argument('locale')
  ? [argument('locale') as Locale]
  : ['de', 'en'];

const runs = [];
for (const viewport of viewports) {
  for (const locale of locales) {
    runs.push(await runOne(baseUrl, viewport, locale, outDir));
  }
}
const failed = runs.some(
  (run) =>
    run.steps.some((step) => !step.ok) ||
    run.externalRequests.length > 0 ||
    run.pageErrors.length > 0
);
const report = JSON.stringify({ baseUrl, failed, runs }, null, 2);
const json = argument('json');
if (json) writeFileSync(resolve(json), report);
console.log(report);
process.exit(failed ? 1 : 0);
