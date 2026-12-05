/**
 * Acceptance suite of the offline demo: every page, every control and the
 * core journeys, in German and English, on a desktop (1440×900) and a phone
 * (390×844).
 *
 *   bun tests/demo-e2e/acceptance.spec.ts <demo URL> \
 *     [--suite=pages,crawl,journeys] [--locale=de|en] [--viewport=desktop|phone] \
 *     [--out=<dir>] [--jobs=<n>] [--resume] [--retry-failed] [--slow=<factor>] \
 *     [--max-per-kind=<n>] [--only=<route regex>] [--crawl-limit=<n>] \
 *     [--brand=<name>] [--screenshots]
 *
 * Writes `<out>/<suite>-<device>-<locale>.json` per run, `<out>/summary.json`
 * and `<out>/REPORT.md`, prints the totals and exits 1 when anything failed.
 * `tests/demo-e2e/README.md` has the details.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { DemoViewport } from '../../src/demo/scripts/smoke';
import { type CrawlReport, runCrawl } from './acceptance/crawl';
import {
  argument,
  type Combo,
  comboName,
  flag,
  guardProcess,
  type Locale,
  log,
  pool,
} from './acceptance/harness';
import { type JourneysReport, runJourneys } from './acceptance/journeys';
import { type PagesReport, runPages } from './acceptance/pages';
import { summarize, writeReport } from './acceptance/report';

type SuiteName = 'pages' | 'crawl' | 'journeys';

const SUITES: SuiteName[] = ['pages', 'crawl', 'journeys'];

async function main(): Promise<void> {
  const baseUrl = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
  if (!baseUrl) {
    console.error(
      'usage: bun tests/demo-e2e/acceptance.spec.ts <demo URL> [--suite=pages,crawl,journeys] [--locale=de|en] [--viewport=desktop|phone] [--out=<dir>]'
    );
    process.exit(2);
  }
  guardProcess();

  const outDir = resolve(argument('out') ?? 'demo-e2e-acceptance');
  mkdirSync(outDir, { recursive: true });
  const suites = (argument('suite')?.split(',') ?? SUITES).filter(
    (suite): suite is SuiteName => SUITES.includes(suite as SuiteName)
  );
  const viewports: DemoViewport[] = argument('viewport')
    ? [argument('viewport') as DemoViewport]
    : ['desktop', 'phone'];
  const locales: Locale[] = argument('locale')
    ? [argument('locale') as Locale]
    : ['de', 'en'];
  const combos: Combo[] = viewports.flatMap((viewport) =>
    locales.map((locale) => ({ viewport, locale }))
  );
  const common = {
    baseUrl,
    outDir,
    resume: flag('resume'),
    retryFailed: flag('retry-failed'),
    slow: Number(argument('slow') ?? 1),
    brandName: argument('brand') ?? 'Macro',
    screenshots: flag('screenshots'),
  };
  const maxPerKind = argument('max-per-kind');
  const only = argument('only');

  const reports: (PagesReport | CrawlReport | JourneysReport)[] = [];
  const save = (report: PagesReport | CrawlReport | JourneysReport) => {
    reports.push(report);
    writeFileSync(
      join(outDir, `${report.suite}-${comboName(report)}.json`),
      `${JSON.stringify(report, null, 2)}\n`
    );
  };

  const tasks = suites.flatMap((suite) =>
    combos.map((combo) => async () => {
      log(combo, `${suite}: start`);
      try {
        if (suite === 'pages') {
          save(
            await runPages(combo, {
              ...common,
              maxPerKind: maxPerKind ? Number(maxPerKind) : undefined,
              only: only ? new RegExp(only) : undefined,
            })
          );
        } else if (suite === 'crawl') {
          save(
            await runCrawl(combo, {
              ...common,
              maxPerKind: Number(argument('crawl-per-kind') ?? 1),
              only: only ? new RegExp(only) : undefined,
              limit: Number(argument('crawl-limit') ?? 60),
            })
          );
        } else {
          save(await runJourneys(combo, { ...common, only }));
        }
      } catch (error) {
        log(
          combo,
          `${suite}: aborted: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`
        );
        save({
          ...combo,
          suite: 'journeys',
          journeys: [
            {
              key: `${suite}-aborted`,
              name: `${suite} run`,
              ok: false,
              steps: [],
              detail: `the ${suite} run aborted: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`,
              issues: {
                externalRequests: [],
                unhandled: [],
                consoleErrors: [],
                pageErrors: [],
              },
              ms: 0,
            },
          ],
          restarts: 0,
          ms: 0,
        });
      }
      log(combo, `${suite}: done`);
    })
  );
  await pool(tasks, Number(argument('jobs') ?? 1));

  const summary = summarize(baseUrl, reports);
  writeFileSync(
    join(outDir, 'summary.json'),
    `${JSON.stringify(summary, null, 2)}\n`
  );
  writeReport(join(outDir, 'REPORT.md'), summary, reports);
  console.log(JSON.stringify(summary, null, 2));
  process.exit(summary.failed ? 1 : 0);
}

await main();
