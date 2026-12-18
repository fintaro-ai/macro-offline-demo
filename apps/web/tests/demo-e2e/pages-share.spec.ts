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
 *  - `?demo-clean` hides the button;
 *  - the plain URL writes no state code (`?s=`); readable parameters become
 *    one code, which changes with each view opened from the sidebar; the
 *    copied address restores kit, dark background, language, focus, hidden
 *    part and route in a new context, and three reloads keep it without a
 *    reload loop; a kit imported in the Branding Studio travels in the code
 *    to a new context; a corrupt code opens the plain app with one toast.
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
import hofmannKit from '../../src/demo/studio/presets/hofmann.json';
import {
  decodeStateCode,
  payloadPairs,
  type StatePayload,
} from '../../src/demo/url-state/code';

type Locale = 'de' | 'en';

type Step = { name: string; ok: boolean; detail?: string; ms: number };

type RunReport = {
  viewport: DemoViewport;
  locale: Locale;
  steps: Step[];
  shots: string[];
  sharedLink?: string;
  builderLink?: string;
  /** State code lengths seen, by where they were read. */
  codes: { where: string; format: string; length: number }[];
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
/** The toast for a state code the page could not read (`demoSettings.stateCodeUnreadable`). */
const UNREADABLE = {
  de: 'Die gespeicherte Ansicht dieses Links konnte nicht gelesen werden.',
  en: 'This link’s saved view could not be read',
} as const;
/** The kit the Branding Studio imports and a link carries to a fresh browser. */
const SHARE_KIT = {
  ...hofmannKit,
  id: 'e2e-share',
  name: 'E2E Share Kit',
  appName: 'Sharewerk',
  status: 'custom',
  source: { kind: 'manual' },
  colors: { ...hofmannKit.colors, primary: '#7a1fa2' },
};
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

/** What a link says: its readable state keys, with its state code's over them. */
type LinkState = {
  params: Map<string, string | null>;
  code: string | null;
  payload: StatePayload | undefined;
  hash: string;
};

function linkState(href: string): LinkState {
  const url = new URL(href);
  const code = url.searchParams.get('s');
  const payload = decodeStateCode(code);
  const params = new Map<string, string | null>();
  for (const [key, value] of url.searchParams)
    if (key !== 's') params.set(key, value);
  for (const [key, value] of payload ? payloadPairs(payload) : [])
    params.set(key, value);
  return { params, code, payload, hash: url.hash };
}

function noteCode(report: RunReport, where: string, href: string): string {
  const code = new URL(href).searchParams.get('s');
  if (!code) return 'no code';
  report.codes.push({ where, format: code[0] ?? '', length: code.length });
  return `${code[0]} ${code.length} chars`;
}

/** Whether the pixel colour behind the page centre is dark (luminance < 0.35). */
async function looksDark(page: Page): Promise<{ dark: boolean; rgb: string }> {
  return page.evaluate(() => {
    const parse = (value: string) =>
      (value.match(/[\d.]+/g) ?? []).map(Number) as number[];
    let el: Element | null = document.elementFromPoint(
      innerWidth * 0.6,
      innerHeight * 0.5
    );
    let rgb = '';
    while (el) {
      const bg = getComputedStyle(el).backgroundColor;
      const [, , , alpha = 1] = parse(bg);
      if (bg && bg !== 'transparent' && alpha > 0.5) {
        rgb = bg;
        break;
      }
      el = el.parentElement;
    }
    if (!rgb) rgb = getComputedStyle(document.body).backgroundColor;
    const [r = 255, g = 255, b = 255] = parse(rgb);
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    return { dark: lum < 0.35, rgb };
  });
}

/** Clicks a sidebar view by its visible name, as a person does. */
async function openView(page: Page, name: RegExp): Promise<void> {
  for (const role of ['link', 'button', 'menuitem'] as const) {
    const target = page.getByRole(role, { name }).filter({ visible: true });
    if ((await target.count()) > 0) {
      await target.first().click();
      return;
    }
  }
  await page
    .locator('[data-sidebar-next-item]')
    .filter({ hasText: name })
    .first()
    .click();
}

/** Waits until the address satisfies `test`, read through its state code. */
async function waitForAddress(
  page: Page,
  test: (state: LinkState) => boolean,
  timeout = 10_000
): Promise<LinkState> {
  const until = Date.now() + timeout;
  for (;;) {
    const state = linkState(page.url());
    if (test(state)) return state;
    if (Date.now() > until)
      throw new Error(`address never matched: ${page.url()}`);
    await page.waitForTimeout(150);
  }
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
        if (new URLSearchParams(facts.search).has('s'))
          problems.push(`plain address has a state code: ${facts.search}`);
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
        await waitForAddress(page, (state) =>
          (state.params.get('demo-hide') ?? '').split(',').includes('calendar')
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
          const raw = url.searchParams;
          const { params, payload } = linkState(shared);
          const problems: string[] = [];
          if (!raw.has('s')) problems.push('no state code');
          else if (!payload) problems.push('state code unreadable');
          for (const key of ['demo-brand', 'demo-theme', 'demo-hide'])
            if (raw.has(key)) problems.push(`${key} readable beside the code`);
          if (raw.has('demo-tools') || params.has('demo-tools'))
            problems.push('carries demo-tools');
          noteCode(report, 'share current view', shared);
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
        if (linkState(builder).params.has('demo-tools'))
          throw new Error(`carries demo-tools: ${builder}`);
        if (!new URL(builder).searchParams.has('s'))
          throw new Error(`no state code: ${builder}`);
        noteCode(report, 'builder link', builder);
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

  await stateCode(browser, baseUrl, locale, report, step, shot);
}

/** The route part of a hash: `#/tasks` of `#/tasks?x` or `#/tasks/123`. */
function route(hash: string): string {
  return hash.replace(/[?].*$/, '');
}

/**
 * The state code (`?s=`): the address packs the state as one code that
 * changes with every view, a copied address restores it in a fresh browser,
 * a custom kit travels with it, and a broken code opens the plain app.
 */
async function stateCode(
  browser: Browser,
  baseUrl: string,
  locale: Locale,
  report: RunReport,
  step: (name: string, run: () => Promise<string | undefined>) => Promise<void>,
  shot: (page: Page, name: string) => Promise<void>
): Promise<void> {
  const fresh = () =>
    visitorContext(browser, baseUrl, 'desktop', locale, report);
  const views =
    locale === 'de'
      ? [/^E-?Mail$/i, /^Aufgaben$/, /^Kalender$/]
      : [/^E-?mail$|^Mail$/i, /^Tasks$/, /^Calendar$/];
  let copied: string | undefined;
  let sourceRail: string[] = [];
  let sourceDark: { dark: boolean; rgb: string } | undefined;

  // 5. Readable params in, one code out; the code follows every view.
  {
    const context = await fresh();
    const page = await context.newPage();
    try {
      await step('readable params become one state code', async () => {
        await load(
          page,
          `${baseUrl}?demo-brand=kira&demo-theme=dark&demo-locale=${locale}&demo-focus=stage&demo-hide=crm`
        );
        const state = await waitForAddress(page, (it) => it.code !== null);
        const raw = new URL(page.url()).searchParams;
        const problems: string[] = [];
        for (const key of [
          'demo-brand',
          'demo-theme',
          'demo-locale',
          'demo-focus',
          'demo-hide',
        ])
          if (raw.has(key)) problems.push(`${key} still readable`);
        if (state.params.get('demo-brand') !== 'kira') problems.push('brand');
        if (state.params.get('demo-theme') !== 'dark') problems.push('theme');
        if (state.params.get('demo-focus') !== 'stage') problems.push('focus');
        if (!(state.params.get('demo-hide') ?? '').includes('crm'))
          problems.push('hidden crm');
        if (problems.length)
          throw new Error(`${problems.join('; ')}: ${page.url()}`);
        return `${noteCode(report, 'after load', page.url())}: ${page.url().replace(baseUrl, '')}`;
      });
      await step('the address changes with each view', async () => {
        const seen: string[] = [];
        for (const name of views) {
          const before = page.url();
          await openView(page, name);
          const state = await waitForAddress(
            page,
            (it) => it.code !== null && page.url() !== before
          );
          await page.waitForTimeout(700);
          const after = linkState(page.url());
          if (!after.code) throw new Error(`no code after ${name}`);
          seen.push(`${route(after.hash)} (${after.code.length})`);
          if (route(state.hash) === '#/' || route(state.hash) === '')
            throw new Error(`no route after ${name}: ${page.url()}`);
        }
        const routes = new Set(seen.map((entry) => entry.split(' ')[0]));
        if (routes.size !== views.length)
          throw new Error(`routes did not change: ${seen.join(', ')}`);
        await shot(page, 's-views');
        noteCode(report, 'after views', page.url());
        return seen.join(' → ');
      });
      copied = page.url();
      sourceRail = await page.evaluate(() =>
        [...document.querySelectorAll('[data-sidebar-next-item]')].map(
          (el) => el.getAttribute('data-sidebar-next-item') ?? ''
        )
      );
      sourceDark = await looksDark(page);
    } finally {
      await context.close();
    }
  }

  // 6. The copied address in a fresh browser, then three reloads.
  if (copied) {
    const context = await fresh();
    const page = await context.newPage();
    let navigations = 0;
    // Document loads only: the sync's own `replaceState` is no load.
    page.on('load', () => {
      navigations += 1;
    });
    try {
      await step(
        'copied address restores the view in a fresh browser',
        async () => {
          await load(page, copied as string);
          await page.waitForTimeout(1500);
          const got = await viewState(page);
          const dark = await looksDark(page);
          const rail = await page.evaluate(() =>
            [...document.querySelectorAll('[data-sidebar-next-item]')].map(
              (el) => el.getAttribute('data-sidebar-next-item') ?? ''
            )
          );
          await shot(page, 's-restored');
          const problems = compare('restored', got, {
            brandKit: 'kira',
            lang: locale,
            focus: 'stage',
            hash: route(new URL(copied as string).hash),
          });
          if (!dark.dark) problems.push(`not dark: ${dark.rgb}`);
          if (rail.includes('crm')) problems.push('crm in the rail');
          if (rail.join() !== sourceRail.join())
            problems.push(`rail ${rail.join()} ≠ ${sourceRail.join()}`);
          if (!new URL(page.url()).searchParams.has('s'))
            problems.push('code left the address');
          if (problems.length) throw new Error(problems.join('; '));
          return `${got.brandKit}, background ${dark.rgb} (source ${sourceDark?.rgb}), lang ${got.lang}, focus ${got.focus}, ${got.hash}, rail without crm`;
        }
      );
      await step('three reloads: same state, no reload loop', async () => {
        const first = linkState(page.url());
        const payloads: string[] = [];
        for (let round = 0; round < 3; round += 1) {
          const before = navigations;
          await page.reload({ waitUntil: 'domcontentloaded' });
          await waitForDemo(page, 400, 120_000);
          await page.waitForTimeout(2500);
          const extra = navigations - before;
          if (extra !== 1)
            throw new Error(`reload ${round + 1}: ${extra} document loads`);
          payloads.push(JSON.stringify(linkState(page.url()).payload));
        }
        const want = JSON.stringify(first.payload);
        if (payloads.some((entry) => entry !== want))
          throw new Error(`payload changed: ${payloads.join(' | ')}`);
        const got = await viewState(page);
        if (got.brandKit !== 'kira' || got.focus !== 'stage')
          throw new Error(`after reloads ${JSON.stringify(got)}`);
        return `1 document load per reload, payload stable, ${got.hash}`;
      });
    } finally {
      await context.close();
    }
  }

  // 7. A custom kit made in the Branding Studio travels with the code.
  let kitLink: string | undefined;
  {
    const context = await fresh();
    const page = await context.newPage();
    try {
      await step(
        'Branding Studio: an imported kit goes into the code',
        async () => {
          await load(
            page,
            `${baseUrl}?demo-tools&demo-locale=${locale}#/branding-studio`
          );
          await page
            .getByRole('button', { name: 'Logo Studio', exact: true })
            .first()
            .click({ timeout: 30_000 });
          const zone = page.getByRole('group', {
            name:
              locale === 'de'
                ? 'Kit-JSON hier ablegen'
                : 'Drop the kit JSON here',
          });
          await zone.waitFor({ state: 'attached', timeout: 30_000 });
          await zone.locator('input[type=file]').setInputFiles({
            name: 'kit.json',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify(SHARE_KIT)),
          });
          await page.waitForFunction(
            () =>
              document.documentElement.dataset.brandKit?.startsWith(
                'e2e-share'
              ),
            undefined,
            { timeout: 15_000 }
          );
          const state = await waitForAddress(
            page,
            (it) => it.payload?.kit?.name === SHARE_KIT.name,
            15_000
          );
          await shot(page, 's-studio-kit');
          const url = new URL(page.url());
          url.searchParams.delete('demo-tools');
          url.hash = '#/tasks';
          kitLink = url.href.replace(/=(?=&|$)/g, '');
          const kit = state.payload?.kit as Record<string, unknown> | undefined;
          return `${noteCode(report, 'custom kit', page.url())}, kit "${kit?.name}" primary ${(kit?.colors as Record<string, string> | undefined)?.primary}`;
        }
      );
    } finally {
      await context.close();
    }
  }
  if (kitLink) {
    const context = await fresh();
    const page = await context.newPage();
    try {
      await step('the custom kit opens in a fresh browser', async () => {
        await load(page, kitLink as string);
        await page.waitForTimeout(1500);
        const got = await viewState(page);
        const facts = await page.evaluate(() => ({
          title: document.title,
          named: document.body.innerText.includes('Sharewerk'),
        }));
        await shot(page, 's-custom-kit');
        if (!got.brandKit?.startsWith('e2e-share'))
          throw new Error(`kit ${got.brandKit}, title ${facts.title}`);
        if (got.search.includes('demo-tools'))
          throw new Error('address gained demo-tools');
        return `kit ${got.brandKit}, title "${facts.title}", app name shown ${facts.named}, ${got.hash}`;
      });
    } finally {
      await context.close();
    }
  }

  // 8. A broken code: the plain app, one toast, no page error.
  {
    const context = await fresh();
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    try {
      await step('a corrupt code opens the plain app', async () => {
        await load(
          page,
          `${baseUrl}?s=zNOT-a-real_code&demo-locale=${locale}#/tasks`
        );
        const toast = page.getByText(UNREADABLE[locale]);
        const shown = await toast
          .first()
          .waitFor({ state: 'visible', timeout: 20_000 })
          .then(() => true)
          .catch(() => false);
        const got = await viewState(page);
        await shot(page, 's-corrupt');
        const toasts = await toast.count();
        const problems: string[] = [];
        if (errors.length) problems.push(`page errors: ${errors.join(' | ')}`);
        if (new URL(page.url()).searchParams.get('s') === 'zNOT-a-real_code')
          problems.push('broken code kept');
        if (got.brandKit && got.brandKit !== 'macro-original')
          problems.push(`kit ${got.brandKit}`);
        if (!got.hash.startsWith('#/tasks')) problems.push(`hash ${got.hash}`);
        if (!shown) problems.push('no toast');
        if (toasts > 1) problems.push(`${toasts} toasts`);
        if (problems.length) throw new Error(problems.join('; '));
        return `toast shown once, kit ${got.brandKit ?? 'none'}, ${got.search || 'plain'} ${got.hash}`;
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
          codes: [],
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
      codes: entry.codes,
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
