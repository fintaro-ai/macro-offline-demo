/**
 * Totals and the Markdown report of an acceptance run: per locale and device
 * the pages visited, controls clicked and failures; the failures themselves;
 * the allow-lists; what the suite did not visit and why.
 */
import { writeFileSync } from 'node:fs';
import { CRAWL_SKIP, type CrawlReport } from './crawl';
import {
  CONSOLE_ALLOW_LIST,
  type Combo,
  comboName,
  VIEWPORT_SIZE,
} from './harness';
import { I18N_ALLOW_LIST } from './i18n-allow-list';
import type { JourneysReport } from './journeys';
import type { PagesReport } from './pages';
import { productionEnglishList } from './production-english';

export type AnyReport = PagesReport | CrawlReport | JourneysReport;

export type ComboTotals = Combo & {
  size: string;
  pages: number;
  pagesFailed: number;
  pageFailures: Record<string, number>;
  routesSkipped: number;
  routesUnbound: number;
  crawledPages: number;
  controlsClicked: number;
  controlsFailed: number;
  controlsWithoutEffect: number;
  controlsUnclickable: number;
  journeys: number;
  journeysFailed: number;
  pageErrors: number;
  consoleErrors: number;
  externalRequests: number;
  unhandledRequests: number;
  englishTexts: number;
  browserRestarts: number;
  minutes: number;
};

export type Summary = {
  baseUrl: string;
  finishedAt: string;
  failed: boolean;
  totals: ComboTotals[];
  /** Unanswered demo requests over all runs: key → count. */
  unhandled: Record<string, number>;
  /** English texts on German pages: text → number of pages. */
  english: Record<string, number>;
};

function emptyTotals(combo: Combo): ComboTotals {
  return {
    ...combo,
    size: VIEWPORT_SIZE[combo.viewport],
    pages: 0,
    pagesFailed: 0,
    pageFailures: {},
    routesSkipped: 0,
    routesUnbound: 0,
    crawledPages: 0,
    controlsClicked: 0,
    controlsFailed: 0,
    controlsWithoutEffect: 0,
    controlsUnclickable: 0,
    journeys: 0,
    journeysFailed: 0,
    pageErrors: 0,
    consoleErrors: 0,
    externalRequests: 0,
    unhandledRequests: 0,
    englishTexts: 0,
    browserRestarts: 0,
    minutes: 0,
  };
}

export function summarize(baseUrl: string, reports: AnyReport[]): Summary {
  const totals = new Map<string, ComboTotals>();
  const unhandled: Record<string, number> = {};
  const english: Record<string, number> = {};
  const count = (record: Record<string, number>, key: string, by = 1) => {
    record[key] = (record[key] ?? 0) + by;
  };

  for (const report of reports) {
    const name = comboName(report);
    const total = totals.get(name) ?? emptyTotals(report);
    totals.set(name, total);
    total.browserRestarts += report.restarts;
    total.minutes += Math.round(report.ms / 6_000) / 10;

    if (report.suite === 'pages') {
      total.pages += report.pages.length;
      total.routesSkipped += report.skipped.length;
      total.routesUnbound += report.unbound.length;
      const englishHere = new Set<string>();
      for (const page of report.pages) {
        if (page.failures.length) total.pagesFailed += 1;
        for (const failure of page.failures) count(total.pageFailures, failure);
        total.pageErrors += page.issues.pageErrors.length;
        total.consoleErrors += page.issues.consoleErrors.length;
        total.externalRequests += page.issues.externalRequests.length;
        total.unhandledRequests += page.issues.unhandled.length;
        for (const issue of page.issues.unhandled) {
          count(
            unhandled,
            `${issue.kind} ${issue.method} ${issue.key}`,
            issue.count
          );
        }
        for (const finding of page.english) {
          englishHere.add(finding.text);
          count(english, finding.text);
        }
      }
      total.englishTexts += englishHere.size;
    } else if (report.suite === 'crawl') {
      total.crawledPages += report.pages.length;
      for (const page of report.pages) {
        for (const control of page.controls) {
          if (control.outcome === 'unclickable') total.controlsUnclickable += 1;
          else total.controlsClicked += 1;
          if (control.outcome === 'failed') total.controlsFailed += 1;
          if (control.outcome === 'nothing') total.controlsWithoutEffect += 1;
          for (const problem of control.problems ?? []) {
            const match = /^unanswered (\S+): (\S+) (\S+)/.exec(problem);
            if (match) count(unhandled, `${match[1]} ${match[2]} ${match[3]}`);
          }
        }
      }
    } else {
      total.journeys += report.journeys.length;
      for (const journey of report.journeys) {
        if (!journey.ok) total.journeysFailed += 1;
        total.pageErrors += journey.issues.pageErrors.length;
        total.consoleErrors += journey.issues.consoleErrors.length;
        total.externalRequests += journey.issues.externalRequests.length;
        total.unhandledRequests += journey.issues.unhandled.length;
        for (const issue of journey.issues.unhandled) {
          count(
            unhandled,
            `${issue.kind} ${issue.method} ${issue.key}`,
            issue.count
          );
        }
      }
    }
  }

  const list = [...totals.values()];
  return {
    baseUrl,
    finishedAt: new Date().toISOString(),
    failed: list.some(
      (total) =>
        total.pagesFailed > 0 ||
        total.controlsFailed > 0 ||
        total.journeysFailed > 0 ||
        total.routesUnbound > 0
    ),
    totals: list,
    unhandled,
    english,
  };
}

function table(headers: string[], rows: (string | number)[][]): string {
  return [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.join(' | ')} |`),
  ].join('\n');
}

function cell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\s+/g, ' ').slice(0, 160);
}

/** The run's report, in English; `docs/demo/E2E.md` summarizes it in German. */

/**
 * The texts of `production-english.json` by the file that hardcodes them:
 * the file is each text's reason.
 */
function productionEnglishSection(): string[] {
  const list = productionEnglishList();
  if (!list.length) return ['None.'];
  const bySource = new Map<string, string[]>();
  for (const entry of list)
    bySource.set(entry.source, [
      ...(bySource.get(entry.source) ?? []),
      entry.text,
    ]);
  return [
    `${list.length} texts in ${bySource.size} files of the release are written in English in the component itself, not through the message catalog, so no German applies to them. Each is allowed exactly as long as the file named still contains it (\`acceptance/production-english.json\`).`,
    '',
    table(
      ['File', 'Texts'],
      [...bySource]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([source, texts]) => [
          cell(source),
          cell(texts.map((text) => `“${text}”`).join(' ')),
        ])
    ),
  ];
}

export function writeReport(
  file: string,
  summary: Summary,
  reports: AnyReport[]
): void {
  const lines: string[] = [
    '# Offline demo: acceptance run',
    '',
    `Demo: ${summary.baseUrl}. Finished ${summary.finishedAt}. Result: **${summary.failed ? 'failures' : 'passed'}**.`,
    '',
    '## Totals',
    '',
    table(
      [
        'Locale',
        'Device',
        'Pages',
        'Pages failed',
        'Pages crawled',
        'Controls clicked',
        'Controls failed',
        'Without effect',
        'Journeys',
        'Journeys failed',
        'Page errors',
        'Console errors',
        'External requests',
        'Unanswered requests',
        'English texts (de)',
      ],
      summary.totals.map((total) => [
        total.locale,
        `${total.viewport} ${total.size}`,
        total.pages,
        total.pagesFailed,
        total.crawledPages,
        total.controlsClicked,
        total.controlsFailed,
        total.controlsWithoutEffect,
        total.journeys,
        total.journeysFailed,
        total.pageErrors,
        total.consoleErrors,
        total.externalRequests,
        total.unhandledRequests,
        total.locale === 'de' ? total.englishTexts : '–',
      ])
    ),
    '',
  ];

  const failureKinds = new Map<string, number>();
  for (const total of summary.totals) {
    for (const [kind, value] of Object.entries(total.pageFailures)) {
      failureKinds.set(kind, (failureKinds.get(kind) ?? 0) + value);
    }
  }
  if (failureKinds.size) {
    lines.push(
      '## Page failures by reason',
      '',
      table(
        ['Reason', 'Pages'],
        [...failureKinds].sort((a, b) => b[1] - a[1])
      ),
      ''
    );
  }

  if (Object.keys(summary.unhandled).length) {
    lines.push(
      '## Unanswered demo requests',
      '',
      table(
        ['Request', 'Count'],
        Object.entries(summary.unhandled)
          .sort((a, b) => b[1] - a[1])
          .map(([key, value]) => [cell(key), value])
      ),
      ''
    );
  }

  if (Object.keys(summary.english).length) {
    lines.push(
      '## English text on German pages',
      '',
      table(
        ['Text', 'Pages'],
        Object.entries(summary.english)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 200)
          .map(([text, value]) => [cell(text), value])
      ),
      ''
    );
  }

  for (const report of reports) {
    const name = `${report.locale}, ${report.viewport}`;
    if (report.suite === 'pages') {
      const failed = report.pages.filter((page) => page.failures.length);
      if (failed.length) {
        lines.push(
          `## Failing pages (${name})`,
          '',
          table(
            ['Route', 'Reasons', 'Detail'],
            failed.slice(0, 300).map((page) => [
              cell(page.route),
              page.failures.join(', '),
              cell(
                page.details
                  .filter((detail) => !/English texts/.test(detail))
                  .slice(0, 2)
                  .join('; ')
              ),
            ])
          ),
          ''
        );
      }
    } else if (report.suite === 'crawl') {
      const failed = report.pages.flatMap((page) =>
        page.controls
          .filter((control) => control.outcome === 'failed')
          .map((control) => [
            cell(page.route),
            cell(
              `${control.within ? `${control.within} › ` : ''}${control.label}`
            ),
            cell((control.problems ?? []).join('; ')),
          ])
      );
      if (failed.length) {
        lines.push(
          `## Failing controls (${name})`,
          '',
          table(['Page', 'Control', 'Problem'], failed.slice(0, 300)),
          ''
        );
      }
      const nothing = report.pages.flatMap((page) =>
        page.controls
          .filter((control) => control.outcome === 'nothing')
          .map((control) => [
            cell(page.route),
            cell(
              `${control.within ? `${control.within} › ` : ''}${control.label}`
            ),
            control.role,
            control.region,
          ])
      );
      if (nothing.length) {
        lines.push(
          `## Controls without effect (${name})`,
          '',
          table(['Page', 'Control', 'Role', 'Region'], nothing.slice(0, 400)),
          ''
        );
      }
    } else {
      lines.push(
        `## Journeys (${name})`,
        '',
        table(
          ['Journey', 'Result', 'Detail'],
          report.journeys.map((journey) => [
            cell(journey.name),
            journey.ok ? 'ok' : 'FAILED',
            cell(
              journey.detail ??
                journey.steps
                  .filter((step) => !step.ok)
                  .map((step) => `${step.name}: ${step.detail ?? ''}`)
                  .join('; ')
            ),
          ])
        ),
        ''
      );
    }
  }

  const pages = reports.find(
    (report): report is PagesReport => report.suite === 'pages'
  );
  if (pages) {
    lines.push(
      '## Routes not visited',
      '',
      table(
        ['Route', 'Path', 'Reason'],
        pages.skipped.map((route) => [
          route.routeName,
          cell(route.template),
          cell(route.reason),
        ])
      ),
      ''
    );
    if (pages.unbound.length) {
      lines.push(
        '## Routes without a binding (suite failure)',
        '',
        ...pages.unbound.map((route) => `- ${route}`),
        ''
      );
    }
    const lenient = pages.pages.filter((page) => page.check === 'lenient');
    if (lenient.length) {
      lines.push(
        '## Pages checked leniently (no content expectation)',
        '',
        table(
          ['Route', 'Why', 'Ended on'],
          lenient.map((page) => [
            cell(page.route),
            cell(page.note ?? ''),
            cell(page.finalRoute),
          ])
        ),
        ''
      );
    }
  }

  lines.push(
    '## Allow-lists',
    '',
    '### English text allowed on German pages',
    '',
    I18N_ALLOW_LIST.length
      ? table(
          ['Text', 'Reason'],
          I18N_ALLOW_LIST.map((entry) => [
            cell(String(entry.match)),
            cell(entry.reason),
          ])
        )
      : 'None.',
    '',
    '### English text the release hardcodes',
    '',
    ...productionEnglishSection(),
    '',
    '### Console errors ignored',
    '',
    table(
      ['Pattern', 'Reason'],
      CONSOLE_ALLOW_LIST.map((entry) => [
        cell(String(entry.pattern)),
        cell(entry.reason),
      ])
    ),
    '',
    '### Controls the crawl does not click',
    '',
    table(
      ['Pattern', 'Reason'],
      CRAWL_SKIP.map((entry) => [
        cell(String(entry.pattern)),
        cell(entry.reason),
      ])
    ),
    ''
  );

  writeFileSync(file, `${lines.join('\n')}\n`);
}
