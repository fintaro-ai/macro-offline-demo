#!/usr/bin/env bun
/**
 * End-to-end check of the local speech input in a page opened from a file:
 * one HTML file, no server, the demo's content security policy.
 *
 *   bun src/demo/voice/e2e/voice-file-e2e.ts --models=<voice folder> --clips=<folder with refs.json>
 *       [--max-wer-de=30] [--max-wer-en=15] [--json=<report.json>] [--keep=<dir>]
 *
 * It bundles `file-page.ts` and the speech worker with esbuild, packs them
 * with the demo's single-file packager (`scripts/offline-html/pack.cjs`),
 * opens the result from file:// in Chromium and plays the shortest German and
 * the shortest English clip of `--clips` as the microphone.
 *
 * It fails (exit 1) unless: the model loads from the picked folder, both
 * utterances come back in their language within the word error limit, the
 * microphone starts again after a reload without the folder, no request left
 * the page, and the page reported no error.
 */
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build, type Plugin } from 'esbuild';
import { loadPlaywright } from '../../scripts/smoke';
import { DEMO_CONTENT_SECURITY_POLICY } from '../../vite-plugin';
import type { VoiceFinal } from '../core/types';
import { joinClips, readWav, wordErrors, writeWav } from './audio';

type Reference = {
  id: string;
  lang: 'de' | 'en';
  file: string;
  seconds: number;
  text: string;
};

type LoggedEvent = { at: number; type: string; detail: unknown };

const WORKER_SOURCE = '"./engine/worker.ts"';
const PAGE_FILE = 'voice-page-0a1b2c.js';
const WORKER_FILE = 'voice-worker-3d4e5f.js';

function option(name: string, fallback?: string): string | undefined {
  return (
    process.argv
      .find((arg) => arg.startsWith(`--${name}=`))
      ?.slice(name.length + 3) ?? fallback
  );
}

function fail(message: string): never {
  console.error(`voice-file-e2e: ${message}`);
  process.exit(1);
}

const modelsDir = option('models');
const clipsDir = option('clips');
if (!modelsDir || !clipsDir) {
  fail(
    'usage: bun src/demo/voice/e2e/voice-file-e2e.ts --models=<dir> --clips=<dir>'
  );
}
const limits = {
  de: Number(option('max-wer-de', '30')),
  en: Number(option('max-wer-en', '15')),
};

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../../../../../..');
const keep = option('keep');
const work = keep ? resolve(keep) : mkdtempSync(join(tmpdir(), 'voice-file-'));
const dist = join(work, 'dist');
mkdirSync(dist, { recursive: true });

/**
 * The page imports one thing from outside the demo folder, the app's
 * detached-promise helper; here a rejection goes to the console, where the
 * test counts it.
 */
const outsideDemo: Plugin = {
  name: 'voice-file-page',
  setup(bundle) {
    bundle.onResolve({ filter: /^@core\/util\/fireAndForget$/ }, () => ({
      path: 'fireAndForget',
      namespace: 'voice-file-page',
    }));
    bundle.onLoad({ filter: /.*/, namespace: 'voice-file-page' }, () => ({
      contents:
        'export function fireAndForget(work) { Promise.resolve(work).catch((error) => console.error(error)); }',
      loader: 'js',
    }));
  },
};

async function bundle(entry: string, file: string): Promise<void> {
  await build({
    entryPoints: [entry],
    outfile: join(dist, file),
    bundle: true,
    format: 'esm',
    target: 'esnext',
    platform: 'browser',
    minify: true,
    legalComments: 'none',
    logLevel: 'error',
    define: { 'import.meta.env.VITE_DEMO_MODE': '"true"' },
    plugins: [outsideDemo],
  });
}

await bundle(join(here, 'file-page.ts'), PAGE_FILE);
await bundle(resolve(here, '../engine/worker.ts'), WORKER_FILE);
// The worker's address as a bundler would have left it: a built file.
const page = readFileSync(join(dist, PAGE_FILE), 'utf8');
if (page.split(WORKER_SOURCE).length !== 2) {
  fail('the worker address was not found once in the bundled page');
}
writeFileSync(
  join(dist, PAGE_FILE),
  page.replace(WORKER_SOURCE, `"${WORKER_FILE}"`)
);
writeFileSync(
  join(dist, 'index.html'),
  `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="Content-Security-Policy" content="${DEMO_CONTENT_SECURITY_POLICY}" />
    <title>Local speech input from a file</title>
  </head>
  <body>
    <script type="module" src="./${PAGE_FILE}"></script>
  </body>
</html>
`
);

const html = join(work, 'Voice-Offline.html');
const packed = spawnSync(
  'node',
  [join(repoRoot, 'scripts/offline-html/pack.cjs'), dist, html],
  {
    env: { ...process.env, MACRO_DEPS: process.env.MACRO_DEPS ?? repoRoot },
    encoding: 'utf8',
  }
);
if (packed.status !== 0) fail(`the packager failed: ${packed.stderr}`);

const references = JSON.parse(
  readFileSync(join(clipsDir, 'refs.json'), 'utf8')
) as Reference[];
const shortest = (lang: 'de' | 'en') =>
  references
    .filter((ref) => ref.lang === lang)
    .sort((left, right) => left.seconds - right.seconds)[0];
const order = [shortest('de'), shortest('en')].filter(
  (ref): ref is Reference => ref !== undefined
);
if (order.length !== 2) fail('refs.json needs a German and an English clip');

const recording = join(work, 'microphone.wav');
const joined = joinClips(
  order.map((ref) => readWav(readFileSync(join(clipsDir, ref.file)))),
  { leadSeconds: 1.2, pauseSeconds: 2.2, tailSeconds: 2 }
);
writeWav(recording, joined.samples, joined.sampleRate);
const recordingSeconds = joined.samples.length / joined.sampleRate;

const playwright = loadPlaywright();
const browser = await playwright.chromium.launch({
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${recording}%noloop`,
  ],
});

const externalRequests: string[] = [];
const pageErrors: string[] = [];
const consoleErrors: string[] = [];
let exitCode = 0;

try {
  const context = await browser.newContext();
  await context.route(
    (url) => !/^(data|blob|about|file):/.test(url.href),
    async (route) => {
      externalRequests.push(
        `${route.request().method()} ${route.request().url()}`
      );
      await route.abort('blockedbyclient');
    }
  );
  const tab = await context.newPage();
  tab.on('pageerror', (error) => pageErrors.push(String(error)));
  tab.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  const state = () =>
    tab.evaluate(() => window.__MACRO_DEMO_VOICE_FILE_PAGE__?.state());
  const waitForState = (wanted: string[], timeout: number) =>
    tab.waitForFunction(
      (states) =>
        states.includes(window.__MACRO_DEMO_VOICE_FILE_PAGE__?.state() ?? ''),
      wanted,
      { timeout }
    );

  await tab.goto(`${pathToFileURL(html).href}?device=wasm`);
  await tab.locator('#microphone').waitFor({ timeout: 60_000 });
  const isolated = await tab.evaluate(() =>
    window.__MACRO_DEMO_VOICE_FILE_PAGE__?.isolated()
  );

  const loadStarted = Date.now();
  await tab.locator('#folder').setInputFiles(resolve(modelsDir));
  await waitForState(['ready', 'error'], 300_000);
  const firstLoadMs = Date.now() - loadStarted;
  const loadError = await tab.evaluate(() =>
    window.__MACRO_DEMO_VOICE_FILE_PAGE__?.error()
  );
  const engine = await tab.evaluate(() =>
    window.__MACRO_DEMO_VOICE_FILE_PAGE__?.engine()
  );

  let finals: VoiceFinal[] = [];
  let partials = 0;
  let stateAfterReload: string | undefined;
  let cachedStartMs = 0;
  if ((await state()) === 'ready') {
    await tab.locator('#microphone').click();
    await waitForState(['listening', 'error'], 60_000);
    await tab.waitForTimeout((recordingSeconds + 0.5) * 1000);
    await tab.locator('#microphone').click();
    await waitForState(['ready', 'error'], 300_000);
    const events = (await tab.evaluate(
      () => window.__MACRO_DEMO_VOICE_FILE_PAGE__?.events ?? []
    )) as LoggedEvent[];
    finals = events
      .filter((event) => event.type === 'final')
      .map((event) => event.detail as VoiceFinal);
    partials = events.filter((event) => event.type === 'partial').length;

    // After a reload the model comes from the browser's storage: no folder.
    await tab.reload();
    await tab.locator('#microphone').waitFor({ timeout: 60_000 });
    const reloadStarted = Date.now();
    await tab.locator('#microphone').click();
    await waitForState(['listening', 'error'], 300_000);
    cachedStartMs = Date.now() - reloadStarted;
    stateAfterReload = await state();
  }

  // Consecutive finals in one language are one spoken utterance.
  const runs: { language: string; text: string }[] = [];
  for (const final of finals) {
    const last = runs.at(-1);
    if (last && last.language === final.language) last.text += ` ${final.text}`;
    else runs.push({ language: final.language, text: final.text });
  }
  const utterances = order.map((ref, index) => {
    const run = runs[index];
    const errors = wordErrors(ref.text, run?.text ?? '');
    return {
      id: ref.id,
      language: ref.lang,
      heardAs: run?.language,
      seconds: ref.seconds,
      wer: Math.round((1000 * errors.errors) / errors.words) / 10,
      reference: ref.text,
      heard: run?.text ?? '',
    };
  });

  const problems: string[] = [];
  if (loadError) problems.push(`load: ${JSON.stringify(loadError)}`);
  if (runs.length !== order.length) {
    problems.push(`${runs.length} utterances heard, ${order.length} spoken`);
  }
  for (const utterance of utterances) {
    if (utterance.heardAs !== utterance.language) {
      problems.push(`${utterance.id} heard as ${utterance.heardAs}`);
    }
    if (utterance.wer > limits[utterance.language]) {
      problems.push(`${utterance.id} word error ${utterance.wer} %`);
    }
  }
  if (stateAfterReload !== 'listening') {
    problems.push(`after reload: ${stateAfterReload}`);
  }
  if (externalRequests.length)
    problems.push(`${externalRequests.length} external requests`);
  if (pageErrors.length) problems.push(`${pageErrors.length} page errors`);
  if (consoleErrors.length)
    problems.push(`${consoleErrors.length} console errors`);

  const report = {
    page: 'file://…/Voice-Offline.html',
    crossOriginIsolated: isolated,
    engine,
    recordingSeconds: Math.round(recordingSeconds * 10) / 10,
    firstLoadMs,
    cachedStartMs,
    finals: finals.length,
    partials,
    utterances,
    externalRequests,
    pageErrors,
    consoleErrors,
    problems,
  };
  const json = option('json');
  if (json) writeFileSync(json, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  if (problems.length) exitCode = 1;
} finally {
  await browser.close();
  if (!keep) rmSync(work, { recursive: true, force: true });
}
process.exit(exitCode);
