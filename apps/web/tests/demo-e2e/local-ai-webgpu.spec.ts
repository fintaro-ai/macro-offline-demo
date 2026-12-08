/**
 * End-to-end check of the demo's optional local AI („Lokale KI (WebGPU)“):
 * its section in the demo controls, on a desktop and a phone, in German and
 * English, in a browser without WebGPU (the fallback path) and in one with
 * WebGPU (`--enable-unsafe-webgpu`, SwiftShader in headless Chromium).
 *
 *   bun tests/demo-e2e/local-ai-webgpu.spec.ts http://localhost:3005/app/ \
 *     [--out=<screenshot dir>] [--json=<report file>] \
 *     [--viewport=desktop|phone] [--locale=de|en] [--gpu=off|on] \
 *     [--models=<models folder from fetch-model.ts>] [--standalone]
 *
 * Every run opens the demo controls the way a visitor does (the Demo island
 * on desktop, More → Demo controls on a phone), checks the section's state
 * and wording, and presses each of its controls: the switch (on and off
 * again), "Choose model folder…" (cancelled), "Upload folder…" (an empty
 * folder: the section must explain the missing manifest). With `--models`,
 * the desktop German WebGPU run uploads that folder, loads the model to
 * `ready` and removes it again (minutes on SwiftShader; use the 0.5B q4f32
 * model). Fails on page errors, requests that left the page, unhandled
 * demo requests of this domain, or a missing or empty section.
 * `--standalone` (dev server only): when the demo controls do not open, the
 * run still fails that step but mounts the section alone and checks the rest.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Browser, Locator, Page } from 'playwright';
import { localAiText } from '../../src/demo/ai/local/messages';
import {
  type DemoViewport,
  demoUrl,
  loadPlaywright,
  openDemoContext,
  waitForDemo,
} from '../../src/demo/scripts/smoke';

type Locale = 'de' | 'en';
type Step = { name: string; ok: boolean; detail?: string; ms: number };
type Issue = { kind: string; method: string; key: string; count: number };

type RunReport = {
  viewport: DemoViewport;
  locale: Locale;
  gpu: boolean;
  status?: string;
  steps: Step[];
  externalRequests: string[];
  pageErrors: string[];
  unhandled: Issue[];
  domainUnhandled: Issue[];
  screenshots: string[];
};

const DOMAIN_ISSUE = /\/models\/|local-ai|webllm/i;

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

class Run {
  readonly steps: Step[] = [];
  readonly screenshots: string[] = [];

  constructor(
    readonly page: Page,
    readonly locale: Locale,
    readonly viewport: DemoViewport,
    readonly outDir: string,
    readonly prefix: string
  ) {}

  text(
    key: Parameters<typeof localAiText>[1],
    values?: Record<string, string | number>
  ) {
    return localAiText(this.locale, key, values);
  }

  async step(name: string, work: () => Promise<void>): Promise<boolean> {
    const started = Date.now();
    try {
      await work();
      this.steps.push({ name, ok: true, ms: Date.now() - started });
      return true;
    } catch (error) {
      this.steps.push({
        name,
        ok: false,
        detail:
          error instanceof Error ? error.message.split('\n')[0] : String(error),
        ms: Date.now() - started,
      });
      return false;
    }
  }

  async shot(name: string): Promise<void> {
    const path = join(this.outDir, `${this.prefix}-${name}.png`);
    await this.page.screenshot({ path });
    this.screenshots.push(path);
  }
}

async function expectVisible(
  locator: Locator,
  timeout = 30_000
): Promise<void> {
  await locator.first().waitFor({ state: 'visible', timeout });
}

/** Opens the demo controls like a visitor: the island, or More on a phone. */
async function openPanel(run: Run): Promise<Locator> {
  const { page } = run;
  const panel = page.locator('[data-demo-panel]');
  const trigger = page.locator('[data-demo-shell-trigger] button');
  if (run.viewport === 'desktop') {
    // The island appears once the shell has placed it beside the rail.
    await expectVisible(trigger, 30_000);
    await trigger.first().click();
  } else {
    const more = page.getByRole('button', {
      name: run.locale === 'de' ? 'Weitere Ansichten' : 'More views',
    });
    await more.first().click();
    const item = page.locator('[data-demo-more-item]');
    await expectVisible(item);
    await item.first().click();
  }
  await expectVisible(panel);
  // The controls open on the overview; the local AI section is on Options.
  if ((await panel.locator('[data-demo-options]').count()) === 0) {
    await panel
      .locator('label', {
        hasText: run.locale === 'de' ? /^Optionen$/ : /^Options$/,
      })
      .click();
  }
  await expectVisible(panel.locator('[data-demo-options]'));
  return panel;
}

async function statusOf(section: Locator): Promise<string> {
  return (await section.getAttribute('data-status')) ?? '';
}

async function waitForStatus(
  section: Locator,
  statuses: string[],
  timeout = 30_000
) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const status = await statusOf(section);
    if (statuses.includes(status)) return status;
    await section.page().waitForTimeout(250);
  }
  throw new Error(
    `status stayed ${await statusOf(section)}, expected ${statuses.join('|')}`
  );
}

async function runOne(
  browser: Browser,
  options: {
    baseUrl: string;
    viewport: DemoViewport;
    locale: Locale;
    gpu: boolean;
    outDir: string;
    models?: string;
    /** Dev server only: mount the section alone when the controls do not open. */
    standalone?: boolean;
  }
): Promise<RunReport> {
  const { context, collector } = await openDemoContext(browser, options);
  const prefix = `${options.gpu ? 'gpu' : 'nogpu'}-${options.viewport}-${options.locale}`;
  const page = await context.newPage();
  // The dev server's HMR socket: another change in the tree would reload the
  // page mid-run (the demo's own sockets never reach the network).
  await page.routeWebSocket(
    new RegExp(new URL(options.baseUrl).host),
    () => {}
  );
  const run = new Run(
    page,
    options.locale,
    options.viewport,
    options.outDir,
    prefix
  );
  const empty = mkdtempSync(join(tmpdir(), 'demo-empty-folder-'));
  writeFileSync(join(empty, 'notes.txt'), 'kein Modell');
  let status: string | undefined;

  try {
    await run.step('boot', async () => {
      const url = new URL(demoUrl(options, '/home'));
      url.searchParams.set('demo-shell', '');
      // The demo shell, which holds the local AI section, is one of the demo's tools.
      url.searchParams.set('demo-tools', '');
      await page.goto(url.href.replace(/=(?=&|#|$)/g, ''), {
        waitUntil: 'domcontentloaded',
        timeout: 300_000,
      });
      await waitForDemo(page, 600, 300_000);
      await page.waitForFunction(
        () => window.__MACRO_DEMO_LOCAL_AI__?.state().status !== 'checking',
        null,
        { timeout: 60_000 }
      );
      // A first visit shows the start dialog: start the workspace.
      const start = page.locator('[data-demo-start-dialog]');
      if (await start.isVisible().catch(() => false)) {
        await start
          .getByRole('button', {
            name: run.locale === 'de' ? 'Demo starten' : 'Start the demo',
          })
          .click();
        await start.waitFor({ state: 'hidden', timeout: 10_000 });
      }
    });

    let section: Locator = page.locator('[data-testid="local-ai-section"]');
    const inPanel = await run.step('open demo controls', async () => {
      const panel = await openPanel(run);
      section = panel.locator('[data-testid="local-ai-section"]');
      await section.scrollIntoViewIfNeeded();
      await expectVisible(section);
    });
    if (!inPanel && options.standalone) {
      // The demo controls did not open (a shell problem, reported above):
      // check the section itself, mounted on its own.
      await run.step('mount the section on its own', async () => {
        await page.evaluate(async () => {
          const host = document.createElement('div');
          host.id = 'local-ai-standalone';
          host.style.cssText =
            'position:fixed;left:16px;bottom:16px;width:336px;max-height:80vh;overflow:auto;z-index:2147483647';
          host.className = 'menu-surface p-2';
          document.body.append(host);
          const module = (await import(
            /* @vite-ignore */ '/src/demo/ai/ui/mount.tsx'
          )) as {
            mountLocalAiSection: (
              element: HTMLElement,
              options?: { compact?: boolean }
            ) => void;
          };
          module.mountLocalAiSection(host, { compact: true });
        });
        section = page.locator(
          '#local-ai-standalone [data-testid="local-ai-section"]'
        );
        await expectVisible(section);
      });
    }
    await run.step('section title', async () => {
      const title = (await section.locator('h3').innerText()).trim();
      if (title !== run.text('title')) throw new Error(`title "${title}"`);
    });
    await run.shot('section');

    await run.step('state and wording', async () => {
      status = await statusOf(section);
      const expected = options.gpu
        ? ['no-model', 'not-loaded', 'ready']
        : ['unsupported'];
      if (!expected.includes(status))
        throw new Error(`status ${status}, expected ${expected.join('|')}`);
      const line = (
        await section.getByTestId('local-ai-status').innerText()
      ).trim();
      if (!line) throw new Error('empty status line');
      const detail = (
        await section.getByTestId('local-ai-detail').innerText()
      ).trim();
      if (!detail) throw new Error('empty detail');
      if (!options.gpu) {
        const reasons = [
          'unsupported.no-adapter',
          'unsupported.no-webgpu',
          'unsupported.insecure-context',
        ] as const;
        if (!reasons.some((key) => detail === run.text(key)))
          throw new Error(`detail "${detail}"`);
        if (
          !(await section
            .getByTestId('local-ai-toggle')
            .locator('input')
            .isDisabled())
        )
          throw new Error('switch is enabled without WebGPU');
      }
    });

    if (options.gpu) {
      await run.step(
        'switch on without a model: prepared answers stay',
        async () => {
          await section.getByTestId('local-ai-toggle').click();
          await page.waitForFunction(
            () => window.__MACRO_DEMO_LOCAL_AI__?.state().enabled === true
          );
          await expectVisible(section.getByText(run.text('fallback')));
        }
      );
      await run.shot('enabled-fallback');
      await run.step('switch off again', async () => {
        await section.getByTestId('local-ai-toggle').click();
        await page.waitForFunction(
          () => window.__MACRO_DEMO_LOCAL_AI__?.state().enabled === false
        );
      });

      await run.step('choose model folder (cancelled)', async () => {
        await page.evaluate(() => {
          (
            window as unknown as { showDirectoryPicker: () => Promise<never> }
          ).showDirectoryPicker = async () => {
            throw new DOMException('The user aborted a request.', 'AbortError');
          };
        });
        await section.getByTestId('local-ai-choose-folder').click();
        await waitForStatus(section, ['no-model', 'not-loaded']);
      });

      await run.step('upload a folder without a model', async () => {
        const chooser = page.waitForEvent('filechooser', { timeout: 15_000 });
        await section.getByTestId('local-ai-upload-folder').click();
        await (await chooser).setFiles(empty);
        await expectVisible(section.getByText(run.text('error.no-manifest')));
      });
      await run.shot('no-manifest');

      if (
        options.models &&
        options.viewport === 'desktop' &&
        options.locale === 'de'
      ) {
        await run.step('upload the models folder', async () => {
          const chooser = page.waitForEvent('filechooser', { timeout: 15_000 });
          await section.getByTestId('local-ai-upload-folder').click();
          await (await chooser).setFiles(resolve(options.models ?? ''));
          await waitForStatus(section, ['not-loaded'], 120_000);
          await expectVisible(section.getByTestId('local-ai-load'));
        });
        await run.shot('folder-ready');
        await run.step('load the model (WebGPU)', async () => {
          await section.getByTestId('local-ai-load').click();
          await waitForStatus(section, ['loading', 'ready', 'error'], 60_000);
          await run.shot('loading');
          const final = await waitForStatus(
            section,
            ['ready', 'error'],
            1_800_000
          );
          if (final !== 'ready') {
            throw new Error(
              await section.getByTestId('local-ai-detail').innerText()
            );
          }
        });
        await run.shot('ready');
        await run.step('unload and remove the model', async () => {
          await section.getByTestId('local-ai-unload').click();
          await waitForStatus(section, ['not-loaded'], 60_000);
          await section.getByTestId('local-ai-remove').click();
          await waitForStatus(section, ['no-model'], 60_000);
        });
      }
    }
    await run.shot('final');
    status = await statusOf(section).catch(() => status);
  } finally {
    // Leave the switch off for the next run in this browser.
    await page
      .evaluate(() => window.__MACRO_DEMO_LOCAL_AI__?.setEnabled(false))
      .catch(() => undefined);
  }

  const unhandled = (await page
    .evaluate(
      () =>
        window.__MACRO_DEMO__?.unhandled.map(
          ({ kind, method, key, count }) => ({ kind, method, key, count })
        ) ?? []
    )
    .catch(() => [])) as Issue[];
  await context.close();
  return {
    viewport: options.viewport,
    locale: options.locale,
    gpu: options.gpu,
    status,
    steps: run.steps,
    externalRequests: collector.externalRequests,
    pageErrors: collector.pageErrors,
    unhandled,
    domainUnhandled: unhandled.filter((issue) => DOMAIN_ISSUE.test(issue.key)),
    screenshots: run.screenshots,
  };
}

async function main(): Promise<void> {
  const baseUrl =
    process.argv.slice(2).find((arg) => !arg.startsWith('--')) ??
    'http://localhost:3005/app/';
  const outDir = resolve(
    argument('out') ?? join(tmpdir(), 'demo-local-ai-e2e')
  );
  mkdirSync(outDir, { recursive: true });
  const viewports: DemoViewport[] = argument('viewport')
    ? [argument('viewport') as DemoViewport]
    : ['desktop', 'phone'];
  const locales: Locale[] = argument('locale')
    ? [argument('locale') as Locale]
    : ['de', 'en'];
  const gpus = argument('gpu') ? [argument('gpu') === 'on'] : [false, true];
  const models = argument('models');

  const playwright = loadPlaywright();
  const reports: RunReport[] = [];
  for (const gpu of gpus) {
    const browser = await playwright.chromium.launch(
      gpu ? { args: ['--enable-unsafe-webgpu'] } : {}
    );
    try {
      for (const viewport of viewports) {
        for (const locale of locales) {
          reports.push(
            await runOne(browser, {
              standalone: process.argv.includes('--standalone'),
              baseUrl,
              viewport,
              locale,
              gpu,
              outDir,
              models,
            })
          );
          const last = reports.at(-1);
          console.error(
            `[local-ai e2e] ${gpu ? 'gpu' : 'no-gpu'} ${viewport} ${locale}: ${last?.steps.filter((step) => !step.ok).length ?? '?'} failed steps, status ${last?.status}`
          );
        }
      }
    } finally {
      await browser.close();
    }
  }

  const failures = reports.flatMap((report) => [
    ...report.steps
      .filter((step) => !step.ok)
      .map(
        (step) =>
          `${report.viewport}/${report.locale}/${report.gpu ? 'gpu' : 'no-gpu'}: ${step.name}: ${step.detail}`
      ),
    ...report.externalRequests.map((request) => `external request: ${request}`),
    ...report.pageErrors.map((error) => `page error: ${error}`),
    ...report.domainUnhandled.map(
      (issue) => `unhandled: ${issue.kind} ${issue.method} ${issue.key}`
    ),
  ]);
  const result = { ok: failures.length === 0, failures, reports };
  const json = JSON.stringify(result, null, 2);
  const jsonPath = argument('json');
  if (jsonPath) writeFileSync(resolve(jsonPath), json);
  console.log(json);
  process.exit(result.ok ? 0 : 1);
}

await main();
