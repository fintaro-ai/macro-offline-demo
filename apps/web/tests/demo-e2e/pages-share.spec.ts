/**
 * End-to-end check of the GitHub Pages build (`VITE_DEMO_PAGES=true`): the
 * Demo button at rest, the phone's More row, and sharing the current view.
 *
 *   bun run demo:pages:build
 *   node ../../scripts/demo-pages/pack.mjs dist site --base-path=/macro-offline-demo/
 *   node ../../scripts/demo-pages/serve.mjs site --base=/macro-offline-demo/ --port=4173
 *   bun tests/demo-e2e/pages-share.spec.ts http://localhost:4173/macro-offline-demo/ \
 *     [--viewport=desktop|phone] [--locale=de|en] [--out=<screenshot dir>] [--json=<report file>]
 *
 * Every page runs as a visitor: `navigator.webdriver` is false (an init
 * script), since the demo hides its corner button under automation. One page
 * at a time, each scenario in a fresh context (a fresh profile).
 *
 * Desktop (1440×900), German and English:
 *  - the plain URL shows the Demo button at rest at the bottom right without
 *    hovering, and no other demo surface (shell, panel, agent);
 *  - its click opens the page with `?demo-tools` and the controls open;
 *  - a state set by the address (`?demo-brand=kira&demo-theme=dark&
 *    demo-locale=…&demo-focus=stage#/tasks`) is applied and kept through
 *    that click; one control (a part hidden in "Tailor the demo") changes
 *    it; "Share current view" copies an address without `demo-tools`;
 *  - that address, opened in a new context, shows the same brand kit, dark
 *    mode, language, focus mode, route and hidden part, the Demo button and
 *    no controls;
 *  - the "Link for the next visitor" builder ("Share with everyone", with
 *    language, theme and page included) opens the same state too;
 *  - `?demo-clean` hides the button.
 * Phone (390×844, touch), German and English:
 *  - no floating button; the More sheet has the Demo row, which opens the
 *    controls; no demo element overlaps the dock.
 *
 * Fails on a page error or a request that left localhost.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Browser, BrowserContext, Page } from 'playwright';
import {
  type DemoViewport,
  loadPlaywright,
  openDemoContext,
  waitForDemo,
} from '../../src/demo/scripts/smoke';

type Locale = 'de' | 'en';

type Step = { name: string; ok: boolean; detail?: string; ms: number };

type RunReport = {
  viewport: DemoViewport;
  locale: Locale;
  steps: Step[];
  shots: string[];
  sharedLink?: string;
  builderLink?: string;
  externalRequests: string[];
  pageErrors: string[];
  consoleErrors: string[];
};

/** What a page shows of the shareable state. */
type ViewState = {
  brandKit?: string;
  dark: boolean;
  lang: string;
  focus: string | null;
  hash: string;
  search: string;
  pinned: boolean;
  controls: number;
  calendarInRail: number;
};

const PINNED = '[data-demo-hot-corner-pinned] button';
const CONTROLS = '[data-demo-panel]';

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

const progress = (text: string) => process.stderr.write(`${text}\n`);

/** A visitor's browser: the demo hides its corner button under automation. */
async function visitorContext(
  browser: Browser,
  baseUrl: string,
  viewport: DemoViewport,
  locale: Locale,
  report: RunReport
): Promise<BrowserContext> {
  const { context, collector } = await openDemoContext(browser, {
    baseUrl,
    viewport,
    locale,
  });
  await context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'webdriver', {
      get: () => false,
      configurable: true,
    });
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
    origin: new URL(baseUrl).origin,
  });
  context.on('close', () => {
    report.externalRequests.push(...collector.externalRequests);
    report.pageErrors.push(...collector.pageErrors);
    report.consoleErrors.push(...collector.consoleErrors);
  });
  return context;
}

async function load(page: Page, url: string): Promise<void> {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await waitForDemo(page, 400, 120_000);
}

async function viewState(page: Page): Promise<ViewState> {
  return page.evaluate(
    ([pinned, controls]) => {
      const root = document.documentElement;
      const shown = (selector: string) =>
        [...document.querySelectorAll<HTMLElement>(selector)].filter(
          (el) => el.getClientRects().length > 0
        ).length;
      return {
        brandKit: root.dataset.brandKit,
        dark: root.dataset.themeLight === 'false',
        lang: root.lang,
        focus: root.getAttribute('data-demo-focus'),
        hash: location.hash,
        search: location.search,
        pinned: shown(pinned) > 0,
        controls: shown(controls),
        calendarInRail: document.querySelectorAll(
          '[data-sidebar-next-item="calendar"]'
        ).length,
      };
    },
    [PINNED, CONTROLS] as const
  );
}

/** The button's click passes the launcher's dwell guard, as a person's does. */
async function pressDemoButton(page: Page): Promise<void> {
  const button = page.locator(PINNED);
  await button.waitFor({ state: 'visible', timeout: 20_000 });
  await button.hover();
  await page.waitForTimeout(450);
  await Promise.all([
    page.waitForURL((url) => url.search.includes('demo-tools'), {
      timeout: 30_000,
    }),
    button.click(),
  ]);
  await waitForDemo(page, 400, 120_000);
  await page.locator(CONTROLS).waitFor({ state: 'visible', timeout: 20_000 });
}

/** The controls' Options tab, where "Tailor the demo" and its link card are. */
async function openOptions(page: Page): Promise<void> {
  await page.locator(CONTROLS).waitFor({ state: 'visible', timeout: 20_000 });
  if ((await page.locator('[data-demo-options]').count()) === 0)
    await page
      .locator(CONTROLS)
      .locator('label', { hasText: /^(Optionen|Options)$/ })
      .click();
  await page.locator('[data-demo-settings]').waitFor({ timeout: 10_000 });
  await page.waitForTimeout(300);
}

async function clipboard(page: Page): Promise<string> {
  await page.waitForTimeout(400);
  return page.evaluate(() => navigator.clipboard.readText());
}

/** The differences between what a page shows and what it should. */
function compare(
  label: string,
  got: ViewState,
  want: Partial<ViewState>
): string[] {
  return Object.entries(want).flatMap(([key, value]) => {
    const actual = got[key as keyof ViewState];
    const ok =
      key === 'lang'
        ? String(actual).startsWith(String(value))
        : key === 'hash'
          ? String(actual).startsWith(String(value))
          : actual === value;
    return ok
      ? []
      : [
          `${label} ${key}: ${JSON.stringify(actual)} ≠ ${JSON.stringify(value)}`,
        ];
  });
}

async function desktop(
  browser: Browser,
  baseUrl: string,
  locale: Locale,
  report: RunReport,
  step: (name: string, run: () => Promise<string | undefined>) => Promise<void>,
  shot: (page: Page, name: string) => Promise<void>
): Promise<void> {
  const fresh = () =>
    visitorContext(browser, baseUrl, 'desktop', locale, report);

  // 1. The plain URL, a fresh profile.
  {
    const context = await fresh();
    const page = await context.newPage();
    try {
      await step('plain URL: Demo button at rest, nothing else', async () => {
        await load(page, baseUrl);
        await page.mouse.move(400, 300);
        await page
          .locator(PINNED)
          .waitFor({ state: 'visible', timeout: 20_000 });
        await page.waitForTimeout(3000);
        const facts = await page.evaluate((pinned) => {
          const button = document.querySelector(pinned);
          const box = button?.getBoundingClientRect();
          return {
            webdriver: navigator.webdriver,
            box: box && {
              right: Math.round(innerWidth - box.right),
              bottom: Math.round(innerHeight - box.bottom),
              width: Math.round(box.width),
            },
            opacity: button
              ? getComputedStyle(
                  button.closest('[data-demo-hot-corner]') ?? button
                ).opacity
              : '',
            hover: document.querySelectorAll(
              '[data-demo-hot-corner]:not([data-demo-hot-corner-pinned])'
            ).length,
            surfaces: document.querySelectorAll(
              '[data-demo-shell-trigger], [data-demo-panel], [data-demo-overview], [data-demo-more-agent]'
            ).length,
            agent: Boolean(window.__MACRO_DEMO__?.agent),
            search: location.search,
          };
        }, PINNED);
        await shot(page, 'plain');
        const problems: string[] = [];
        if (facts.webdriver !== false) problems.push('webdriver not false');
        if (!facts.box) problems.push('no button');
        else if (facts.box.right > 48 || facts.box.bottom > 48)
          problems.push(`not at the bottom right ${JSON.stringify(facts.box)}`);
        if (facts.opacity !== '1') problems.push(`opacity ${facts.opacity}`);
        if (facts.hover) problems.push('hover corner also present');
        if (facts.surfaces) problems.push(`${facts.surfaces} demo surfaces`);
        if (facts.agent) problems.push('live agent present');
        if (problems.length) throw new Error(problems.join('; '));
        return `after 3 s at rest: ${JSON.stringify(facts.box)}, opacity ${facts.opacity}, search "${facts.search}"`;
      });
      await step('click opens the controls with ?demo-tools', async () => {
        await pressDemoButton(page);
        await shot(page, 'controls');
        return new URL(page.url()).search;
      });
    } finally {
      await context.close();
    }
  }

  // 2. A state set by the address, changed by one control, then shared.
  const stateUrl = `${baseUrl}?demo-brand=kira&demo-theme=dark&demo-locale=${locale}&demo-focus=stage#/tasks`;
  const want: Partial<ViewState> = {
    brandKit: 'kira',
    dark: true,
    lang: locale,
    focus: 'stage',
    hash: '#/tasks',
  };
  let shared: string | undefined;
  let builder: string | undefined;
  {
    const context = await fresh();
    const page = await context.newPage();
    try {
      await step('state from the address is applied', async () => {
        await load(page, stateUrl);
        await page
          .locator(PINNED)
          .waitFor({ state: 'visible', timeout: 20_000 });
        const got = await viewState(page);
        await shot(page, 'state');
        const problems = compare('state', got, {
          ...want,
          pinned: true,
          controls: 0,
        });
        if (problems.length) throw new Error(problems.join('; '));
        return got.search;
      });
      await step(
        'Demo button keeps the state and opens the controls',
        async () => {
          await pressDemoButton(page);
          const got = await viewState(page);
          const problems = compare('tools page', got, want);
          if (problems.length) throw new Error(problems.join('; '));
          return got.search;
        }
      );
      await step('one control: hide the calendar', async () => {
        await openOptions(page);
        if ((await page.locator('[data-demo-settings-part]').count()) === 0)
          await page.locator('[data-demo-settings-toggle]').click();
        const before = await viewState(page);
        await page.locator('[data-demo-settings-part="calendar"]').click();
        await page.waitForFunction(
          () =>
            (new URLSearchParams(location.search).get('demo-hide') ?? '')
              .split(',')
              .includes('calendar'),
          undefined,
          { timeout: 10_000 }
        );
        const after = await viewState(page);
        if (after.calendarInRail !== 0)
          throw new Error('calendar still in the rail');
        return `rail calendar ${before.calendarInRail} → 0, ${after.search}`;
      });
      await step(
        '"Share current view" copies the address without demo-tools',
        async () => {
          const button = page.locator('[data-demo-share="view"]');
          await button.scrollIntoViewIfNeeded();
          const label = (await button.textContent())?.trim();
          const expected =
            locale === 'de' ? 'Aktuelle Ansicht teilen' : 'Share current view';
          if (label !== expected) throw new Error(`label "${label}"`);
          await button.click();
          shared = await clipboard(page);
          await shot(page, 'share-view');
          const url = new URL(shared);
          const params = url.searchParams;
          const problems: string[] = [];
          if (params.has('demo-tools')) problems.push('carries demo-tools');
          for (const key of [
            'demo-reset',
            'demo-start',
            'demo-live',
            'demo-frame',
          ])
            if (params.has(key)) problems.push(`carries ${key}`);
          if (params.get('demo-brand') !== 'kira') problems.push('no brand');
          if (params.get('demo-theme') !== 'dark') problems.push('no theme');
          if (params.get('demo-focus') !== 'stage') problems.push('no focus');
          if (!(params.get('demo-hide') ?? '').includes('calendar'))
            problems.push('no hidden calendar');
          if (!url.hash.startsWith('#/tasks'))
            problems.push(`hash ${url.hash}`);
          if (problems.length)
            throw new Error(`${problems.join('; ')}: ${shared}`);
          report.sharedLink = shared;
          return shared.replace(baseUrl, '');
        }
      );
      await step('builder link for the next visitor', async () => {
        const toggle = page.locator('[data-demo-link-toggle]');
        await toggle.scrollIntoViewIfNeeded();
        if ((await toggle.getAttribute('aria-expanded')) !== 'true')
          await toggle.click();
        const title = (
          await page.locator('#demo-link-title').textContent()
        )?.trim();
        const expected =
          locale === 'de'
            ? 'Link für die nächsten Besucher'
            : 'Link for the next visitor';
        if (title !== expected) throw new Error(`title "${title}"`);
        for (const name of ['language', 'page']) {
          const control = page.locator(`[data-demo-link="${name}"]`);
          const input = control.locator('input');
          const on =
            (await control.getAttribute('aria-checked')) === 'true' ||
            (await control.getAttribute('data-checked')) !== null ||
            ((await input.count()) > 0 && (await input.first().isChecked()));
          if (!on) await control.click();
        }
        await page.locator('[data-demo-link="theme"]').click();
        await page
          .getByRole('option', { name: locale === 'de' ? 'Dunkel' : 'Dark' })
          .click();
        await page.waitForTimeout(200);
        await page.locator('[data-demo-share="everyone"]').click();
        builder = await clipboard(page);
        await shot(page, 'builder');
        if (builder.includes('demo-tools'))
          throw new Error(`carries demo-tools: ${builder}`);
        report.builderLink = builder;
        return builder.replace(baseUrl, '');
      });
    } finally {
      await context.close();
    }
  }

  // 3. Each copied link in a new context, as the next visitor opens it.
  for (const [name, link] of [
    ['shared view', shared],
    ['builder link', builder],
  ] as const) {
    if (!link) continue;
    const context = await fresh();
    const page = await context.newPage();
    try {
      await step(`${name} opens the same state in a new context`, async () => {
        await load(page, link);
        await page
          .locator(PINNED)
          .waitFor({ state: 'visible', timeout: 20_000 })
          .catch(() => undefined);
        await page.waitForTimeout(1000);
        const got = await viewState(page);
        await shot(page, name.replace(' ', '-'));
        const problems = compare(name, got, {
          ...want,
          pinned: true,
          controls: 0,
          calendarInRail: 0,
        });
        if (got.search.includes('demo-tools'))
          problems.push('address gained demo-tools');
        if (problems.length) throw new Error(problems.join('; '));
        return `${got.brandKit} dark=${got.dark} lang=${got.lang} focus=${got.focus} ${got.hash}`;
      });
    } finally {
      await context.close();
    }
  }

  // 4. `?demo-clean` hides the button.
  {
    const context = await fresh();
    const page = await context.newPage();
    try {
      await step('?demo-clean hides the Demo button', async () => {
        await load(page, `${baseUrl}?demo-clean#/home`);
        await page.mouse.move(1420, 880);
        await page.waitForTimeout(2500);
        const count = await page.locator('[data-demo-hot-corner]').count();
        await shot(page, 'clean');
        if (count) throw new Error(`${count} corner buttons`);
        return 'no corner button, also with the mouse in the corner';
      });
    } finally {
      await context.close();
    }
  }
}

async function phone(
  browser: Browser,
  baseUrl: string,
  locale: Locale,
  report: RunReport,
  step: (name: string, run: () => Promise<string | undefined>) => Promise<void>,
  shot: (page: Page, name: string) => Promise<void>
): Promise<void> {
  const context = await visitorContext(
    browser,
    baseUrl,
    'phone',
    locale,
    report
  );
  const page = await context.newPage();
  /** Demo elements whose box meets the dock's. */
  const overlaps = () =>
    page.evaluate(() => {
      const dock = document
        .querySelector('[data-mobile-dock-island]')
        ?.getBoundingClientRect();
      if (!dock) return ['no dock'];
      return [
        ...document.querySelectorAll<HTMLElement>(
          '[data-demo-hot-corner], [data-demo-shell-trigger], [data-demo-quick-bar], [data-demo-agent-call]'
        ),
      ]
        .filter((el) => {
          const box = el.getBoundingClientRect();
          return (
            box.width > 0 &&
            box.left < dock.right &&
            box.right > dock.left &&
            box.top < dock.bottom &&
            box.bottom > dock.top
          );
        })
        .map((el) => el.outerHTML.slice(0, 80));
    });
  const openMore = async () => {
    await page
      .locator('[data-mobile-dock-island]')
      .getByRole('button', { name: /More views|Weitere Ansichten/ })
      .click();
    await page.waitForTimeout(500);
  };
  try {
    await step('plain URL: no floating button, dock clear', async () => {
      await load(page, `${baseUrl}?demo-locale=${locale}`);
      await page.waitForTimeout(2500);
      const corner = await page.locator('[data-demo-hot-corner]').count();
      const over = await overlaps();
      await shot(page, 'plain');
      const problems: string[] = [];
      if (corner) problems.push(`${corner} corner buttons`);
      if (over.length) problems.push(`over the dock: ${over.join(' | ')}`);
      if (problems.length) throw new Error(problems.join('; '));
      return 'no corner button, nothing over the dock';
    });
    await step('More sheet has the Demo row', async () => {
      await openMore();
      const row = page.locator('[data-demo-more-item]');
      await row.waitFor({ state: 'visible', timeout: 10_000 });
      await shot(page, 'more');
      const label = (await row.textContent())?.trim();
      const agent = await page.locator('[data-demo-more-agent]').count();
      if (agent) throw new Error('agent row without the shell');
      return `row "${label}"`;
    });
    await step('Demo row opens the controls', async () => {
      await Promise.all([
        page.waitForURL((url) => url.search.includes('demo-tools'), {
          timeout: 30_000,
        }),
        page.locator('[data-demo-more-item]').click(),
      ]);
      await waitForDemo(page, 400, 120_000);
      await page
        .locator(CONTROLS)
        .waitFor({ state: 'visible', timeout: 20_000 });
      await page.waitForTimeout(600);
      await shot(page, 'controls');
      return new URL(page.url()).search;
    });
    await step('with the controls closed nothing covers the dock', async () => {
      await page.keyboard.press('Escape');
      await page
        .locator(CONTROLS)
        .waitFor({ state: 'hidden', timeout: 10_000 })
        .catch(() => undefined);
      await page.waitForTimeout(600);
      const over = await overlaps();
      await shot(page, 'tools-closed');
      if (over.length) throw new Error(`over the dock: ${over.join(' | ')}`);
      return 'dock clear';
    });
  } finally {
    await context.close();
  }
}

async function main(): Promise<void> {
  const given = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
  if (!given) {
    console.error(
      'usage: bun tests/demo-e2e/pages-share.spec.ts <site URL> [--viewport=] [--locale=] [--out=] [--json=]'
    );
    process.exit(2);
  }
  const baseUrl = given.endsWith('/') ? given : `${given}/`;
  const outDir = resolve(argument('out') ?? 'demo-pages-share');
  mkdirSync(outDir, { recursive: true });
  const viewports = (argument('viewport')?.split(',') ?? [
    'desktop',
    'phone',
  ]) as DemoViewport[];
  const locales = (argument('locale')?.split(',') ?? ['de', 'en']) as Locale[];

  const browser = await loadPlaywright().chromium.launch({
    args: ['--disable-blink-features=AutomationControlled'],
  });
  const runs: RunReport[] = [];
  try {
    for (const viewport of viewports)
      for (const locale of locales) {
        progress(`${viewport} ${locale}`);
        const report: RunReport = {
          viewport,
          locale,
          steps: [],
          shots: [],
          externalRequests: [],
          pageErrors: [],
          consoleErrors: [],
        };
        const step = async (
          name: string,
          run: () => Promise<string | undefined>
        ) => {
          const started = Date.now();
          let detail: string | undefined;
          let ok = true;
          try {
            detail = await run();
          } catch (error) {
            ok = false;
            detail = error instanceof Error ? error.message : String(error);
          }
          report.steps.push({ name, ok, detail, ms: Date.now() - started });
          progress(
            `  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`
          );
        };
        const shot = async (page: Page, name: string) => {
          const file = join(outDir, `${viewport}-${locale}-${name}.png`);
          await page.screenshot({ path: file }).catch(() => undefined);
          report.shots.push(file);
        };
        await (viewport === 'phone' ? phone : desktop)(
          browser,
          baseUrl,
          locale,
          report,
          step,
          shot
        );
        runs.push(report);
      }
  } finally {
    await browser.close();
  }

  const failures = runs.flatMap((entry) => {
    const where = `${entry.viewport}/${entry.locale}`;
    return [
      ...entry.steps
        .filter((item) => !item.ok)
        .map((item) => `${where} ${item.name}: ${item.detail}`),
      ...entry.externalRequests.map((item) => `${where} external ${item}`),
      ...entry.pageErrors.map((item) => `${where} page error ${item}`),
    ];
  });
  const summary = {
    baseUrl,
    runs: runs.map((entry) => ({
      viewport: entry.viewport,
      locale: entry.locale,
      steps: entry.steps.length,
      stepsOk: entry.steps.filter((item) => item.ok).length,
      externalRequests: entry.externalRequests.length,
      pageErrors: entry.pageErrors.length,
      consoleErrors: entry.consoleErrors.length,
    })),
    failures,
  };
  const target = argument('json');
  if (target)
    writeFileSync(
      resolve(target),
      `${JSON.stringify({ ...summary, details: runs }, null, 2)}\n`
    );
  console.log(JSON.stringify(summary, null, 2));
  if (failures.length) process.exit(1);
}

if (import.meta.main) await main();
