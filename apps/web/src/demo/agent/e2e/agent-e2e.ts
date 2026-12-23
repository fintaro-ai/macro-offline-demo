/**
 * End-to-end check of the live agent: it plays chapters and commands in a
 * real browser through `window.__MACRO_DEMO__.agent`, on a desktop and a
 * phone, in German and English.
 *
 *   bun src/demo/agent/e2e/agent-e2e.ts http://localhost:3005/ \
 *     [--out=<screenshot dir>] [--json=<report file>] \
 *     [--viewport=desktop|phone] [--locale=de|en|<language>] [--speed=<n>] \
 *     [--chapters=<id>,<id>] [--commands=<request>|<request>] \
 *     [--only=<command id>,<command id>] [--interface] [--keyboard] [--gate] \
 *     [--video=<chapter id>] [--mistakes[=<seed>]] [--brand=<kit id>]
 *
 * `--locale` takes any interface language (`fr`, `ja`, `zh-Hans`): another
 * one than German or English opens the English world, asks the agent to
 * switch to it, checks the interface is in it, and runs only the chapters,
 * `--commands` and `--gate` (the built-in requests are German and English).
 *
 * Without --viewport/--locale it runs all four combinations; without
 * --chapters every chapter of the layout (`--chapters=` runs none); without
 * --commands the request of every case in `checks/` (`--only` narrows them
 * to some commands, where `unknown` and `switch-language` name the two checks
 * that follow; `--commands=` runs none), plus one request nobody
 * understands, the agent's own interface (the panel and the controls, also
 * alone with `--interface`), the keyboard practice pressed with real keys
 * (also alone with `--keyboard`; a phone must refuse it), a page without `?demo-tools`, which must show
 * nothing of the agent (also alone with `--gate`), and the language switch.
 * Each run resets the
 * demo. A chapter or command passes when its run ends `done` and every step
 * is `ok` (or was not needed), and its result shows in the UI. Prints one
 * JSON report and exits 1 when a step failed, the page threw, or a request
 * tried to leave the page. `--video` records one chapter at reading speed.
 *
 * The agent's small mistakes (a pointer landing beside its target, a wrong
 * key taken back) are off unless `--mistakes` is given; they are seeded, so
 * a run with them must end with the same data as one without: every check
 * lists what each typed field held afterwards (`typed`) to compare, and
 * `--mistakes` plays at speed 2 unless `--speed` says otherwise (none are
 * played above 2) and without `?demo-fast` (none are played with it).
 *
 * `--brand` opens a Branding Studio kit, and with it the world of kits that
 * bring their own: a chapter of that world (`kira-tag` with `--brand=kira`)
 * plays only there, and the commands that world leaves out are not asked for.
 */
import { mkdirSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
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
import { worldPackForKit } from '../../seed/world';
import type { RunResult } from '../core/runner';
import type { AgentAnswer } from '../runtime/agent';
import type { HandsRecord } from '../runtime/hands';
import type { ChapterCheck, CheckGroup, CommandCase, Locale } from './check';
import { checkGate } from './gate';
import { checkInterface } from './interface';
import { checkKeyboard } from './keyboard';

type Check = {
  name: string;
  ok: boolean;
  steps: number;
  ms: number;
  detail?: string;
  /** What each typed field held once its step was done. */
  typed?: { label: string; field: string }[];
  /** The mistakes played, when any: misses, slips, unverified corrections. */
  mistakes?: { misses: number; slips: number; unverified: number };
};

type RunReport = {
  viewport: DemoViewport;
  /** The interface language; the world is German for `de`, else English. */
  language: string;
  checks: Check[];
  externalRequests: string[];
  pageErrors: string[];
  consoleErrors: string[];
  screenshots: string[];
};

const DEFAULT_SPEED = 6;
const VIDEO_SPEED = 1.25;
/** With mistakes on: the fastest speed that still plays them. */
const MISTAKES_SPEED = 2;

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

/** The world an interface language opens: German, or English for any other. */
function worldOf(language: string): Locale {
  return language === 'de' ? 'de' : 'en';
}

/** Whether the run's interface language is one the built-in checks speak. */
function checkedLanguage(language: string): language is Locale {
  return language === 'de' || language === 'en';
}

function shellUrl(
  baseUrl: string,
  locale: Locale,
  route: string,
  tools = true
): string {
  const url = new URL(demoUrl({ baseUrl, locale, reset: true }, route));
  // `?demo-fast` plays no mistakes: a run that wants them goes without it.
  if (mistakesOption().mistakes) url.searchParams.delete('demo-fast');
  // The shell, which holds the agent, is hidden under automation otherwise.
  url.searchParams.set('demo-shell', '');
  // The live agent is one of the demo's tools: without them there is none.
  if (tools) url.searchParams.set('demo-tools', '');
  const brand = argument('brand');
  if (brand) url.searchParams.set('demo-brand', brand);
  return url.href.replace(/=(?=&|#|$)/g, '');
}

/** A dev server compiling for several pages at once answers slowly. */
const LOAD_TIMEOUT_MS = 300_000;

/** `--mistakes[=<seed>]`: whether the agent plays its small mistakes, and their seed. */
function mistakesOption(): { mistakes: boolean; seed?: number } {
  const seed = argument('mistakes');
  if (seed !== undefined) return { mistakes: true, seed: Number(seed) };
  return { mistakes: process.argv.includes('--mistakes') };
}

async function waitForAgent(page: Page): Promise<void> {
  await waitForDemo(page, 600, LOAD_TIMEOUT_MS);
  await page.waitForFunction(
    () => window.__MACRO_DEMO__?.agent !== undefined,
    undefined,
    { timeout: LOAD_TIMEOUT_MS }
  );
  // A loaded page plays mistakes by default: the check says whether.
  await page.evaluate(
    (settings) => window.__MACRO_DEMO__?.agent?.motion(settings),
    mistakesOption()
  );
}

async function openDemo(page: Page, url: string): Promise<void> {
  await page.goto(url, { waitUntil: 'commit', timeout: LOAD_TIMEOUT_MS });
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

/** The language switch reloads the page, so it runs last and is checked apart. */
const LANGUAGE_REQUEST: Record<Locale, string> = {
  de: 'Stelle auf Englisch um',
  en: 'Switch to German',
};

const UNKNOWN_REQUEST: Record<Locale, string> = {
  de: 'Bestelle bitte eine Pizza Margherita',
  en: 'Please order a pizza margherita',
};

type Expected = {
  chapters: Record<string, ChapterCheck>;
  commands: CommandCase[];
};

/** Every group's checks: each file in `checks/` exports `checks`. */
async function loadExpected(): Promise<Expected> {
  const folder = join(import.meta.dirname, 'checks');
  const expected: Expected = { chapters: {}, commands: [] };
  for (const file of readdirSync(folder).sort()) {
    if (!file.endsWith('.ts')) continue;
    const group: { checks?: CheckGroup } = await import(join(folder, file));
    Object.assign(expected.chapters, group.checks?.chapters);
    expected.commands.push(...(group.checks?.commands ?? []));
  }
  return expected;
}

class Run {
  readonly checks: Check[] = [];
  readonly screenshots: string[] = [];

  /** The world the checks look at; `uiLanguage` is the interface's. */
  readonly locale: Locale;

  constructor(
    readonly page: Page,
    readonly uiLanguage: string,
    readonly viewport: DemoViewport,
    readonly outDir: string,
    readonly speed: number,
    readonly expected: Expected
  ) {
    this.locale = worldOf(uiLanguage);
  }

  record(
    name: string,
    started: number,
    steps: number,
    problem?: string,
    played?: HandsRecord
  ): void {
    const mistakes = played && {
      misses: played.misses,
      slips: played.slips,
      unverified: played.unverified,
    };
    this.checks.push({
      name,
      ok: problem === undefined,
      steps,
      ms: Date.now() - started,
      detail: problem,
      typed: played?.typed.map(({ label, field }) => ({ label, field })),
      mistakes:
        mistakes && mistakes.misses + mistakes.slips + mistakes.unverified > 0
          ? mistakes
          : undefined,
    });
  }

  /** What the hands of the newest run typed and got wrong. */
  async played(): Promise<HandsRecord | undefined> {
    return this.page
      .evaluate(() => window.__MACRO_DEMO__?.agent?.motion().played)
      .catch(() => undefined);
  }

  async shot(name: string): Promise<void> {
    const file = join(
      this.outDir,
      `${this.viewport}-${this.uiLanguage}-${name.replace(/[^a-z0-9-]+/gi, '-')}.png`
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

  /**
   * A run in another language asks for it in English ("Switch to French"):
   * the interface must then be in it, the world still English.
   */
  async interfaceLanguage(): Promise<void> {
    const started = Date.now();
    const name = new Intl.DisplayNames(['en'], { type: 'language' }).of(
      this.uiLanguage
    );
    let problem: string | undefined;
    const answer = await this.ask(`Switch to ${name}`).catch(
      (error: unknown) => {
        const reason = error instanceof Error ? error.message : String(error);
        // A world that changes reloads the page, which ends the evaluation.
        if (!/context was destroyed|navigation/i.test(reason))
          problem = reason.split('\n')[0];
        return undefined;
      }
    );
    try {
      await this.page.waitForFunction(
        (language) =>
          window.__MACRO_DEMO__?.isReady === true &&
          document.documentElement.lang.toLowerCase() === language,
        this.uiLanguage.toLowerCase(),
        { timeout: 90_000 }
      );
      await waitForAgent(this.page);
    } catch {
      const shown = await this.page
        .evaluate(() => document.documentElement.lang)
        .catch(() => undefined);
      problem = `the interface is in ${shown || 'no language'} (${answer?.kind ?? 'reloaded'})`;
    }
    const world = await this.page
      .evaluate(() => window.__MACRO_DEMO__?.locale)
      .catch(() => undefined);
    if (!problem && world !== this.locale)
      problem = `the world is ${world}, expected ${this.locale}`;
    await waitForQuiet(this.page);
    await this.shot('interface-language');
    this.record('interface language', started, 0, problem);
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
      (await this.expected.chapters[chapterId]?.(this.page, this.locale));
    this.record(
      `chapter ${chapterId}`,
      started,
      result?.outcomes.length ?? 0,
      problem,
      await this.played()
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
      problem,
      answer?.result ? await this.played() : undefined
    );
  }

  /** The panel and the controls, used by hand. */
  async interface(): Promise<void> {
    const started = Date.now();
    let problem: string | undefined;
    try {
      problem = await checkInterface(this.page, this.locale, this.viewport);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      problem = reason.split('\n').slice(0, 2).join(' | ');
    }
    await this.shot('interface');
    this.record('interface', started, 0, problem);
    // Whatever state the check ended in, the next one starts without a run.
    await this.page
      .evaluate(() => window.__MACRO_DEMO__?.agent?.stop())
      .catch(() => undefined);
  }

  /** "Du bist dran", pressed with the keyboard; a phone must refuse it. */
  async keyboard(): Promise<void> {
    const started = Date.now();
    const problem = await checkKeyboard(this.page, this.locale, this.viewport);
    await this.shot('keyboard-practice');
    this.record('keyboard practice', started, 0, problem);
  }

  /**
   * A page of its own without `?demo-tools`, in a context that never had
   * them: nothing of the agent shows.
   */
  async gate(browser: Browser, baseUrl: string): Promise<void> {
    const started = Date.now();
    const { context, collector } = await openDemoContext(browser, {
      baseUrl,
      viewport: this.viewport,
      locale: this.locale,
    });
    let problem: string | undefined;
    try {
      const page = await context.newPage();
      await page.goto(shellUrl(baseUrl, this.locale, '/home', false), {
        waitUntil: 'commit',
        timeout: LOAD_TIMEOUT_MS,
      });
      await waitForDemo(page, 600, LOAD_TIMEOUT_MS);
      problem = await checkGate(page, this.locale, this.viewport);
      const file = join(
        this.outDir,
        `${this.viewport}-${this.uiLanguage}-without-demo-tools.png`
      );
      await page.screenshot({ path: file });
      this.screenshots.push(file);
      problem ??= collector.pageErrors[0] ?? collector.externalRequests[0];
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      problem = reason.split('\n').slice(0, 2).join(' | ');
    }
    await context.close().catch(() => undefined);
    this.record('without ?demo-tools', started, 0, problem);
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
  language: string,
  outDir: string,
  expected: Expected
): Promise<RunReport> {
  const checked = checkedLanguage(language);
  const { context, collector } = await openDemoContext(browser, {
    baseUrl,
    viewport,
    locale: worldOf(language),
  });
  const page = await context.newPage();
  const speed = Number(
    argument('speed') ??
      (mistakesOption().mistakes ? MISTAKES_SPEED : DEFAULT_SPEED)
  );
  const run = new Run(page, language, viewport, outDir, speed, expected);

  try {
    await openDemo(page, shellUrl(baseUrl, worldOf(language), '/home'));
    if (!checked) await run.interfaceLanguage();

    const available = await page.evaluate(
      () => window.__MACRO_DEMO__?.agent?.chapters().map(({ id }) => id) ?? []
    );
    const wanted = argument('chapters')?.split(',').filter(Boolean);
    for (const chapterId of wanted ?? available) await run.chapter(chapterId);
    if (process.argv.includes('--interface')) await run.interface();
    if (process.argv.includes('--keyboard')) await run.keyboard();
    if (process.argv.includes('--gate')) await run.gate(browser, baseUrl);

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
      const only = checked
        ? argument('only')?.split(',').filter(Boolean)
        : // The built-in requests are German and English only.
          [];
      const leftOut = worldPackForKit(argument('brand')).omits?.commands ?? [];
      for (const test of expected.commands) {
        if (viewport === 'phone' && test.touch === false) continue;
        if (leftOut.includes(test.command)) continue;
        if (only && !only.includes(test.command)) continue;
        await run.command(test);
      }
      if (!only || only.includes('unknown')) await run.unknown();
      if (!only && wanted === undefined) {
        await run.interface();
        await run.keyboard();
        await run.gate(browser, baseUrl);
      }
      // Last: it reloads the page into the other world.
      if (!only || only.includes('switch-language')) await run.language();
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

  await context.close().catch(() => undefined);
  return {
    viewport,
    language,
    checks: run.checks,
    externalRequests: collector.externalRequests,
    pageErrors: collector.pageErrors,
    consoleErrors: collector.consoleErrors,
    screenshots: run.screenshots,
  };
}

const CRASH_ATTEMPTS = 3;

/** The browser or the page went away: the machine's doing, not the agent's. */
function crashed(report: RunReport): boolean {
  return report.checks.some((check) =>
    /Target crashed|has been closed|ECONNREFUSED/i.test(check.detail ?? '')
  );
}

/**
 * One viewport and language in its own browser. A browser that dies (a
 * machine short of memory kills it) is not a result: the run starts again.
 */
async function runSteady(
  baseUrl: string,
  viewport: DemoViewport,
  language: string,
  outDir: string,
  expected: Expected
): Promise<RunReport> {
  const { chromium } = loadPlaywright();
  let report: RunReport | undefined;
  for (let attempt = 0; attempt < CRASH_ATTEMPTS; attempt++) {
    const browser = await chromium.launch();
    try {
      report = await runOne(
        browser,
        baseUrl,
        viewport,
        language,
        outDir,
        expected
      );
    } finally {
      await browser.close().catch(() => undefined);
    }
    if (!crashed(report)) return report;
    console.error(`${viewport} ${language}: the browser went away, again`);
  }
  if (!report) throw new Error('no run');
  return report;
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
  const locales = argument('locale')?.split(',') ?? ['de', 'en'];

  const expected = await loadExpected();
  const runs: RunReport[] = [];
  let video: string | undefined;
  const videoChapter = argument('video');
  if (videoChapter) {
    const browser = await loadPlaywright().chromium.launch();
    try {
      video = await recordChapter(
        browser,
        baseUrl,
        videoChapter,
        worldOf(locales[0] ?? 'de'),
        outDir
      );
    } finally {
      await browser.close();
    }
  } else {
    for (const viewport of viewports) {
      for (const locale of locales) {
        runs.push(await runSteady(baseUrl, viewport, locale, outDir, expected));
      }
    }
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
