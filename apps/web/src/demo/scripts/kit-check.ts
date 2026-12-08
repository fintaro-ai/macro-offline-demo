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
 *   active in `VARIANT_NAV`, a kit view's entry `aria-current`); for a kit
 *   view also `paintedMs`, from the press to its `[data-kit-view=<id>]`
 *   root drawn with content (on the page, or in the frame on a window
 *   desktop) and two animation frames;
 * - on a window desktop: the windows mail, tasks, calendar and board opened
 *   first (heap point `four`), then a window-op pass over them (focus,
 *   minimize, restore, maximize, restore, snap left, overview on and off,
 *   show desktop on and off) with the time from each op sent to the frame
 *   reporting its effect, and every `[data-split-pane]` wrapper, its first
 *   child and its content root tagged before and checked after (`remounts`:
 *   a node left the document or another took its place); then more windows
 *   up to eight (heap point `eight`), later ones closed again (a `close`
 *   window op) so the soft cap never asks;
 * - in a tab or pane layout: the heap with four modules visited (`four`);
 * - the JS heap after a forced GC at boot and at the end, with the windows
 *   open each time;
 * - that the page holds exactly one live frame and no frame draws Macro's
 *   own navigation (sidebar, rail or phone dock); requests that left the
 *   page, page errors and console errors.
 *
 * `--plain` also opens the plain demo URL in a fresh context and checks it
 * shows no kit. `--strict` exits 1 on a request that left the page, a page
 * error, a second frame, Macro's navigation in a frame, an entry that never
 * came to the front, a window that remounted during the window ops, a
 * window op without effect on the desktop, or a kit on the plain URL.
 * `--budgets` compares the numbers with the kit's budgets (`kitBudgets` in
 * `variants/kit/contract.ts`: `KIT_BUDGETS` and the kit's overrides; meant
 * for a static build) and exits 1 when one is over.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Browser, Page } from 'playwright';
import { type KitBudget, kitBudgets } from '../variants/kit/contract';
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
  /**
   * A kit view: from the press to its `[data-kit-view]` root drawn with
   * content, two animation frames later; null on timeout.
   */
  paintedMs?: number | null;
};

export type HeapPoint = {
  at: string;
  mb: number;
  windows: number;
  /** The modules and kit views open (a window desktop) or visited. */
  modules: string[];
};

export type WindowOpResult = {
  op: string;
  /** From the op sent to the frame reporting its effect; null without one. */
  ms: number | null;
  /** `already`: the windows were that way before the op. */
  outcome: 'reacted' | 'already' | 'timeout';
};

export type KitCheckReport = {
  baseUrl: string;
  kit: string;
  /** The kit the variant draws (`data-kit`), whose budgets apply. */
  kitId: string | null;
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
  /** The window-op pass (a window desktop only). */
  windowOps: WindowOpResult[];
  /** Windows that remounted during the window ops; null without the pass. */
  remounts: number | null;
  remounted: string[];
  liveFrames: number;
  /** The selector of Macro's navigation found in a frame, if any. */
  macroNavInFrame: string | null;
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
/** Modules visited before the heap point `four` in a tab or pane layout. */
const KEEP_MODULES = 4;
/** A window desktop's first four windows, in this order (plan 1.9). */
const FIRST_WINDOWS = ['mail', 'tasks', 'calendar', 'board'];
/** Windows a desktop keeps open for the heap point `eight`. */
const KEEP_WINDOWS = 8;
/** How long a window op may take to show in the frame's report. */
const WINDOW_OP_TIMEOUT_MS = 1_000;
/** A window's motion settling after an op (motion runs at most 420 ms). */
const WINDOW_OP_SETTLE_MS = 450;

/** Macro's own navigation, which a kit's frame never draws. */
const MACRO_NAV_SELECTORS = [
  '[data-ui="single-sidebar"]',
  '[data-ui="sidebar-rail"]',
  // The phone dock: the dock region's islands (other islands are page parts).
  '[data-float-region="dock"] [data-mobile-dock-island]',
];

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
  return (await windowModules(page)).length;
}

/** What each window the frame reported last shows (module or kit view). */
async function windowModules(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    type Win = { pane: string; viewId?: string; native?: string };
    const state = (
      window as unknown as {
        __kitCheck?: { windows?: { data: { windows?: Win[] } } };
      }
    ).__kitCheck;
    return (state?.windows?.data.windows ?? []).map(
      (win) => win.native ?? win.viewId ?? win.pane
    );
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
): Promise<Pick<LaunchResult, 'ms' | 'outcome' | 'paintedMs'>> {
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
      const frame = document.querySelector<HTMLIFrameElement>(
        'iframe[data-kit-live-frame]'
      );
      const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
      /** The kit view's roots in `host` that are not hidden. */
      const roots = (host: Document): HTMLElement[] =>
        [
          ...host.querySelectorAll<HTMLElement>(`[data-kit-view="${id}"]`),
        ].filter((element) => !element.closest('[hidden], [data-parked]'));
      /**
       * A kit view counts as painted once its root (`[data-kit-view]`) is
       * shown with content, two animation frames later. A kit draws its own
       * views on the page, also above a window desktop's frame; Warmthunder's
       * window desktop draws them as windows inside the frame. The page is
       * looked at first.
       */
      const painted = async (started: number): Promise<number | null> => {
        const hosts: Array<[Document, Window]> = [[document, window]];
        if (windowsLayout && frame?.contentDocument && frame.contentWindow)
          hosts.push([frame.contentDocument, frame.contentWindow]);
        while (performance.now() - started < timeoutMs) {
          for (const [host, view] of hosts) {
            const root = roots(host).find((element) => {
              const box = element.getBoundingClientRect();
              return (
                element.firstElementChild !== null &&
                box.width > 0 &&
                box.height > 0
              );
            });
            if (root) {
              await new Promise((done) => view.requestAnimationFrame(done));
              await new Promise((done) => view.requestAnimationFrame(done));
              return Math.round(performance.now() - started);
            }
          }
          await sleep(5);
        }
        return null;
      };
      /** A kit view drawn on the page: its entry current, its root there. */
      const onPage = (): boolean =>
        kind === 'native' &&
        entry.getAttribute('aria-current') === 'page' &&
        (!windowsLayout || roots(document).length > 0);
      const inWindow = (): boolean => {
        const windows = (state.windows?.data.windows ?? []) as Win[];
        return windows.some(
          (win) =>
            (win.viewId === id || win.native === id) &&
            win.active &&
            win.state !== 'min'
        );
      };
      const inFront = (): boolean => {
        if (windowsLayout) return inWindow() || onPage();
        if (kind === 'native') return onPage();
        return state.nav?.data.active === id;
      };
      const already = inFront();
      const started = performance.now();
      entry.click();
      const reportedSince = () => {
        if (windowsLayout && inWindow())
          return (state.windows?.t ?? 0) > started;
        if (kind === 'native') return true;
        if (windowsLayout) return (state.windows?.t ?? 0) > started;
        return (state.nav?.t ?? 0) > started;
      };
      while (performance.now() - started < timeoutMs) {
        if (inFront() && (reportedSince() || already)) {
          const reportedAt =
            windowsLayout && inWindow()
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
            ...(kind === 'native'
              ? { paintedMs: await painted(started) }
              : undefined),
          };
        }
        await sleep(10);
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

/** The first of Macro's navigation selectors a kit's frame draws, if any. */
async function macroNavInFrame(page: Page): Promise<string | null> {
  for (const frame of page.frames()) {
    if (!frame.url().includes('demo-variant-frame')) continue;
    const found = await frame
      .evaluate(
        (selectors) =>
          selectors.find((selector) => document.querySelector(selector)) ??
          null,
        MACRO_NAV_SELECTORS
      )
      .catch(() => null);
    if (found) return found;
  }
  return null;
}

/**
 * The window-op pass on a window desktop. Tags every `[data-split-pane]`
 * wrapper in the frame, its first child and its content root, sends focus,
 * minimize, restore, maximize, restore, snap left, overview on and off and
 * show desktop on and off for a window behind the front one (each waits
 * for the frame's report showing its effect, then for the motion), and
 * names the panes whose tagged nodes left the document or were replaced.
 */
async function windowOpPass(
  page: Page
): Promise<{ ops: WindowOpResult[]; remounted: string[] }> {
  return page.evaluate(
    async ({ timeoutMs, settleMs }) => {
      type Win = { pane: string; active: boolean; state: string; snap: string };
      type Report = { windows?: Win[]; overview?: boolean; desktop?: boolean };
      type Seen = { t: number; data: Report };
      const state = (window as unknown as { __kitCheck: { windows?: Seen } })
        .__kitCheck;
      const frame = document.querySelector<HTMLIFrameElement>(
        'iframe[data-kit-live-frame]'
      );
      const doc = frame?.contentDocument;
      const target = frame?.contentWindow;
      if (!doc || !target) return { ops: [], remounted: [] };
      const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
      const contentOf = (wrapper: Element) =>
        wrapper.querySelector(':scope > .kit-float-body > *');
      const tagged = [
        ...doc.querySelectorAll<HTMLElement>('[data-split-pane]'),
      ].map((wrapper) => ({
        pane: wrapper.getAttribute('data-split-pane') ?? '',
        wrapper,
        first: wrapper.firstElementChild,
        content: contentOf(wrapper),
      }));

      const report = (): Report => state.windows?.data ?? {};
      const windows = report().windows ?? [];
      const pane = (
        windows.find((win) => !win.active && win.state !== 'min') ??
        windows.find((win) => !win.active) ??
        windows[0]
      )?.pane;
      if (!pane) return { ops: [], remounted: [] };
      const win = (current: Report) =>
        current.windows?.find((each) => each.pane === pane);
      const steps: Array<{
        name: string;
        op: Record<string, unknown>;
        done: (current: Report) => boolean;
      }> = [
        {
          name: 'focus',
          op: { op: 'focus', pane },
          done: (current) => win(current)?.active === true,
        },
        {
          name: 'minimize',
          op: { op: 'minimize', pane },
          done: (current) => win(current)?.state === 'min',
        },
        {
          name: 'restore',
          op: { op: 'restore', pane },
          done: (current) =>
            win(current)?.state !== 'min' && win(current)?.active === true,
        },
        {
          // Unmeasured when the window is normal already; a window that
          // opened maximized gets a free box first, so maximize changes it.
          name: 'restore to normal',
          op: { op: 'restore', pane },
          done: (current) => win(current)?.state === 'normal',
        },
        {
          name: 'maximize',
          op: { op: 'maximize', pane },
          done: (current) => win(current)?.state === 'max',
        },
        {
          name: 'restore from maximized',
          op: { op: 'restore', pane },
          done: (current) => win(current)?.state === 'normal',
        },
        {
          name: 'snap left',
          op: { op: 'snap', pane, zone: 'left' },
          done: (current) => win(current)?.snap === 'left',
        },
        {
          name: 'overview on',
          op: { op: 'overview', on: true },
          done: (current) => current.overview === true,
        },
        {
          name: 'overview off',
          op: { op: 'overview', on: false },
          done: (current) => current.overview !== true,
        },
        {
          name: 'desktop on',
          op: { op: 'desktop', on: true },
          done: (current) => current.desktop === true,
        },
        {
          name: 'desktop off',
          op: { op: 'desktop', on: false },
          done: (current) => current.desktop !== true,
        },
      ];
      const ops: Array<{
        op: string;
        ms: number | null;
        outcome: 'reacted' | 'already' | 'timeout';
      }> = [];
      for (const step of steps) {
        if (step.done(report())) {
          ops.push({ op: step.name, ms: null, outcome: 'already' });
          continue;
        }
        const sent = performance.now();
        target.postMessage(
          { type: 'macro:demo-variant-window', ...step.op },
          location.origin
        );
        let result: (typeof ops)[number] = {
          op: step.name,
          ms: null,
          outcome: 'timeout',
        };
        while (performance.now() - sent < timeoutMs) {
          const seen = state.windows;
          if (seen && seen.t > sent && step.done(seen.data)) {
            result = {
              op: step.name,
              ms: Math.round(seen.t - sent),
              outcome: 'reacted',
            };
            break;
          }
          await sleep(2);
        }
        ops.push(result);
        await sleep(settleMs);
      }

      const remounted = tagged
        .filter(({ pane: id, wrapper, first, content }) => {
          const now = [
            ...doc.querySelectorAll<HTMLElement>('[data-split-pane]'),
          ].find((each) => each.getAttribute('data-split-pane') === id);
          return (
            now !== wrapper ||
            !wrapper.isConnected ||
            (first !== null && !first.isConnected) ||
            (content !== null &&
              (!content.isConnected || contentOf(wrapper) !== content))
          );
        })
        .map(({ pane: id }) => id);
      return { ops, remounted };
    },
    { timeoutMs: WINDOW_OP_TIMEOUT_MS, settleMs: WINDOW_OP_SETTLE_MS }
  );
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
  const budgets = kitBudgets(report.kitId);
  const over: string[] = [];
  const check = (
    budget: KitBudget,
    value: number | null | undefined,
    what: string
  ) => {
    if (value === null || value === undefined) return;
    if (value > budgets[budget])
      over.push(`${what}: ${value} > ${budgets[budget]} (${budget})`);
  };
  check('paintedMs', report.paintedMs, 'painted');
  check('readyMs', report.readyMs, 'ready');
  for (const launch of report.launches) {
    if (launch.kind === 'native') {
      check('nativeMs', launch.paintedMs, `paint ${launch.id}`);
      continue;
    }
    if (launch.outcome === 'front')
      check('openMs', launch.ms, `open ${launch.id}`);
  }
  // The plan's 50 ms is for the ops on one window; overview and show
  // desktop move every window and are recorded, not budgeted.
  for (const op of report.windowOps)
    if (!/^(overview|desktop)/.test(op.op))
      check('windowOpMs', op.ms, `window op ${op.op}`);
  const at = (name: string) => report.heap.find((point) => point.at === name);
  const boot = at('boot');
  if (boot && boot.windows <= 1) check('heapOneMb', boot.mb, 'heap at boot');
  const four = at('four');
  if (four)
    check('heapFourMb', four.mb, `heap with ${four.modules.join(', ')}`);
  const eight = at('eight');
  if (eight)
    check('heapEightMb', eight.mb, `heap with ${eight.windows} windows`);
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
        kit: element.getAttribute('data-kit'),
        viewport: element.getAttribute('data-kit-viewport'),
      })
    );
    const windowsLayout =
      root.layout === 'windows' && root.viewport !== 'phone';
    await shoot(page, 'boot');

    const heap: HeapPoint[] = [];
    const heapPoint = async (at: string, visited?: string[]) => {
      if (at !== 'boot') await waitForQuiet(page, 600, 15_000);
      const open = await windowModules(page);
      heap.push({
        at,
        mb: await heapMb(page),
        windows: open.length,
        modules: windowsLayout || !visited ? open : visited,
      });
      if (at !== 'boot') await shoot(page, at);
    };
    await heapPoint('boot');
    const launches: LaunchResult[] = [];
    const press = async (entry: { id: string; kind: 'live' | 'native' }) => {
      const before = await windowCount(page);
      const result = await pressEntry(
        page,
        entry.id,
        entry.kind,
        windowsLayout
      );
      // Let the window's motion and the frame's report settle.
      await page.waitForTimeout(windowsLayout ? 500 : 300);
      const windows = await windowCount(page);
      launches.push({ ...entry, ...result, windows });
      if (
        entry.kind === 'native' &&
        !screenshots.some((file) => file.endsWith('-native.png'))
      )
        await shoot(page, 'native');
      return windows > before;
    };
    const entries = await launchEntries(page);
    const byKind = (list: typeof entries) => [
      ...list.filter((entry) => entry.kind === 'live'),
      ...list.filter((entry) => entry.kind === 'native'),
    ];
    let windowOps: WindowOpResult[] = [];
    let remounted: string[] | null = null;
    if (windowsLayout) {
      const first = [
        ...FIRST_WINDOWS.flatMap(
          (id) => entries.find((entry) => entry.id === id) ?? []
        ),
        ...entries.filter(
          (entry) => entry.kind === 'live' && !FIRST_WINDOWS.includes(entry.id)
        ),
      ].slice(0, 4);
      for (const entry of first) await press(entry);
      await heapPoint('four');
      const pass = await windowOpPass(page);
      windowOps = pass.ops;
      remounted = pass.remounted;
      await shoot(page, 'window-ops');
      let eight = false;
      for (const entry of byKind(
        entries.filter((entry) => !first.includes(entry))
      )) {
        const opened = await press(entry);
        if (!eight && (await windowCount(page)) >= KEEP_WINDOWS) {
          await heapPoint('eight');
          eight = true;
        } else if (eight && opened) await closeFrontWindow(page);
      }
    } else {
      const ordered = byKind(entries);
      const live = ordered.filter((entry) => entry.kind === 'live');
      for (const [index, entry] of ordered.entries()) {
        await press(entry);
        if (index === Math.min(KEEP_MODULES, live.length) - 1)
          await heapPoint(
            'four',
            live.slice(0, KEEP_MODULES).map((each) => each.id)
          );
      }
    }
    await heapPoint(
      'end',
      launches.map((launch) => launch.id)
    );

    const liveFrames = await page.$$eval(
      'iframe[data-kit-live-frame]',
      (frames) => frames.length
    );
    const macroNav = await macroNavInFrame(page);
    const plain = options.plain
      ? await plainShowsKit(activeBrowser, options)
      : undefined;

    const report: KitCheckReport = {
      baseUrl: options.baseUrl,
      kit: options.kit,
      kitId: root.kit,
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
      windowOps,
      remounts: remounted ? remounted.length : null,
      remounted: remounted ?? [],
      liveFrames,
      macroNavInFrame: macroNav,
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
      ...(macroNav
        ? [`Macro's navigation shows in a frame (${macroNav})`]
        : []),
      ...(remounted?.length
        ? [
            `${remounted.length} window(s) remounted during window ops: ${remounted.join(', ')}`,
          ]
        : []),
      ...(root.viewport === 'desktop'
        ? windowOps
            .filter((op) => op.outcome === 'timeout')
            .map((op) => `window op ${op.op} had no effect`)
        : []),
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
