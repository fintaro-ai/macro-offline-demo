/**
 * End-to-end check of the demo on a static host (GitHub Pages): a build with
 * a relative base, packed by `scripts/demo-pages/pack.mjs` and served from a
 * folder of an origin, or from its root, with nothing but files.
 *
 *   node scripts/demo-pages/serve.mjs site --base=/macro-offline-demo/ --port=4173
 *   bun tests/demo-e2e/static-hosting.spec.ts http://localhost:4173/macro-offline-demo/ \
 *     [--viewport=desktop|phone] [--locale=de|en] [--routes=/home,/mail] \
 *     [--models] [--out=<screenshot dir>] [--json=<report file>]
 *
 * For a desktop and a phone, in German and English, it:
 *  - boots the demo and records what a host without COOP/COEP gives the page
 *    (`crossOriginIsolated`, `SharedArrayBuffer`, WebGPU, service workers, the
 *    type each `.wasm` file was sent with);
 *  - opens every route in the running app, then as a deep link in a new
 *    tab, then reloads it: the deep link must reach the route (or where the
 *    running app redirects it) and the reload must stay there;
 *  - asks the host for web paths that are no files (`…/app/calendar/week`):
 *    its `404.html` must return to the app at that route;
 *  - sends the page to `/app/…` the way app code does (a script navigation,
 *    a plain link): it must stay in its folder.
 * `--models` adds a run with WebGPU (`--enable-unsafe-webgpu`, SwiftShader in
 * headless Chromium): the local AI must find the model folder the site hosts
 * and read a file of it through the demo's `models/` source.
 *
 * Fails on a request to another host, a same-origin request outside the
 * site's folder, a missing file, a page error, or a route that differs. A
 * route whose tab the browser ended or whose load timed out is checked again,
 * twice at most; the summary counts these as `retries`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Browser, Page } from 'playwright';
import { LOCAL_MODEL_PREFIX } from '../../src/demo/ai/local/catalog';
import {
  type DemoViewport,
  demoUrl,
  loadPlaywright,
  openDemoContext,
  visitRoute,
  waitForDemo,
} from '../../src/demo/scripts/smoke';

type Locale = 'de' | 'en';

/** The rail, the settings and the demo's own pages; entities are added per world. */
const ROUTES = [
  '/home',
  '/recent',
  '/for-you',
  '/notifications',
  '/documents',
  '/folders',
  '/mail',
  '/channels',
  '/tasks',
  '/calendar/week',
  '/passwords',
  '/agents',
  '/routines',
  '/companies',
  '/contracts',
  '/calls',
  '/reviews',
  '/activity',
  '/scheduling',
  '/external',
  '/search',
  '/settings/account',
  '/settings/appearance',
  '/settings/team-members',
  '/settings/connections',
  '/settings/billing',
  '/branding-studio',
  '/branding-studio/logo',
  '/openui-preview',
];

type Step = {
  name: string;
  ok: boolean;
  detail?: string;
  ms: number;
};

type RouteCheck = {
  route: string;
  /** Where the running app ended up when sent to the route. */
  inApp: string;
  deepLink: string;
  reload: string;
  ok: boolean;
};

type RunReport = {
  viewport: DemoViewport;
  locale: Locale;
  facts?: Record<string, unknown>;
  routes: RouteCheck[];
  steps: Step[];
  externalRequests: string[];
  strayRequests: string[];
  failedRequests: string[];
  pageErrors: string[];
  consoleErrors: string[];
  unhandled: string[];
  /** Route checks repeated because the browser ended the tab or a load timed out. */
  retries: number;
};

/**
 * Playwright's errors for a tab the browser ended (out of memory) and for a
 * load that did not finish in time: what a busy machine does to a check.
 */
const RETRY = /Target crashed|Page crashed|Timeout \d+ms exceeded/;

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

const routeOf = (page: Page) => page.url().split('#')[1] ?? '';

/** Progress on stderr; stdout carries the JSON summary. */
const progress = (text: string) => process.stderr.write(`${text}\n`);

async function step(
  report: RunReport,
  name: string,
  run: () => Promise<string | undefined>
): Promise<void> {
  const started = Date.now();
  let problem: string | undefined;
  try {
    problem = await run();
  } catch (error) {
    problem = error instanceof Error ? error.message : String(error);
  }
  report.steps.push({
    name,
    ok: !problem,
    detail: problem,
    ms: Date.now() - started,
  });
  progress(`  ${problem ? `FAIL ${name}: ${problem}` : `ok   ${name}`}`);
}

/** Loads `url` as a new document. */
async function load(page: Page, url: string): Promise<void> {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await waitForDemo(page, 400, 120_000);
}

/** One document, channel, email thread and task of the loaded world. */
async function entityRoutes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const store = window.__MACRO_DEMO__?.store;
    if (!store) return [];
    type Row = Record<string, unknown>;
    const first = (table: string, keep: (row: Row) => boolean = () => true) =>
      (store.table(table).list() as Row[]).find(
        (row) => !row.deletedAt && keep(row)
      );
    const routes: string[] = [];
    const add = (block: string, row: Row | undefined) => {
      if (row?.id) routes.push(`/${block}/${String(row.id)}`);
    };
    add(
      'md',
      first('documents', (row) => row.fileType === 'md')
    );
    add(
      'pdf',
      first('documents', (row) => row.fileType === 'pdf')
    );
    add('channel', first('comms_channels'));
    add('email', first('email_threads'));
    add('task', first('tpd_tasks'));
    return routes;
  });
}

async function run(
  browser: Browser,
  baseUrl: string,
  viewport: DemoViewport,
  locale: Locale,
  outDir: string
): Promise<RunReport> {
  const report: RunReport = {
    viewport,
    locale,
    routes: [],
    steps: [],
    externalRequests: [],
    strayRequests: [],
    failedRequests: [],
    pageErrors: [],
    consoleErrors: [],
    unhandled: [],
    retries: 0,
  };
  const { context, collector } = await openDemoContext(browser, {
    baseUrl,
    viewport,
    locale,
  });
  let page = await context.newPage();
  // A new tab per document: one renderer that loads the app dozens of times
  // grows until the machine ends it.
  const freshPage = async () => {
    await page.close().catch(() => undefined);
    page = await context.newPage();
    return page;
  };
  const wasmTypes = new Map<string, string>();
  page.on('response', (response) => {
    const url = response.url();
    if (url.split('?')[0]?.endsWith('.wasm'))
      wasmTypes.set(
        url.slice(url.lastIndexOf('/') + 1),
        response.headers()['content-type'] ?? ''
      );
  });
  const folder = new URL('.', baseUrl).pathname;
  const shot = (name: string) =>
    page
      .screenshot({ path: join(outDir, `${viewport}-${locale}-${name}.png`) })
      .catch(() => undefined);

  try {
    await step(report, 'boot', async () => {
      await page.goto(demoUrl({ baseUrl, locale, reset: true }, '/home'), {
        waitUntil: 'domcontentloaded',
        timeout: 120_000,
      });
      if (!(await waitForDemo(page, 400, 120_000))) return 'did not go quiet';
      await shot('home');
      return undefined;
    });

    await step(report, 'host facts', async () => {
      // The first-screen WASM (Loro, the engines a view needs) has loaded.
      report.facts = {
        ...(await page.evaluate(async () => ({
          crossOriginIsolated: window.crossOriginIsolated,
          sharedArrayBuffer: typeof SharedArrayBuffer,
          webgpu: 'gpu' in navigator,
          serviceWorkers:
            (await navigator.serviceWorker?.getRegistrations())?.length ?? 0,
          pathname: location.pathname,
          baseURI: document.baseURI,
        }))),
        wasm: Object.fromEntries(wasmTypes),
      };
      const wrong = [...wasmTypes].filter(
        ([, type]) => !type.startsWith('application/wasm')
      );
      if (wrong.length) return `wasm sent as ${JSON.stringify(wrong)}`;
      if (!wasmTypes.size) return 'no .wasm file was requested';
      if (report.facts.serviceWorkers) return 'a service worker is registered';
      return undefined;
    });

    const picked = argument('routes');
    const routes = picked
      ? picked.split(',').filter(Boolean)
      : [...ROUTES, ...(await entityRoutes(page))];

    // Every route in the running app first: where it lands is the reference.
    const inApp = new Map<string, string>();
    for (const route of routes) {
      try {
        await visitRoute(page, route, 400, 30_000);
      } catch (error) {
        if (!RETRY.test(String(error))) throw error;
        // The browser ended the tab (memory): the app runs on in a new one.
        report.retries += 1;
        await load(await freshPage(), demoUrl({ baseUrl }, '/home'));
        await visitRoute(page, route, 400, 30_000);
      }
      inApp.set(route, routeOf(page));
    }
    report.unhandled = await page.evaluate(() =>
      (window.__MACRO_DEMO__?.unhandled ?? []).map(
        (issue) => `${issue.kind} ${issue.method} ${issue.key}`
      )
    );

    const checkRoute = async (route: string): Promise<RouteCheck> => {
      const check: RouteCheck = {
        route,
        inApp: inApp.get(route) ?? '',
        deepLink: '',
        reload: '',
        ok: false,
      };
      try {
        await load(await freshPage(), demoUrl({ baseUrl }, route));
        check.deepLink = routeOf(page);
        await page.reload({ waitUntil: 'domcontentloaded', timeout: 120_000 });
        await waitForDemo(page, 400, 120_000);
        check.reload = routeOf(page);
        const inFolder = new URL(page.url()).pathname.startsWith(folder);
        // The route itself, or wherever the running app redirects it to
        // (`/documents` opens `/drive`).
        check.ok =
          inFolder &&
          (check.deepLink === route || check.deepLink === check.inApp) &&
          check.reload === check.deepLink;
      } catch (error) {
        check.reload = error instanceof Error ? error.message : String(error);
      }
      return check;
    };

    for (const route of routes) {
      let check = await checkRoute(route);
      // A machine short of memory ends a tab or times a load out: the route
      // gets two more tabs, and the report counts them.
      for (let again = 0; again < 2 && RETRY.test(check.reload); again += 1) {
        report.retries += 1;
        check = await checkRoute(route);
      }
      report.routes.push(check);
      progress(
        `  ${check.ok ? 'ok  ' : 'FAIL'} ${route} → ${check.deepLink} / ${check.reload}`
      );
    }
    await shot('last-route');

    // The host's 404 page: a web path under the site returns to the app.
    // (The 404 answers themselves are expected, so they are not counted.)
    const marks = {
      failed: collector.failedRequests.length,
      console: collector.consoleErrors.length,
    };
    for (const [path, route] of [
      ['app/calendar/week', '/calendar/week'],
      ['tasks', '/tasks'],
      ['app', '/'],
    ] as const) {
      await step(report, `404 page: ${folder}${path}`, async () => {
        await (await freshPage()).goto(`${baseUrl}${path}?demo-fast`, {
          waitUntil: 'domcontentloaded',
          timeout: 120_000,
        });
        await page.waitForURL((url) => url.hash.startsWith('#/'), {
          timeout: 30_000,
        });
        await waitForDemo(page, 400, 120_000);
        const url = new URL(page.url());
        if (url.pathname !== folder) return `landed on ${url.pathname}`;
        if (!url.searchParams.has('demo-fast')) return 'lost the query';
        // `/` is the app's start: it moves on to its home. Other routes end
        // where the running app ends for them.
        const landed = url.hash.slice(1);
        const expected = inApp.get(route) ?? route;
        return route === '/' || landed === route || landed === expected
          ? undefined
          : `route ${landed}, expected ${expected}`;
      });
    }
    const expected = collector.failedRequests
      .splice(marks.failed)
      .filter((entry) => !entry.startsWith('404 '));
    collector.failedRequests.push(...expected);
    collector.consoleErrors.splice(marks.console);

    // App code that sends the page to a web path stays in the site's folder.
    await step(report, 'script navigation to /app/…', async () => {
      await load(await freshPage(), demoUrl({ baseUrl }, '/home'));
      await page.evaluate(() => {
        window.location.href = `${window.location.origin}/app/mail`;
      });
      await page.waitForURL((url) => url.hash === '#/mail', {
        timeout: 30_000,
      });
      await waitForDemo(page, 400, 120_000);
      const url = new URL(page.url());
      return url.pathname === folder ? undefined : `landed on ${url.pathname}`;
    });
    await step(report, 'plain link to /app/…', async () => {
      await load(await freshPage(), demoUrl({ baseUrl }, '/home'));
      await page.evaluate(() => {
        const link = document.createElement('a');
        link.href = '/app/tasks';
        link.textContent = 'tasks';
        link.id = 'static-hosting-link';
        link.style.cssText = 'position:fixed;top:0;left:0;z-index:99999';
        document.body.append(link);
      });
      await page.click('#static-hosting-link');
      await page.waitForURL((url) => url.hash.startsWith('#/tasks'), {
        timeout: 30_000,
      });
      await page.evaluate(() =>
        document.getElementById('static-hosting-link')?.remove()
      );
      const url = new URL(page.url());
      return url.pathname === folder ? undefined : `landed on ${url.pathname}`;
    });
  } finally {
    report.externalRequests = [...collector.externalRequests];
    report.strayRequests = [...collector.strayRequests];
    report.failedRequests = [...collector.failedRequests];
    report.pageErrors = [...collector.pageErrors];
    report.consoleErrors = [...collector.consoleErrors];
    await context.close();
  }
  return report;
}

type ModelsReport = {
  ok: boolean;
  detail?: string;
  state?: unknown;
  file?: string;
  requests: string[];
};

/** The local AI finds the model folder the site hosts (needs WebGPU). */
async function hostedModels(baseUrl: string): Promise<ModelsReport> {
  const browser = await loadPlaywright().chromium.launch({
    args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan'],
  });
  const requests: string[] = [];
  try {
    const { context, collector } = await openDemoContext(browser, {
      baseUrl,
      viewport: 'desktop',
      locale: 'de',
    });
    const page = await context.newPage();
    page.on('response', (response) => {
      if (response.url().includes(`/${LOCAL_MODEL_PREFIX}/`))
        requests.push(
          `${response.status()} ${response.url().slice(baseUrl.length)}`
        );
    });
    await page.goto(demoUrl({ baseUrl, locale: 'de', reset: true }, '/home'), {
      waitUntil: 'domcontentloaded',
      timeout: 120_000,
    });
    await waitForDemo(page, 400, 120_000);
    await page.waitForFunction(
      () => {
        const status = window.__MACRO_DEMO_LOCAL_AI__?.state().status;
        return status !== undefined && status !== 'checking';
      },
      undefined,
      { timeout: 60_000 }
    );
    const state = await page.evaluate(() => {
      const { status, folder, model, unsupported } =
        window.__MACRO_DEMO_LOCAL_AI__?.state() ?? {};
      return { status, folder, model: model?.id, unsupported };
    });
    const id = state.folder?.complete[0];
    const file = id
      ? await page.evaluate(async (path) => {
          const response = await fetch(`https://demo.invalid/${path}`);
          return `${response.status} ${(await response.text()).slice(0, 80)}`;
        }, `${LOCAL_MODEL_PREFIX}/${id}/resolve/main/mlc-chat-config.json`)
      : undefined;
    await context.close();
    const problems = [
      state.status === 'unsupported' &&
        `WebGPU is not available here (${state.unsupported?.reason})`,
      state.folder?.kind !== 'hosted' && 'no hosted model folder was found',
      state.status !== 'unsupported' &&
        state.status !== 'not-loaded' &&
        `status ${state.status}`,
      !file?.startsWith('200 ') && `model file answered ${file}`,
      collector.externalRequests.length > 0 &&
        `left the page: ${collector.externalRequests.join(', ')}`,
      collector.strayRequests.length > 0 &&
        `left the folder: ${collector.strayRequests.join(', ')}`,
    ].filter(Boolean);
    return {
      ok: !problems.length,
      detail: problems.join('; ') || undefined,
      state,
      file,
      requests,
    };
  } finally {
    await browser.close();
  }
}

async function main(): Promise<void> {
  const given = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
  if (!given) {
    console.error(
      'usage: bun tests/demo-e2e/static-hosting.spec.ts <site URL> [--viewport=] [--locale=] [--routes=] [--models] [--out=] [--json=]'
    );
    process.exit(2);
  }
  const baseUrl = given.endsWith('/') ? given : `${given}/`;
  const outDir = resolve(argument('out') ?? 'demo-static-hosting');
  mkdirSync(outDir, { recursive: true });
  const viewports = (argument('viewport')?.split(',') ?? [
    'desktop',
    'phone',
  ]) as DemoViewport[];
  const locales = (argument('locale')?.split(',') ?? ['de', 'en']) as Locale[];

  const browser = await loadPlaywright().chromium.launch();
  const runs: RunReport[] = [];
  try {
    for (const viewport of viewports)
      for (const locale of locales) {
        progress(`${viewport} ${locale}`);
        runs.push(await run(browser, baseUrl, viewport, locale, outDir));
      }
  } finally {
    await browser.close();
  }
  const models = process.argv.includes('--models')
    ? await hostedModels(baseUrl)
    : undefined;

  const failures = runs.flatMap((entry) => {
    const where = `${entry.viewport}/${entry.locale}`;
    return [
      ...entry.steps
        .filter((item) => !item.ok)
        .map((item) => `${where} ${item.name}: ${item.detail}`),
      ...entry.routes
        .filter((item) => !item.ok)
        .map(
          (item) =>
            `${where} ${item.route}: app ${item.inApp}, deep link ${item.deepLink}, reload ${item.reload}`
        ),
      ...entry.externalRequests.map((item) => `${where} external ${item}`),
      ...entry.strayRequests.map((item) => `${where} stray ${item}`),
      ...entry.failedRequests.map((item) => `${where} failed ${item}`),
      ...entry.pageErrors.map((item) => `${where} page error ${item}`),
    ];
  });
  if (models && !models.ok)
    failures.push(`hosted models: ${models.detail ?? 'failed'}`);

  const summary = {
    baseUrl,
    runs: runs.map((entry) => ({
      viewport: entry.viewport,
      locale: entry.locale,
      routes: entry.routes.length,
      routesOk: entry.routes.filter((item) => item.ok).length,
      steps: entry.steps.length,
      stepsOk: entry.steps.filter((item) => item.ok).length,
      externalRequests: entry.externalRequests.length,
      strayRequests: entry.strayRequests.length,
      failedRequests: entry.failedRequests.length,
      pageErrors: entry.pageErrors.length,
      consoleErrors: entry.consoleErrors.length,
      unhandled: entry.unhandled.length,
      retries: entry.retries,
    })),
    models,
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
