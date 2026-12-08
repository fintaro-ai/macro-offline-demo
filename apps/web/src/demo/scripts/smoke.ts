/**
 * Smoke check for the offline demo, and the base of its end-to-end suite.
 *
 *   bun src/demo/scripts/smoke.ts http://localhost:3005 \
 *     [--routes=/home,/settings/account | --routes-file=routes.json] \
 *     [--viewport=desktop|phone] [--locale=de|en] \
 *     [--start=signed-in|onboarding|signed-out] [--reset] \
 *     [--out=<screenshot dir>] [--json=<report file>] [--strict]
 *
 * Opens the demo in Chromium, waits until it has loaded and gone quiet, then
 * visits each route (hash routes: `/home` is `#/home`) and prints one JSON
 * report: per route and in total, the requests that tried to leave the page
 * (all aborted), the demo's unhandled requests (`__MACRO_DEMO__.unhandled`),
 * console errors, page errors, the final URL and a screenshot path. On a
 * static host the demo is one folder of an origin it may share with other
 * sites: `strayRequests` lists same-origin requests outside the folder of the
 * base URL, `failedRequests` same-origin answers of 400 and above.
 * `--strict` exits 1 when anything left the page or its folder, a file was
 * missing, or a page error occurred.
 *
 * The e2e suite imports `openDemo`, `visitRoute` and `runSmoke` instead of
 * copying them; README.md documents the `__MACRO_DEMO__` hooks they use.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { Browser, BrowserContext, Page, Request } from 'playwright';

type Playwright = typeof import('playwright');

export type DemoViewport = 'desktop' | 'phone';
export type DemoStart = 'signed-in' | 'onboarding' | 'signed-out';

export type SmokeOptions = {
  baseUrl: string;
  routes: string[];
  viewport: DemoViewport;
  locale?: 'de' | 'en';
  start?: DemoStart;
  reset?: boolean;
  outDir: string;
  /** How long the page must stay without demo requests to count as settled. */
  quietMs?: number;
  /** Per page load / route. */
  timeoutMs?: number;
};

/** One recorded gap, as `window.__MACRO_DEMO__.unhandled` holds it. */
export type DemoIssue = {
  kind: string;
  method: string;
  key: string;
  example: string;
  count: number;
  detail?: string;
};

export type RouteReport = {
  route: string;
  finalUrl: string;
  screenshot: string;
  /** True when the demo went quiet within the timeout. */
  settled: boolean;
  durationMs: number;
  externalRequests: string[];
  strayRequests: string[];
  failedRequests: string[];
  unhandled: DemoIssue[];
  consoleErrors: string[];
  pageErrors: string[];
};

export type SmokeReport = {
  baseUrl: string;
  viewport: DemoViewport;
  locale: string;
  start: DemoStart;
  boot: RouteReport;
  routes: RouteReport[];
  /** Totals over the whole run. */
  externalRequests: string[];
  strayRequests: string[];
  failedRequests: string[];
  unhandled: DemoIssue[];
  consoleErrors: string[];
  pageErrors: string[];
  finalUrl: string;
  screenshot: string;
};

/** What the page reported while one route was on screen. */
type Collector = {
  externalRequests: string[];
  /** Same-origin requests outside the folder the demo is served from. */
  strayRequests: string[];
  /** Same-origin answers with status 400 or above. */
  failedRequests: string[];
  consoleErrors: string[];
  pageErrors: string[];
};

const DESKTOP = { viewport: { width: 1440, height: 900 } };

const PHONE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
};

/**
 * The first Playwright whose Chromium is installed: the repository pins its
 * own version, whose browser may not be downloaded where the demo is checked.
 */
export function loadPlaywright(): Playwright {
  const candidates = [
    process.env.PLAYWRIGHT_MODULE,
    ...(process.env.NODE_PATH ?? '')
      .split(':')
      .filter(Boolean)
      .map((dir) => join(dir, 'playwright')),
    '/opt/node-tools/node_modules/playwright',
    'playwright',
  ].filter((candidate): candidate is string => Boolean(candidate));

  for (const candidate of candidates) {
    try {
      const module: Playwright = require(candidate);
      if (existsSync(module.chromium.executablePath())) return module;
    } catch {
      // Not installed there; try the next one.
    }
  }
  throw new Error('No Playwright with an installed Chromium was found');
}

/** The demo URL for a start: one-shot parameters, `demo-fast`, then the hash route. */
export function demoUrl(
  options: Pick<SmokeOptions, 'baseUrl' | 'locale' | 'start' | 'reset'>,
  route = '/'
): string {
  const url = new URL(options.baseUrl);
  url.searchParams.set('demo-fast', '');
  if (options.reset) url.searchParams.set('demo-reset', '');
  if (options.start) url.searchParams.set('demo-start', options.start);
  if (options.locale) url.searchParams.set('demo-locale', options.locale);
  url.hash = `#${route.startsWith('/') ? route : `/${route}`}`;
  return url.href.replace(/=(?=&|#|$)/g, '');
}

function isLocal(url: string, pageOrigin: string): boolean {
  if (/^(data|blob|about|chrome-extension):/.test(url)) return true;
  try {
    return new URL(url).origin === pageOrigin;
  } catch {
    return true;
  }
}

/** A context that aborts and records every request leaving the page. */
export async function openDemoContext(
  browser: Browser,
  options: Pick<SmokeOptions, 'baseUrl' | 'viewport' | 'locale'>
): Promise<{ context: BrowserContext; collector: Collector }> {
  const origin = new URL(options.baseUrl).origin;
  const folder = new URL('.', options.baseUrl).pathname;
  const collector: Collector = {
    externalRequests: [],
    strayRequests: [],
    failedRequests: [],
    consoleErrors: [],
    pageErrors: [],
  };
  const context = await browser.newContext({
    ...(options.viewport === 'phone' ? PHONE : DESKTOP),
    locale: options.locale === 'en' ? 'en-US' : 'de-AT',
    timezoneId: 'Europe/Vienna',
  });

  await context.route(
    (url) => !isLocal(url.href, origin),
    async (route) => {
      collector.externalRequests.push(
        `${route.request().method()} ${route.request().url()}`
      );
      await route.abort('blockedbyclient');
    }
  );
  context.on('page', (page) => watchPage(page, origin, folder, collector));
  return { context, collector };
}

/** Requests the page has in flight (modules, chunks, assets), for quiet waits. */
type PageTraffic = { inFlight: number; lastChange: number };

const TRAFFIC = new WeakMap<Page, PageTraffic>();

/**
 * Counts the requests `page` has in flight, so `waitForDemo` and
 * `waitForQuiet` also wait for modules, chunks, images and fonts. Idempotent.
 */
export function trackTraffic(page: Page): void {
  if (TRAFFIC.has(page)) return;
  const traffic: PageTraffic = { inFlight: 0, lastChange: Date.now() };
  TRAFFIC.set(page, traffic);
  const open = new Set<Request>();
  const changed = () => {
    traffic.inFlight = open.size;
    traffic.lastChange = Date.now();
  };
  page.on('request', (request) => {
    // A new document ends what the old one had in flight (its idle-time
    // chunk preloads), and those requests never report back.
    if (request.isNavigationRequest() && request.frame() === page.mainFrame())
      open.clear();
    open.add(request);
    changed();
  });
  const ended = (request: Request) => {
    if (open.delete(request)) changed();
  };
  page.on('requestfinished', ended);
  page.on('requestfailed', ended);
}

function watchPage(
  page: Page,
  origin: string,
  folder: string,
  collector: Collector
): void {
  trackTraffic(page);
  page.on('request', (request) => {
    // blob: URLs carry the page's origin; only served files have a folder.
    const url = new URL(request.url());
    const served = url.protocol === 'http:' || url.protocol === 'https:';
    if (served && url.origin === origin && !url.pathname.startsWith(folder))
      collector.strayRequests.push(`${request.method()} ${request.url()}`);
  });
  page.on('response', (response) => {
    if (response.status() >= 400 && new URL(response.url()).origin === origin)
      collector.failedRequests.push(`${response.status()} ${response.url()}`);
  });
  page.on('console', (message) => {
    if (message.type() === 'error')
      collector.consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => {
    collector.pageErrors.push(`${error.name}: ${error.message}`);
  });
  page.on('websocket', (socket) => {
    if (!isLocal(socket.url().replace(/^ws/, 'http'), origin)) {
      collector.externalRequests.push(`WS ${socket.url()}`);
    }
  });
}

/**
 * Waits until neither the page (modules, chunks) nor the demo backend has had
 * a request in flight for `quietMs`; false when `timeoutMs` passes first.
 */
export async function waitForQuiet(
  page: Page,
  quietMs = 600,
  timeoutMs = 20_000
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  const traffic = TRAFFIC.get(page);
  while (Date.now() < deadline) {
    const pageQuiet =
      !traffic ||
      (traffic.inFlight === 0 && Date.now() - traffic.lastChange >= quietMs);
    if (pageQuiet) {
      const demoQuiet = await page.evaluate(
        (quiet) => window.__MACRO_DEMO__?.idle(quiet, quiet + 50) ?? true,
        quietMs
      );
      const stillQuiet =
        !traffic ||
        (traffic.inFlight === 0 && Date.now() - traffic.lastChange >= quietMs);
      if (demoQuiet && stillQuiet) return true;
    }
    await page.waitForTimeout(100);
  }
  return false;
}

/** Waits for the demo backend, the app's first screen and a quiet network. */
export async function waitForDemo(
  page: Page,
  quietMs = 600,
  timeoutMs = 120_000
): Promise<boolean> {
  await page.waitForFunction(
    () => window.__MACRO_DEMO__?.isReady === true,
    undefined,
    {
      timeout: timeoutMs,
    }
  );
  await page
    .waitForFunction(
      () => {
        const shell = document.getElementById('boot-shell');
        return !shell || shell.hasAttribute('data-leaving');
      },
      undefined,
      { timeout: timeoutMs }
    )
    .catch(() => undefined);
  return waitForQuiet(page, quietMs, Math.min(timeoutMs, 30_000));
}

async function unhandledOf(page: Page): Promise<DemoIssue[]> {
  return page.evaluate(() =>
    (window.__MACRO_DEMO__?.unhandled ?? []).map((issue) => ({ ...issue }))
  );
}

/** What changed between two snapshots of `unhandled`, counted per key. */
function unhandledSince(before: DemoIssue[], after: DemoIssue[]): DemoIssue[] {
  const previous = new Map(
    before.map((issue) => [
      `${issue.kind} ${issue.method} ${issue.key}`,
      issue.count,
    ])
  );
  return after.flatMap((issue) => {
    const count =
      issue.count -
      (previous.get(`${issue.kind} ${issue.method} ${issue.key}`) ?? 0);
    return count > 0 ? [{ ...issue, count }] : [];
  });
}

function slug(route: string): string {
  return (
    route
      .replace(/^\/+/, '')
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/-+$/, '') || 'root'
  );
}

async function captureRoute(
  page: Page,
  collector: Collector,
  route: string,
  file: string,
  run: () => Promise<boolean>
): Promise<RouteReport> {
  const started = Date.now();
  const marks = {
    external: collector.externalRequests.length,
    stray: collector.strayRequests.length,
    failed: collector.failedRequests.length,
    console: collector.consoleErrors.length,
    errors: collector.pageErrors.length,
  };
  const before = await unhandledOf(page).catch(() => []);
  const settled = await run().catch(() => false);
  mkdirSync(dirname(file), { recursive: true });
  await page.screenshot({ path: file }).catch(() => undefined);
  return {
    route,
    finalUrl: page.url(),
    screenshot: file,
    settled,
    durationMs: Date.now() - started,
    externalRequests: collector.externalRequests.slice(marks.external),
    strayRequests: collector.strayRequests.slice(marks.stray),
    failedRequests: collector.failedRequests.slice(marks.failed),
    unhandled: unhandledSince(before, await unhandledOf(page).catch(() => [])),
    consoleErrors: collector.consoleErrors.slice(marks.console),
    pageErrors: collector.pageErrors.slice(marks.errors),
  };
}

/** Moves the running app to a hash route without reloading it, then waits. */
export async function visitRoute(
  page: Page,
  route: string,
  quietMs = 600,
  timeoutMs = 20_000
): Promise<boolean> {
  await page.evaluate((target) => {
    location.hash = `#${target}`;
  }, route);
  await page.waitForTimeout(50);
  return waitForQuiet(page, quietMs, timeoutMs);
}

export async function runSmoke(
  options: SmokeOptions,
  browser?: Browser
): Promise<SmokeReport> {
  const owned = !browser;
  const activeBrowser = browser ?? (await loadPlaywright().chromium.launch());
  const { context, collector } = await openDemoContext(activeBrowser, options);
  const quietMs = options.quietMs ?? 600;
  const timeoutMs = options.timeoutMs ?? 120_000;
  const prefix = `${options.viewport}-${options.locale ?? 'default'}-${options.start ?? 'signed-in'}`;

  try {
    const page = await context.newPage();
    const boot = await captureRoute(
      page,
      collector,
      '(boot)',
      join(options.outDir, `${prefix}-boot.png`),
      async () => {
        await page.goto(demoUrl(options), {
          waitUntil: 'domcontentloaded',
          timeout: timeoutMs,
        });
        return waitForDemo(page, quietMs, timeoutMs);
      }
    );

    const routes: RouteReport[] = [];
    for (const route of options.routes) {
      routes.push(
        await captureRoute(
          page,
          collector,
          route,
          join(options.outDir, `${prefix}-${slug(route)}.png`),
          () => visitRoute(page, route, quietMs, Math.min(timeoutMs, 20_000))
        )
      );
    }

    const last = routes.at(-1) ?? boot;
    return {
      baseUrl: options.baseUrl,
      viewport: options.viewport,
      locale: options.locale ?? 'default',
      start: options.start ?? 'signed-in',
      boot,
      routes,
      externalRequests: [...collector.externalRequests],
      strayRequests: [...collector.strayRequests],
      failedRequests: [...collector.failedRequests],
      unhandled: await unhandledOf(page).catch(() => []),
      consoleErrors: [...collector.consoleErrors],
      pageErrors: [...collector.pageErrors],
      finalUrl: page.url(),
      screenshot: last.screenshot,
    };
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

function readRoutes(): string[] {
  const file = argument('routes-file');
  if (file) {
    const parsed: unknown = JSON.parse(readFileSync(resolve(file), 'utf8'));
    if (!Array.isArray(parsed))
      throw new Error('--routes-file must hold a JSON array of routes');
    return parsed.map(String);
  }
  return (argument('routes') ?? '')
    .split(',')
    .map((route) => route.trim())
    .filter(Boolean);
}

async function main(): Promise<void> {
  const baseUrl = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
  if (!baseUrl) {
    console.error(
      'usage: bun src/demo/scripts/smoke.ts <dev server URL> [--routes=/home,…] [options]'
    );
    process.exit(2);
  }
  const viewport = argument('viewport') === 'phone' ? 'phone' : 'desktop';
  const locale = argument('locale');
  const start = argument('start');
  const report = await runSmoke({
    baseUrl,
    routes: readRoutes(),
    viewport,
    locale: locale === 'de' || locale === 'en' ? locale : undefined,
    start:
      start === 'onboarding' || start === 'signed-out' || start === 'signed-in'
        ? start
        : undefined,
    reset: process.argv.includes('--reset'),
    outDir: resolve(argument('out') ?? 'demo-smoke'),
    quietMs: Number(argument('quiet-ms') ?? 600),
  });

  const json = JSON.stringify(report, null, 2);
  const target = argument('json');
  if (target) writeFileSync(resolve(target), `${json}\n`);
  console.log(json);
  if (
    process.argv.includes('--strict') &&
    (report.externalRequests.length ||
      report.strayRequests.length ||
      report.failedRequests.length ||
      report.pageErrors.length)
  ) {
    process.exit(1);
  }
}

if (import.meta.main) await main();
