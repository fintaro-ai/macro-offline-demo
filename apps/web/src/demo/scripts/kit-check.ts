/**
 * Browser check for a UI kit variant: the browser half of the kit contract
 * (`variants/kits.test.ts` is the mechanical half). Built on `smoke.ts`.
 *
 *   bun src/demo/scripts/kit-check.ts http://localhost:3006/app/ \
 *     --kit=<variant id> [--viewport=desktop|tablet|phone] [--locale=de|en] \
 *     [--theme=light|dark] [--brand=<demo-brand>] [--plain] \
 *     [--strict] [--budgets] [--out=<screenshot dir>] [--json=<report file>]
 *
 * Opens `?demo-ui=<id>` in a fresh context (every request leaving the page
 * is aborted and recorded) and waits for the kit root
 * (`[data-demo-variant=<id>]`) and its frame's ready. It records, from the
 * page's own messages:
 *
 * - `paintedMs` / `readyMs`: from the live frame's address being set to its
 *   `VARIANT_PAINTED` / `FRAME_READY`;
 * - for every visible launcher entry (`[data-kit-launch]`, with `data-kind`
 *   `native` for a kit view): the time from the press to the frame
 *   reporting it in front (a window desktop: the module's window active and
 *   not minimized in `VARIANT_WINDOWS`; a tab or pane layout: the module
 *   active in `VARIANT_NAV`, a kit view's entry `aria-current`). On a window
 *   desktop the first four windows stay open; later ones are closed again
 *   (a `close` window op) so the soft cap never asks;
 * - the JS heap after a forced GC at boot, with four modules visited and at
 *   the end, with the number of windows open each time;
 * - that the page holds exactly one live frame and no frame shows Macro's
 *   own sidebar; requests that left the page, page errors and console
 *   errors.
 *
 * `--plain` also opens the plain demo URL in a fresh context and checks it
 * shows no kit. `--strict` exits 1 on a request that left the page, a page
 * error, a second frame, Macro's sidebar in a frame, an entry that never
 * came to the front, or a kit on the plain URL. `--budgets` compares the
 * numbers with `KIT_BUDGETS` (`variants/kit/contract.ts`; meant for a static
 * build) and exits 1 when one is over.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Browser, Page } from 'playwright';
import { KIT_BUDGETS, type KitBudget } from '../variants/kit/contract';
import {
  demoUrl,
  loadPlaywright,
  openDemoContext,
  waitForDemo,
  waitForQuiet,
} from './smoke';

type Viewport = 'desktop' | 'tablet' | 'phone';
type Theme = 'light' | 'dark';

export type KitCheckOptions = {
  baseUrl: string;
  /** The variant id (`registry.ts`). */
  kit: string;
  viewport: Viewport;
  locale?: 'de' | 'en';
  theme?: Theme;
  brand?: string;
  plain?: boolean;
  outDir: string;
  timeoutMs?: number;
};

export type LaunchResult = {
  id: string;
  kind: 'live' | 'native';
  /** From the press to the frame reporting it in front; null on timeout. */
  ms: number | null;
  outcome: 'front' | 'already' | 'timeout';
  windows: number;
};

export type HeapPoint = { at: string; mb: number; windows: number };

export type KitCheckReport = {
  baseUrl: string;
  kit: string;
  viewport: Viewport;
  locale: string;
  theme: Theme;
  brand?: string;
  layout: string | null;
  kitViewport: string | null;
  bootMs: number;
  paintedMs: number | null;
  readyMs: number | null;
  launches: LaunchResult[];
  heap: HeapPoint[];
  liveFrames: number;
  sidebarInFrame: boolean;
  plainShowsKit?: boolean;
  externalRequests: string[];
  pageErrors: string[];
  consoleErrors: string[];
  screenshots: string[];
  failures: string[];
  overBudget: string[];
};

/** A tablet: between the phone width (700 px) and the desktop (1200 px). */
const TABLET = { width: 1100, height: 820 };

const LAUNCH_TIMEOUT_MS = 8_000;
const KEEP_WINDOWS = 4;

/**
 * Runs in every document of the page before its scripts: the top document
 * records when the live frame's address is set and the frame's messages
 * (painted, ready, nav, windows) with their times.
 */
function recordKitMessages(): void {
  if (window.top !== window) return;
  type Seen = { t: number; data: Record<string, unknown> };
  const state = {
    frameSet: [] as number[],
    painted: [] as number[],
    ready: [] as number[],
    nav: undefined as Seen | undefined,
    windows: undefined as Seen | undefined,
  };
  Object.assign(window, { __kitCheck: state });
  const isLiveFrame = (source: MessageEventSource | null) =>
    [
      ...document.querySelectorAll<HTMLIFrameElement>(
        'iframe[data-kit-live-frame]'
      ),
    ].some((frame) => frame.contentWindow === source);
  window.addEventListener(
    'message',
    (event) => {
      if (!isLiveFrame(event.source)) return;
      const data = event.data as Record<string, unknown> | null;
      const now = performance.now();
      if (data?.type === 'macro:demo-variant-painted') state.painted.push(now);
      if (data?.type === 'macro:demo-frame-ready') state.ready.push(now);
      if (data?.type === 'macro:demo-variant-nav') state.nav = { t: now, data };
      if (data?.type === 'macro:demo-variant-windows')
        state.windows = { t: now, data };
    },
    true
  );
  new MutationObserver((records) => {
    for (const record of records) {
      const target = record.target as Element;
      if (
        target.matches?.('iframe[data-kit-live-frame]') &&
        target.getAttribute('src')
      )
        state.frameSet.push(performance.now());
    }
  }).observe(document, {
    subtree: true,
    attributes: true,
    attributeFilter: ['src'],
  });
}

function kitUrl(options: KitCheckOptions): string {
  const url = new URL(
    demoUrl(
      { baseUrl: options.baseUrl, locale: options.locale, reset: true },
      `/variants/${options.kit}`
    )
  );
  url.searchParams.set('demo-ui', options.kit);
  if (options.theme) url.searchParams.set('demo-theme', options.theme);
  if (options.brand) url.searchParams.set('demo-brand', options.brand);
  return url.href.replace(/=(?=&|#|$)/g, '');
}

async function heapMb(page: Page): Promise<number> {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('HeapProfiler.collectGarbage');
    const usage = await cdp.send('Runtime.getHeapUsage');
    return Math.round(usage.usedSize / 1_048_576);
  } finally {
    await cdp.detach();
  }
}

/** The windows the frame reported last (a window desktop only). */
async function windowCount(page: Page): Promise<number> {
  return page.evaluate(() => {
    const state = (
      window as unknown as {
        __kitCheck?: { windows?: { data: { windows?: unknown[] } } };
      }
    ).__kitCheck;
    return state?.windows?.data.windows?.length ?? 0;
  });
}

async function launchEntries(
  page: Page
): Promise<Array<{ id: string; kind: 'live' | 'native' }>> {
  return page.$$eval('[data-kit-launch]', (elements) =>
    elements
      .filter((element) => {
        const box = element.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && !element.closest('dialog');
      })
      .map((element) => ({
        id: element.getAttribute('data-kit-launch') ?? '',
        kind:
          element.getAttribute('data-kind') === 'native'
            ? ('native' as const)
            : ('live' as const),
      }))
      .filter(
        (entry, index, all) =>
          all.findIndex((each) => each.id === entry.id) === index
      )
  );
}

/**
 * Presses entry `id` and waits until the frame reports it in front. Runs in
 * the page, so the time is the page's own.
 */
async function pressEntry(
  page: Page,
  id: string,
  kind: 'live' | 'native',
  windowsLayout: boolean
): Promise<{ ms: number | null; outcome: LaunchResult['outcome'] }> {
  return page.evaluate(
    async ({ id, kind, windowsLayout, timeoutMs }) => {
      type Win = {
        pane: string;
        viewId?: string;
        native?: string;
        active: boolean;
        state: string;
      };
      type Seen = { t: number; data: Record<string, unknown> };
      const state = (
        window as unknown as { __kitCheck: { nav?: Seen; windows?: Seen } }
      ).__kitCheck;
      const entry = document.querySelector<HTMLElement>(
        `[data-kit-launch="${id}"]`
      );
      if (!entry) return { ms: null, outcome: 'timeout' as const };
      const inFront = (): boolean => {
        if (windowsLayout) {
          const windows = (state.windows?.data.windows ?? []) as Win[];
          return windows.some(
            (win) =>
              (win.viewId === id || win.native === id) &&
              win.active &&
              win.state !== 'min'
          );
        }
        if (kind === 'native')
          return entry.getAttribute('aria-current') === 'page';
        return state.nav?.data.active === id;
      };
      const already = inFront();
      const started = performance.now();
      entry.click();
      const reportedSince = () => {
        if (windowsLayout) return (state.windows?.t ?? 0) > started;
        if (kind === 'native') return true;
        return (state.nav?.t ?? 0) > started;
      };
      while (performance.now() - started < timeoutMs) {
        if (inFront() && (reportedSince() || already)) {
          const reportedAt = windowsLayout
            ? state.windows?.t
            : kind === 'native'
              ? undefined
              : state.nav?.t;
          const at =
            reportedAt && reportedAt > started ? reportedAt : performance.now();
          return {
            ms: Math.round(at - started),
            outcome:
              already && !reportedSince()
                ? ('already' as const)
                : ('front' as const),
          };
        }
        await new Promise((done) => setTimeout(done, 10));
      }
      return { ms: null, outcome: 'timeout' as const };
    },
    { id, kind, windowsLayout, timeoutMs: LAUNCH_TIMEOUT_MS }
  );
}

/** Closes the window in front with a `close` window op, as the launcher would. */
async function closeFrontWindow(page: Page): Promise<void> {
  await page.evaluate(async () => {
    type Win = { pane: string; active: boolean };
    type Seen = { t: number; data: Record<string, unknown> };
    const state = (window as unknown as { __kitCheck: { windows?: Seen } })
      .__kitCheck;
    const front = ((state.windows?.data.windows ?? []) as Win[]).find(
      (win) => win.active
    );
    const frame = document.querySelector<HTMLIFrameElement>(
      'iframe[data-kit-live-frame]'
    );
    if (!front || !frame?.contentWindow) return;
    const sent = performance.now();
    frame.contentWindow.postMessage(
      { type: 'macro:demo-variant-window', op: 'close', pane: front.pane },
      location.origin
    );
    while (performance.now() - sent < 2_000) {
      const windows = (state.windows?.data.windows ?? []) as Win[];
      if (
        (state.windows?.t ?? 0) > sent &&
        !windows.some((win) => win.pane === front.pane)
      )
        return;
      await new Promise((done) => setTimeout(done, 20));
    }
  });
  await page.waitForTimeout(450);
}

async function frameShowsSidebar(page: Page): Promise<boolean> {
  for (const frame of page.frames()) {
    if (!frame.url().includes('demo-variant-frame')) continue;
    const found = await frame
      .evaluate(() =>
        Boolean(document.querySelector('[data-ui="single-sidebar"]'))
      )
      .catch(() => false);
    if (found) return true;
  }
  return false;
}

async function plainShowsKit(
  browser: Browser,
  options: KitCheckOptions
): Promise<boolean> {
  const { context } = await openDemoContext(browser, {
    baseUrl: options.baseUrl,
    viewport: options.viewport === 'phone' ? 'phone' : 'desktop',
    locale: options.locale,
  });
  try {
    const page = await context.newPage();
    await page.goto(options.baseUrl, { waitUntil: 'domcontentloaded' });
    await waitForDemo(page, 600, options.timeoutMs ?? 120_000);
    return page.evaluate(() =>
      Boolean(document.querySelector('[data-kit], [data-demo-variant]'))
    );
  } finally {
    await context.close();
  }
}

function budgetFailures(report: KitCheckReport): string[] {
  const over: string[] = [];
  const check = (
    budget: KitBudget,
    value: number | null | undefined,
    what: string
  ) => {
    if (value === null || value === undefined) return;
    if (value > KIT_BUDGETS[budget])
      over.push(`${what}: ${value} > ${KIT_BUDGETS[budget]} (${budget})`);
  };
  check('paintedMs', report.paintedMs, 'painted');
  check('readyMs', report.readyMs, 'ready');
  for (const launch of report.launches) {
    if (launch.outcome !== 'front') continue;
    check(
      launch.kind === 'native' ? 'nativeMs' : 'openMs',
      launch.ms,
      `open ${launch.id}`
    );
  }
  const boot = report.heap.find((point) => point.at === 'boot');
  if (boot && boot.windows <= 1) check('heapOneMb', boot.mb, 'heap at boot');
  const four = report.heap.find((point) => point.at === 'four');
  if (four)
    check('heapFourMb', four.mb, `heap with ${four.windows || 4} modules`);
  return over;
}

export async function runKitCheck(
  options: KitCheckOptions,
  browser?: Browser
): Promise<KitCheckReport> {
  const owned = !browser;
  const activeBrowser = browser ?? (await loadPlaywright().chromium.launch());
  const theme = options.theme ?? 'light';
  const { context, collector } = await openDemoContext(activeBrowser, {
    baseUrl: options.baseUrl,
    viewport: options.viewport === 'phone' ? 'phone' : 'desktop',
    locale: options.locale,
  });
  await context.addInitScript(recordKitMessages);
  const prefix = `${options.kit}-${options.viewport}-${options.locale ?? 'default'}-${theme}${options.brand ? `-${options.brand}` : ''}`;
  const screenshots: string[] = [];
  mkdirSync(options.outDir, { recursive: true });
  const shoot = async (page: Page, name: string) => {
    const file = join(options.outDir, `${prefix}-${name}.png`);
    await page.screenshot({ path: file }).catch(() => undefined);
    screenshots.push(file);
  };

  try {
    const page = await context.newPage();
    if (options.viewport === 'tablet') await page.setViewportSize(TABLET);
    await page.emulateMedia({ colorScheme: theme });
    const started = Date.now();
    await page.goto(kitUrl(options), {
      waitUntil: 'domcontentloaded',
      timeout: options.timeoutMs ?? 120_000,
    });
    await page.waitForSelector(`[data-demo-variant="${options.kit}"]`, {
      timeout: options.timeoutMs ?? 120_000,
    });
    await page
      .waitForFunction(
        () =>
          ((window as unknown as { __kitCheck?: { ready: number[] } })
            .__kitCheck?.ready.length ?? 0) > 0,
        undefined,
        { timeout: 30_000 }
      )
      .catch(() => undefined);
    const bootMs = Date.now() - started;
    await waitForQuiet(page, 600, 20_000);

    const timing = await page.evaluate(() => {
      const state = (
        window as unknown as {
          __kitCheck: {
            frameSet: number[];
            painted: number[];
            ready: number[];
          };
        }
      ).__kitCheck;
      const set = state.frameSet[0];
      const since = (at: number | undefined) =>
        set !== undefined && at !== undefined ? Math.round(at - set) : null;
      return { painted: since(state.painted[0]), ready: since(state.ready[0]) };
    });
    const root = await page.$eval(
      `[data-demo-variant="${options.kit}"]`,
      (element) => ({
        layout: element.getAttribute('data-kit-layout'),
        viewport: element.getAttribute('data-kit-viewport'),
      })
    );
    const windowsLayout =
      root.layout === 'windows' && root.viewport !== 'phone';
    await shoot(page, 'boot');

    const heap: HeapPoint[] = [
      { at: 'boot', mb: await heapMb(page), windows: await windowCount(page) },
    ];
    const launches: LaunchResult[] = [];
    const entries = await launchEntries(page);
    const live = entries.filter((entry) => entry.kind === 'live');
    const ordered = [
      ...live,
      ...entries.filter((entry) => entry.kind === 'native'),
    ];
    for (const [index, entry] of ordered.entries()) {
      const before = await windowCount(page);
      const result = await pressEntry(
        page,
        entry.id,
        entry.kind,
        windowsLayout
      );
      // Let the window's motion and the frame's report settle.
      await page.waitForTimeout(windowsLayout ? 500 : 300);
      launches.push({ ...entry, ...result, windows: await windowCount(page) });
      if (index === Math.min(KEEP_WINDOWS, live.length) - 1) {
        await waitForQuiet(page, 600, 15_000);
        heap.push({
          at: 'four',
          mb: await heapMb(page),
          windows: await windowCount(page),
        });
        await shoot(page, 'four');
      }
      if (
        entry.kind === 'native' &&
        !screenshots.some((file) => file.endsWith('-native.png'))
      )
        await shoot(page, 'native');
      const opened = (await windowCount(page)) > before;
      if (windowsLayout && opened && index >= KEEP_WINDOWS)
        await closeFrontWindow(page);
    }
    await waitForQuiet(page, 600, 15_000);
    heap.push({
      at: 'end',
      mb: await heapMb(page),
      windows: await windowCount(page),
    });
    await shoot(page, 'end');

    const liveFrames = await page.$$eval(
      'iframe[data-kit-live-frame]',
      (frames) => frames.length
    );
    const sidebarInFrame = await frameShowsSidebar(page);
    const plain = options.plain
      ? await plainShowsKit(activeBrowser, options)
      : undefined;

    const report: KitCheckReport = {
      baseUrl: options.baseUrl,
      kit: options.kit,
      viewport: options.viewport,
      locale: options.locale ?? 'default',
      theme,
      brand: options.brand,
      layout: root.layout,
      kitViewport: root.viewport,
      bootMs,
      paintedMs: timing.painted,
      readyMs: timing.ready,
      launches,
      heap,
      liveFrames,
      sidebarInFrame,
      plainShowsKit: plain,
      externalRequests: [...collector.externalRequests],
      pageErrors: [...collector.pageErrors],
      consoleErrors: [...collector.consoleErrors],
      screenshots,
      failures: [],
      overBudget: [],
    };
    report.failures = [
      ...report.externalRequests.map((request) => `left the page: ${request}`),
      ...report.pageErrors.map((error) => `page error: ${error}`),
      ...(liveFrames === 1 ? [] : [`${liveFrames} live frames, not 1`]),
      ...(sidebarInFrame ? ["Macro's sidebar shows in a frame"] : []),
      ...(report.readyMs === null ? ['the frame never said it was ready'] : []),
      ...launches
        .filter((launch) => launch.outcome === 'timeout')
        .map((launch) => `${launch.id} never came to the front`),
      ...(plain ? ['the plain URL shows a kit'] : []),
    ];
    report.overBudget = budgetFailures(report);
    return report;
  } finally {
    await context.close();
    if (owned) await activeBrowser.close();
  }
}

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

async function main(): Promise<void> {
  const baseUrl = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
  const kit = argument('kit');
  if (!baseUrl || !kit) {
    console.error(
      'usage: bun src/demo/scripts/kit-check.ts <demo URL> --kit=<variant id> [options]'
    );
    process.exit(2);
  }
  const viewport = argument('viewport');
  const locale = argument('locale');
  const theme = argument('theme');
  const report = await runKitCheck({
    baseUrl,
    kit,
    viewport:
      viewport === 'phone' || viewport === 'tablet' ? viewport : 'desktop',
    locale: locale === 'de' || locale === 'en' ? locale : undefined,
    theme: theme === 'dark' ? 'dark' : 'light',
    brand: argument('brand'),
    plain: process.argv.includes('--plain'),
    outDir: resolve(argument('out') ?? 'demo-kit-check'),
  });

  const json = JSON.stringify(report, null, 2);
  const target = argument('json');
  if (target) writeFileSync(resolve(target), `${json}\n`);
  console.log(json);
  const budgets = process.argv.includes('--budgets');
  if (report.failures.length)
    console.error(`kit-check: ${report.failures.length} failure(s)`);
  if (budgets && report.overBudget.length)
    console.error(`kit-check: over budget: ${report.overBudget.join('; ')}`);
  if (
    (process.argv.includes('--strict') && report.failures.length) ||
    (budgets && report.overBudget.length)
  )
    process.exit(1);
}

if (import.meta.main) await main();
