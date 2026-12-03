/**
 * End-to-end check of "train Fintaro", used like a visitor would: the panel
 * opened from the demo controls, a task shown once with real clicks, the
 * lesson saved in this browser, and Fintaro repeating it with its own cursor.
 *
 *   bun src/demo/agent/e2e/fintaro-training.ts http://localhost:3041/ \
 *     [--out=<screenshot dir>] [--viewport=desktop|phone] [--locale=de|en]
 *
 * Desktop teaches "open Sent, then Inbox" in Mail and checks the replay from
 * another route. Phone checks the panel, the recorder bar and the AI label
 * (the dock has no folders to teach). Prints one JSON report and exits 1 on
 * a failed check, a page error or a request that tried to leave the page.
 */
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Page } from 'playwright';
import {
  type DemoViewport,
  demoUrl,
  loadPlaywright,
  openDemoContext,
  waitForDemo,
} from '../../scripts/smoke';
import type { Locale } from './check';

type Labels = Record<Locale, string>;

const OPEN_DEMO_CONTROLS: Labels = {
  de: 'Demo-Steuerung öffnen',
  en: 'Open the demo controls',
};
const MORE_VIEWS: Labels = { de: 'Weitere Ansichten', en: 'More views' };
const LIVE_AGENT: Labels = { de: 'Live-Agent', en: 'Live agent' };
const START: Labels = { de: 'Vormachen starten', en: 'Start showing' };
const DONE: Labels = { de: 'Fertig', en: 'Done' };
const SENT: Labels = { de: 'Gesendet', en: 'Sent' };
const INBOX: Labels = { de: 'Posteingang', en: 'Inbox' };
const LESSON_NAME: Labels = { de: 'Ordner zeigen', en: 'Show folders' };
const AI_LABEL = /^(KI|AI)\b/;

const LOAD_TIMEOUT_MS = 300_000;
const WAIT_MS = 30_000;

type Check = { name: string; ok: boolean; detail?: string };

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

function route(page: Page): string {
  return new URL(page.url()).hash.replace(/^#/, '').split('?')[0] ?? '';
}

async function openDemo(page: Page, baseUrl: string, locale: Locale) {
  const url = new URL(demoUrl({ baseUrl, locale, reset: true }, '/mail'));
  url.searchParams.set('demo-shell', '');
  await page.goto(url.href.replace(/=(?=&|#|$)/g, ''), {
    waitUntil: 'commit',
    timeout: LOAD_TIMEOUT_MS,
  });
  await waitForDemo(page, 600, LOAD_TIMEOUT_MS);
  await page.waitForFunction(
    () => window.__MACRO_DEMO__?.agent?.fintaro !== undefined,
    undefined,
    { timeout: LOAD_TIMEOUT_MS }
  );
}

async function openPanel(page: Page, locale: Locale, viewport: DemoViewport) {
  if (viewport === 'phone') {
    await page.getByRole('button', { name: MORE_VIEWS[locale] }).click();
    await page.locator('[data-demo-more-agent]').click();
  } else {
    await page.getByRole('button', { name: OPEN_DEMO_CONTROLS[locale] }).click();
    await page.getByRole('button', { name: LIVE_AGENT[locale] }).first().click();
  }
  await page
    .locator('[data-demo-agent-panel]')
    .waitFor({ state: 'visible', timeout: WAIT_MS });
}

async function startShowing(page: Page, locale: Locale) {
  const panel = page.locator('[data-demo-agent-panel]');
  await panel.locator('[data-demo-fintaro-training] input').fill(LESSON_NAME[locale]);
  await panel.getByRole('button', { name: START[locale], exact: true }).click();
  await panel.waitFor({ state: 'hidden', timeout: WAIT_MS });
  await page
    .locator('[data-demo-fintaro-recorder]')
    .waitFor({ state: 'visible', timeout: WAIT_MS });
}

async function runLocale(
  baseUrl: string,
  viewport: DemoViewport,
  locale: Locale,
  outDir: string
) {
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const checks: Check[] = [];
  const shots: string[] = [];
  const { context, collector } = await openDemoContext(browser, {
    baseUrl,
    viewport,
    locale,
  });
  const page = await context.newPage();
  const record = (name: string, problem?: string) =>
    checks.push({ name, ok: problem === undefined, detail: problem });
  const shot = async (name: string) => {
    const file = join(outDir, `${viewport}-${locale}-${name}.png`);
    await page.screenshot({ path: file });
    shots.push(file);
  };

  try {
    await openDemo(page, baseUrl, locale);

    const persona = await page.evaluate(() =>
      window.__MACRO_DEMO__?.agent?.fintaro?.persona()
    );
    record(
      'the persona is a declared AI named Fintaro',
      persona?.name === 'Fintaro' && persona.declaredAi === true
        ? undefined
        : JSON.stringify(persona)
    );

    await openPanel(page, locale, viewport);
    const label = page.locator('[data-demo-ai-label]').first();
    const labelText = (await label.textContent().catch(() => '')) ?? '';
    record(
      'the panel shows the AI label',
      AI_LABEL.test(labelText.trim()) ? undefined : `label is "${labelText}"`
    );
    await shot('panel');

    await startShowing(page, locale);
    await shot('recording');

    if (viewport === 'phone') {
      // The bar fits the screen and Cancel leaves no lesson behind.
      const box = await page.locator('[data-demo-fintaro-recorder]').boundingBox();
      const width = page.viewportSize()?.width ?? 0;
      record(
        'the recorder bar fits the phone',
        box && box.x >= 0 && box.x + box.width <= width
          ? undefined
          : JSON.stringify(box)
      );
      await page.evaluate(() => window.__MACRO_DEMO__?.agent?.fintaro?.cancelTraining());
      record(
        'cancelling keeps no lesson',
        (await page.evaluate(
          () => window.__MACRO_DEMO__?.agent?.fintaro?.lessons().length
        )) === 0
          ? undefined
          : 'a lesson was saved'
      );
      return;
    }

    // Show the task once with real clicks: Sent, then Inbox.
    await page.getByRole('button', { name: SENT[locale], exact: true }).first().click();
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: INBOX[locale], exact: true }).first().click();
    await page.waitForTimeout(400);
    await page
      .locator('[data-demo-fintaro-recorder]')
      .getByRole('button', { name: DONE[locale], exact: true })
      .click();
    await page.locator('[data-demo-agent-panel]').waitFor({ state: 'visible', timeout: WAIT_MS });
    await shot('learned');

    const lessons = await page.evaluate(
      () => window.__MACRO_DEMO__?.agent?.fintaro?.lessons() ?? []
    );
    const lesson = lessons[0];
    record(
      'the lesson has the two clicks and a name',
      lesson?.title === LESSON_NAME[locale] &&
        lesson.steps.filter((step) => step.kind === 'click').length === 2
        ? undefined
        : JSON.stringify(lesson)
    );
    const stored = await page.evaluate(() =>
      localStorage.getItem('macro-demo:fintaro-lessons')
    );
    record('the lesson is kept in this browser', stored?.includes('click') ? undefined : 'nothing stored');
    record(
      'the lesson is listed in the panel',
      (await page.locator('[data-demo-fintaro-lesson]').count()) === 1
        ? undefined
        : 'not listed'
    );

    // Away from Mail, then Fintaro's turn from the panel's Repeat button.
    await page.evaluate(() => {
      location.hash = '#/tasks';
    });
    await page.waitForTimeout(500);
    await page.locator('[data-demo-fintaro-lesson] button').first().click();
    await page.locator('[data-demo-agent-cursor]').waitFor({ state: 'visible', timeout: WAIT_MS });
    const tag = await page.locator('[data-demo-agent-cursor]').first().textContent();
    record(
      'the cursor says it is an AI',
      /\b(KI|AI)\b/.test(tag ?? '') ? undefined : `tag is "${tag}"`
    );
    await page
      .locator('[data-demo-agent-controls="done"]')
      .waitFor({ state: 'visible', timeout: 120_000 });
    await shot('repeated');
    record(
      'the replay goes back to Mail',
      route(page).startsWith('/mail') ? undefined : `the route is ${route(page)}`
    );
    const state = await page.evaluate(() => window.__MACRO_DEMO__?.agent?.state());
    const failed = state?.run?.outcomes?.filter(
      (outcome: { status: string }) =>
        outcome.status !== 'ok' && outcome.status !== 'not-needed'
    );
    record(
      'every step of the replay worked',
      state?.run?.status === 'done' && (failed?.length ?? 1) === 0
        ? undefined
        : `${state?.run?.status} ${JSON.stringify(failed)}`
    );

    // The lesson survives a reload; Forget removes it.
    await page.reload({ waitUntil: 'commit', timeout: LOAD_TIMEOUT_MS });
    await page.waitForFunction(
      () => window.__MACRO_DEMO__?.agent?.fintaro !== undefined,
      undefined,
      { timeout: LOAD_TIMEOUT_MS }
    );
    const kept = await page.evaluate(
      () => window.__MACRO_DEMO__?.agent?.fintaro?.lessons().length
    );
    record('the lesson survives a reload', kept === 1 ? undefined : `${kept} lessons`);
    await page.evaluate(() => {
      const hook = window.__MACRO_DEMO__?.agent?.fintaro;
      const id = hook?.lessons()[0]?.id;
      if (id) hook?.forget(id);
    });
    record(
      'forgetting removes it',
      (await page.evaluate(
        () => window.__MACRO_DEMO__?.agent?.fintaro?.lessons().length
      )) === 0
        ? undefined
        : 'still there'
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    record('run', reason.split('\n').slice(0, 3).join(' | '));
    await shot('failure').catch(() => undefined);
  } finally {
    await context.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
  }
  return {
    viewport,
    locale,
    checks,
    screenshots: shots,
    externalRequests: collector.externalRequests,
    pageErrors: collector.pageErrors,
  };
}

async function main() {
  const baseUrl = process.argv[2];
  if (!baseUrl || baseUrl.startsWith('--')) {
    console.error('usage: bun src/demo/agent/e2e/fintaro-training.ts <demo url>');
    process.exit(2);
  }
  const outDir = resolve(argument('out') ?? '/tmp/demo-fintaro-shots');
  mkdirSync(outDir, { recursive: true });
  const viewports = (argument('viewport')?.split(',') ?? ['desktop', 'phone']) as DemoViewport[];
  const locales = (argument('locale')?.split(',') ?? ['de', 'en']) as Locale[];

  const runs = [];
  for (const viewport of viewports) {
    for (const locale of locales) {
      runs.push(await runLocale(baseUrl, viewport, locale, outDir));
    }
  }
  const failed = runs.flatMap((run) => run.checks).filter((check) => !check.ok).length;
  const pageErrors = runs.reduce((sum, run) => sum + run.pageErrors.length, 0);
  const external = runs.reduce((sum, run) => sum + run.externalRequests.length, 0);
  console.log(JSON.stringify({ failed, pageErrors, externalRequests: external, runs }, null, 2));
  process.exit(failed + pageErrors + external === 0 ? 0 : 1);
}

await main();
