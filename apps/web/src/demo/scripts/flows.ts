/**
 * Flow check for the production-based demo: opens the main views and one
 * item of each kind (an email thread, a document, a channel) in German and
 * English, on desktop and phone, plus the onboarding start, and reports what
 * left the page, page errors and console errors.
 *
 *   bun src/demo/scripts/flows.ts http://localhost:3006/app/ \
 *     [--out=<screenshot dir>] [--json=<report file>] [--locales=de,en] \
 *     [--viewports=desktop,phone]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  type DemoViewport,
  demoUrl,
  loadPlaywright,
  openDemoContext,
  visitRoute,
  waitForDemo,
} from './smoke';

type FlowStep = { name: string; route: string };

type FlowResult = {
  locale: string;
  viewport: string;
  start: string;
  step: string;
  route: string;
  finalUrl: string;
  settled: boolean;
  screenshot: string;
  externalRequests: string[];
  pageErrors: string[];
  consoleErrors: string[];
};

const argument = (name: string, fallback: string): string =>
  process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ??
  fallback;

const baseUrl = process.argv[2] ?? 'http://localhost:3006/app/';
const outDir = resolve(argument('out', '/tmp/demo-flows'));
const jsonFile = argument('json', join(outDir, 'flows.json'));
const locales = argument('locales', 'de,en').split(',') as ('de' | 'en')[];
const viewports = argument('viewports', 'desktop,phone').split(',') as DemoViewport[];

const VIEWS: FlowStep[] = [
  { name: 'home', route: '/home' },
  { name: 'mail', route: '/mail' },
  { name: 'documents', route: '/documents' },
  { name: 'tasks', route: '/tasks' },
  { name: 'channels', route: '/channels' },
  { name: 'agents', route: '/agents' },
  { name: 'calendar', route: '/calendar' },
  { name: 'drive', route: '/folders' },
  { name: 'companies', route: '/companies' },
  { name: 'recent', route: '/recent' },
  { name: 'search', route: '/search' },
  { name: 'settings-account', route: '/settings/account' },
  { name: 'settings-appearance', route: '/settings/appearance' },
  { name: 'branding-studio', route: '/branding-studio' },
];

/** The first row of a table in the loaded demo world. */
async function firstId(
  page: import('playwright').Page,
  table: string,
  pick = 'true'
): Promise<string | undefined> {
  return await page.evaluate(
    ([name, predicate]) => {
      const demo = (window as unknown as { __MACRO_DEMO__?: { store: { table: (n: string) => { list: () => Record<string, unknown>[] } } } }).__MACRO_DEMO__;
      const rows = demo?.store.table(name).list() ?? [];
      const match = rows.find((row) => new Function('row', `return (${predicate})`)(row));
      return match ? String(match.id) : undefined;
    },
    [table, pick] as const
  );
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const playwright = loadPlaywright();
  const browser = await playwright.chromium.launch();
  const results: FlowResult[] = [];

  for (const locale of locales) {
    for (const viewport of viewports) {
      for (const start of ['signed-in', 'onboarding'] as const) {
        const { context, collector } = await openDemoContext(browser, { baseUrl, viewport, locale });
        const page = await context.newPage();
        await page.goto(demoUrl({ baseUrl, locale, start, reset: true }, start === 'onboarding' ? '/' : '/home'));
        await waitForDemo(page, 800, 60_000);

        const steps: FlowStep[] = [];
        if (start === 'onboarding') {
          steps.push({ name: 'onboarding', route: new URL(page.url()).hash.replace(/^#/, '') || '/' });
        } else {
          steps.push(...VIEWS);
          const thread = await firstId(page, 'email_threads');
          if (thread) steps.push({ name: 'mail-thread', route: `/mail/${thread}` });
          const doc = await firstId(page, 'documents', "row.fileType === 'md' && !row.deletedAt");
          if (doc) steps.push({ name: 'document', route: `/md/${doc}` });
          const channel = await firstId(page, 'comms_channels');
          if (channel) steps.push({ name: 'channel', route: `/channel/${channel}` });
        }

        for (const step of steps) {
          const before = {
            external: collector.externalRequests.length,
            page: collector.pageErrors.length,
            console: collector.consoleErrors.length,
          };
          const settled = step.name === 'onboarding' ? true : await visitRoute(page, step.route, 700, 45_000);
          await page.waitForTimeout(400);
          const screenshot = join(outDir, `${viewport}-${locale}-${start}-${step.name}.png`);
          await page.screenshot({ path: screenshot });
          results.push({
            locale,
            viewport,
            start,
            step: step.name,
            route: step.route,
            finalUrl: page.url(),
            settled,
            screenshot,
            externalRequests: collector.externalRequests.slice(before.external),
            pageErrors: collector.pageErrors.slice(before.page),
            consoleErrors: collector.consoleErrors.slice(before.console),
          });
        }
        await context.close();
      }
    }
  }
  await browser.close();

  writeFileSync(jsonFile, JSON.stringify(results, null, 2));
  const bad = results.filter(
    (result) => result.externalRequests.length || result.pageErrors.length
  );
  const consoleErrors = results.filter((result) => result.consoleErrors.length);
  console.log(
    JSON.stringify(
      {
        steps: results.length,
        withExternalRequests: results.filter((r) => r.externalRequests.length).length,
        withPageErrors: results.filter((r) => r.pageErrors.length).length,
        withConsoleErrors: consoleErrors.length,
        unsettled: results.filter((r) => !r.settled).map((r) => `${r.viewport}/${r.locale}/${r.step}`),
      },
      null,
      2
    )
  );
  process.exit(bad.length ? 1 : 0);
}

await main();
