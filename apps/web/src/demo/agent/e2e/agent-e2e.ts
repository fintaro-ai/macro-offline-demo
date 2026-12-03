/**
 * End-to-end check of the live agent: it plays chapters and commands in a
 * real browser through `window.__MACRO_DEMO__.agent`, on a desktop and a
 * phone, in German and English.
 *
 *   bun src/demo/agent/e2e/agent-e2e.ts http://localhost:3005/ \
 *     [--out=<screenshot dir>] [--json=<report file>] \
 *     [--viewport=desktop|phone] [--locale=de|en] [--speed=<n>] \
 *     [--chapters=<id>,<id>] [--commands=<request>|<request>] \
 *     [--video=<chapter id>]
 *
 * Without --viewport/--locale it runs all four combinations; without
 * --chapters every chapter of the layout; without --commands one request per
 * command of the catalogue plus one nobody understands. Each run resets the
 * demo. A chapter or command passes when its run ends `done` and every step
 * is `ok` (or was not needed), and its result shows in the UI. Prints one
 * JSON report and exits 1 when a step failed, the page threw, or a request
 * tried to leave the page. `--video` records one chapter at reading speed.
 */
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Browser, Page } from 'playwright';
import {
  type DemoViewport,
  demoUrl,
  loadPlaywright,
  openDemoContext,
  waitForDemo,
  waitForQuiet,
} from '../../scripts/smoke';
import type { RunResult } from '../core/runner';
import type { AgentAnswer } from '../runtime/agent';

type Locale = 'de' | 'en';

type Check = {
  name: string;
  ok: boolean;
  steps: number;
  ms: number;
  detail?: string;
};

type RunReport = {
  viewport: DemoViewport;
  locale: Locale;
  checks: Check[];
  externalRequests: string[];
  pageErrors: string[];
  consoleErrors: string[];
  screenshots: string[];
};

/** One request per command, and the result each must leave on screen. */
type CommandCase = {
  request: Record<Locale, string>;
  command: string;
  /** Resolves a problem with the result, or undefined when it is right. */
  verify?: (page: Page, locale: Locale) => Promise<string | undefined>;
};

const TASK_TITLE: Record<Locale, string> = {
  de: 'Angebot Donautal nachfassen',
  en: 'Follow up on the Donautal offer',
};

const DEFAULT_SPEED = 6;
const VIDEO_SPEED = 1.25;

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

function shellUrl(baseUrl: string, locale: Locale, route: string): string {
  const url = new URL(demoUrl({ baseUrl, locale, reset: true }, route));
  // The shell, which holds the agent, is hidden under automation otherwise.
  url.searchParams.set('demo-shell', '');
  return url.href.replace(/=(?=&|#|$)/g, '');
}

async function waitForAgent(page: Page): Promise<void> {
  await waitForDemo(page);
  await page.waitForFunction(
    () => window.__MACRO_DEMO__?.agent !== undefined,
    undefined,
    { timeout: 60_000 }
  );
}

async function openDemo(page: Page, url: string): Promise<void> {
  await page.goto(url, { waitUntil: 'commit', timeout: 120_000 });
  await waitForAgent(page);
}

/** What is wrong with a run, or undefined when every step succeeded. */
function runProblem(result: RunResult | undefined): string | undefined {
  if (!result) return 'no run';
  if (result.status !== 'done') {
    return `${result.status}: ${result.error ?? 'no reason given'}`;
  }
  const bad = result.outcomes.filter(
    (outcome) => outcome.status !== 'ok' && outcome.status !== 'not-needed'
  );
  if (bad.length === 0) return undefined;
  return bad
    .map((outcome) => `${outcome.label} ${outcome.status}: ${outcome.detail}`)
    .join('; ');
}

function route(page: Page): string {
  return new URL(page.url()).hash.replace(/^#/, '').split('?')[0] ?? '';
}

async function gridShows(page: Page, text: string): Promise<boolean> {
  return page
    .locator('[role="grid"]')
    .getByText(text)
    .first()
    .isVisible()
    .catch(() => false);
}

const APPLY_BRAND: Record<Locale, (name: string) => string> = {
  de: (name) => `${name} anwenden`,
  en: (name) => `Apply ${name}`,
};

/**
 * The names of the brands the Branding Studio offers to apply: every brand
 * but the one that is applied.
 */
async function brandsToApply(page: Page, locale: Locale): Promise<string[]> {
  const pattern = new RegExp(`^${APPLY_BRAND[locale]('(.+)')}$`);
  const names = await page
    .getByRole('button', { name: pattern })
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label') ?? '')
    );
  return names.map((name) => pattern.exec(name)?.[1] ?? name);
}

const CHAPTER_CHECKS: Record<
  string,
  (page: Page, locale: Locale) => Promise<string | undefined>
> = {
  'home-und-aufgabe': async (page, locale) => {
    if (route(page) !== '/tasks') return `the route is ${route(page)}`;
    const shown = await gridShows(page, TASK_TITLE[locale]);
    return shown ? undefined : 'the new task is not in the list';
  },
  // The chapter ends with the brand it started with: the reset demo's first
  // proposal, so the studio offers the others and not that one.
  branding: async (page, locale) => {
    if (!route(page).startsWith('/branding-studio')) {
      return `the route is ${route(page)}`;
    }
    const offered = await brandsToApply(page, locale);
    if (offered.length === 0) return 'the studio offers no brand';
    return offered.some((name) => /A Editorial/.test(name))
      ? `the brand was not restored (offered: ${offered.join(', ')})`
      : undefined;
  },
};

const COMMAND_CASES: CommandCase[] = [
  {
    command: 'show-area',
    request: {
      de: 'Zeig mir die Vertriebspipeline',
      en: 'Show me the sales pipeline',
    },
    verify: async (page) =>
      route(page).startsWith('/companies')
        ? undefined
        : `the route is ${route(page)}`,
  },
  {
    command: 'create-task',
    request: {
      de: 'Lege eine Aufgabe für Sophie an: Angebot nachfassen, fällig Freitag',
      en: 'Create a task for Sophie: follow up on the offer, due Friday',
    },
    verify: async (page, locale) => {
      if (!/^\/tasks?\/.+/.test(route(page)))
        return `the route is ${route(page)}`;
      const title =
        locale === 'de' ? 'Angebot nachfassen' : 'follow up on the offer';
      const shown = await page
        .getByText(title)
        .first()
        .isVisible()
        .catch(() => false);
      return shown ? undefined : 'the created task did not open';
    },
  },
  {
    command: 'switch-brand',
    request: {
      de: 'Wechsle die Marke zu Original Macro',
      en: 'Switch the brand to Original Macro',
    },
    verify: async (page, locale) => {
      const offered = await brandsToApply(page, locale);
      if (offered.length === 0) return 'the studio offers no brand';
      return offered.some((name) => /Original Macro/.test(name))
        ? 'Original Macro is not applied'
        : undefined;
    },
  },
  {
    command: 'start-chapter',
    request: {
      de: 'Starte das Kapitel Branding',
      en: 'Start the chapter Branding',
    },
  },
];

/** The language switch reloads the page, so it runs last and is checked apart. */
const LANGUAGE_REQUEST: Record<Locale, string> = {
  de: 'Stelle auf Englisch um',
  en: 'Switch to German',
};

const UNKNOWN_REQUEST: Record<Locale, string> = {
  de: 'Bestelle bitte eine Pizza Margherita',
  en: 'Please order a pizza margherita',
};

class Run {
  readonly checks: Check[] = [];
  readonly screenshots: string[] = [];

  constructor(
    readonly page: Page,
    readonly locale: Locale,
    readonly viewport: DemoViewport,
    readonly outDir: string,
    readonly speed: number
  ) {}

  record(name: string, started: number, steps: number, problem?: string): void {
    this.checks.push({
      name,
      ok: problem === undefined,
      steps,
      ms: Date.now() - started,
      detail: problem,
    });
  }

  async shot(name: string): Promise<void> {
    const file = join(
      this.outDir,
      `${this.viewport}-${this.locale}-${name.replace(/[^a-z0-9-]+/gi, '-')}.png`
    );
    await this.page.screenshot({ path: file });
    this.screenshots.push(file);
  }

  /**
   * Evaluates in the page; when the page reloaded meanwhile (a dev server
   * pushing a change someone made), waits for the demo and tries once more.
   * Chapters and commands may run again, so the retry is safe.
   */
  async inPage<Result>(work: () => Promise<Result>): Promise<Result> {
    try {
      return await work();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      if (!/context was destroyed|navigation/i.test(reason)) throw error;
      await waitForAgent(this.page);
      return work();
    }
  }

  async chapter(chapterId: string): Promise<void> {
    const started = Date.now();
    let result: RunResult | undefined;
    try {
      result = await this.inPage(() =>
        this.page.evaluate(
          ([id, speed]) => window.__MACRO_DEMO__?.agent?.run(id, { speed }),
          [chapterId, this.speed] as const
        )
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      result = { status: 'failed', outcomes: [], error: reason };
    }

    await waitForQuiet(this.page);
    await this.shot(`chapter-${chapterId}`);
    const problem =
      runProblem(result) ??
      (await CHAPTER_CHECKS[chapterId]?.(this.page, this.locale));
    this.record(
      `chapter ${chapterId}`,
      started,
      result?.outcomes.length ?? 0,
      problem
    );
  }

  async ask(request: string): Promise<AgentAnswer | undefined> {
    return this.inPage(() =>
      this.page.evaluate(
        (text) => window.__MACRO_DEMO__?.agent?.ask(text),
        request
      )
    );
  }

  async command(test: CommandCase): Promise<void> {
    const started = Date.now();
    const answer = await this.ask(test.request[this.locale]);
    await waitForQuiet(this.page);
    await this.shot(`command-${test.command}`);

    let problem: string | undefined;
    if (!answer) problem = 'no answer';
    else if (answer.kind !== 'match')
      problem = `not understood (${answer.kind})`;
    else if (test.command && answer.commandId !== test.command) {
      problem = `understood as ${answer.commandId}`;
    } else {
      problem =
        runProblem(answer.result) ??
        (await test.verify?.(this.page, this.locale));
    }
    this.record(
      `command ${test.command}`,
      started,
      answer?.result?.outcomes.length ?? 0,
      problem
    );
  }

  /** A request no command fits gets suggestions, never silence. */
  async unknown(): Promise<void> {
    const started = Date.now();
    const answer = await this.ask(UNKNOWN_REQUEST[this.locale]);

    let problem: string | undefined;
    if (!answer) problem = 'no answer';
    else if (answer.kind !== 'unknown')
      problem = `understood as ${answer.commandId}`;
    else if (answer.suggestions.length === 0) problem = 'no suggestions';
    else if (!answer.reply) problem = 'no reply';
    this.record('unknown request', started, 0, problem);
  }

  /** The language switch reloads into the other world and says so. */
  async language(): Promise<void> {
    const started = Date.now();
    const target: Locale = this.locale === 'de' ? 'en' : 'de';
    // The reload ends the evaluation; the page that comes back is the result.
    await this.page
      .evaluate(
        (text) => window.__MACRO_DEMO__?.agent?.ask(text),
        LANGUAGE_REQUEST[this.locale]
      )
      .catch(() => undefined);

    let problem: string | undefined;
    try {
      await this.page.waitForFunction(
        (locale) =>
          window.__MACRO_DEMO__?.isReady === true &&
          window.__MACRO_DEMO__.locale === locale &&
          window.__MACRO_DEMO__.agent?.state().resumed === `language:${locale}`,
        target,
        { timeout: 90_000 }
      );
      await this.page
        .locator('[data-demo-agent-bubble]')
        .waitFor({ state: 'visible', timeout: 10_000 });
    } catch (error) {
      const locale = await this.page
        .evaluate(() => window.__MACRO_DEMO__?.locale)
        .catch(() => undefined);
      const reason = error instanceof Error ? error.message.split('\n')[0] : '';
      problem = `the demo is in ${locale}, expected ${target} (${reason})`;
    }
    await this.shot('command-switch-language');
    this.record('command switch-language', started, 0, problem);
  }
}

async function runOne(
  browser: Browser,
  baseUrl: string,
  viewport: DemoViewport,
  locale: Locale,
  outDir: string
): Promise<RunReport> {
  const { context, collector } = await openDemoContext(browser, {
    baseUrl,
    viewport,
    locale,
  });
  const page = await context.newPage();
  const speed = Number(argument('speed') ?? DEFAULT_SPEED);
  const run = new Run(page, locale, viewport, outDir, speed);

  try {
    await openDemo(page, shellUrl(baseUrl, locale, '/home'));

    const available = await page.evaluate(
      () => window.__MACRO_DEMO__?.agent?.chapters().map(({ id }) => id) ?? []
    );
    const wanted = argument('chapters')?.split(',').filter(Boolean);
    for (const chapterId of wanted ?? available) await run.chapter(chapterId);

    const requests = argument('commands');
    if (requests !== undefined) {
      for (const request of requests.split('|').filter(Boolean)) {
        await run.command({
          command: '',
          request: { de: request, en: request },
          verify: undefined,
        });
      }
    } else {
      for (const test of COMMAND_CASES) await run.command(test);
      await run.unknown();
      await run.language();
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    run.record(
      'run',
      Date.now(),
      0,
      reason.split('\n').slice(0, 3).join(' | ')
    );
  }

  await context.close();
  return {
    viewport,
    locale,
    checks: run.checks,
    externalRequests: collector.externalRequests,
    pageErrors: collector.pageErrors,
    consoleErrors: collector.consoleErrors,
    screenshots: run.screenshots,
  };
}

/** Records one chapter at reading speed, as a short screen recording. */
async function recordChapter(
  browser: Browser,
  baseUrl: string,
  chapterId: string,
  locale: Locale,
  outDir: string
): Promise<string | undefined> {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: locale === 'en' ? 'en-US' : 'de-AT',
    timezoneId: 'Europe/Vienna',
    recordVideo: { dir: outDir, size: { width: 1440, height: 900 } },
  });
  const page = await context.newPage();
  await openDemo(page, shellUrl(baseUrl, locale, '/home'));
  await page.evaluate(
    ([id, speed]) => window.__MACRO_DEMO__?.agent?.run(id, { speed }),
    [chapterId, VIDEO_SPEED] as const
  );
  await page.waitForTimeout(1500);

  const video = page.video();
  await context.close();
  const recorded = await video?.path();
  if (!recorded) return undefined;

  const file = join(outDir, `chapter-${chapterId}-${locale}.webm`);
  renameSync(recorded, file);
  return file;
}

async function main(): Promise<void> {
  const baseUrl = process.argv[2];
  if (!baseUrl || baseUrl.startsWith('--')) {
    console.error('usage: bun src/demo/agent/e2e/agent-e2e.ts <demo url>');
    process.exit(2);
  }

  const outDir = resolve(argument('out') ?? '/tmp/demo-agent-shots');
  mkdirSync(outDir, { recursive: true });

  const viewports = (argument('viewport')?.split(',') ?? [
    'desktop',
    'phone',
  ]) as DemoViewport[];
  const locales = (argument('locale')?.split(',') ?? ['de', 'en']) as Locale[];

  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const runs: RunReport[] = [];
  let video: string | undefined;
  try {
    const videoChapter = argument('video');
    if (videoChapter) {
      video = await recordChapter(
        browser,
        baseUrl,
        videoChapter,
        locales[0] ?? 'de',
        outDir
      );
    } else {
      for (const viewport of viewports) {
        for (const locale of locales) {
          runs.push(await runOne(browser, baseUrl, viewport, locale, outDir));
        }
      }
    }
  } finally {
    await browser.close();
  }

  const checks = runs.flatMap((run) => run.checks);
  const report = {
    baseUrl,
    passed: checks.filter((check) => check.ok).length,
    failed: checks.filter((check) => !check.ok).length,
    steps: checks.reduce((sum, check) => sum + check.steps, 0),
    pageErrors: runs.reduce((sum, run) => sum + run.pageErrors.length, 0),
    externalRequests: runs.reduce(
      (sum, run) => sum + run.externalRequests.length,
      0
    ),
    video,
    runs,
  };

  const json = argument('json');
  if (json) writeFileSync(resolve(json), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));

  const broken =
    report.failed > 0 || report.pageErrors > 0 || report.externalRequests > 0;
  process.exit(broken ? 1 : 0);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
