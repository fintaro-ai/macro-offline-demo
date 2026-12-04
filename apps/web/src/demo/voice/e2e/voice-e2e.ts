#!/usr/bin/env bun
/**
 * End-to-end check of the local speech input in Chromium, with a recording
 * played as the microphone.
 *
 *   bun src/demo/voice/e2e/voice-e2e.ts <fixture url> --models=<voice folder> --clips=<folder with refs.json>
 *       [--model=fast|accurate] [--device=wasm|webgpu|auto] [--language=auto|de|en]
 *       [--max-wer-de=30] [--max-wer-en=15] [--json=<report.json>] [--shot=<png>]
 *
 * `<fixture url>` is `…/src/demo/voice/fixture/index.html` on a demo dev
 * server, or a packaged file:// build of it. `--clips` holds 16 kHz mono WAV
 * files and a `refs.json` (`e2e/fetch-test-audio.ts` writes both); the first
 * two German and two English clips are joined, with pauses, into one
 * recording that Chromium plays once as its fake microphone
 * (`--use-file-for-fake-audio-capture`).
 *
 * It fails (exit 1) unless: the model loads from the picked folder, every
 * utterance comes back in its language within the word error limit, partial
 * text streamed while the recording played and its stable part never shrank,
 * the model loads again from the browser's storage after a reload, no request
 * left the page, and the page reported no error.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { loadPlaywright } from '../../scripts/smoke';
import type { VoiceFinal, VoicePartial } from '../core/types';
import { joinClips, readWav, wordErrors, writeWav } from './audio';

type Reference = {
  id: string;
  lang: 'de' | 'en';
  file: string;
  seconds: number;
  text: string;
  source: string;
  licence: string;
};

type LoggedEvent = { at: number; type: string; detail: unknown };

const LEAD_SECONDS = 1.2;
const PAUSE_SECONDS = 2.2;

function option(name: string, fallback?: string): string | undefined {
  return (
    process.argv
      .find((arg) => arg.startsWith(`--${name}=`))
      ?.slice(name.length + 3) ?? fallback
  );
}

function fail(message: string): never {
  console.error(`voice-e2e: ${message}`);
  process.exit(1);
}

const fixtureUrl = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
const modelsDir = option('models');
const clipsDir = option('clips');
if (!fixtureUrl || !modelsDir || !clipsDir) {
  fail(
    'usage: bun src/demo/voice/e2e/voice-e2e.ts <fixture url> --models=<dir> --clips=<dir>'
  );
}
const model = option('model', 'fast');
const device = option('device', 'wasm');
const language = option('language', 'auto');
const limits = {
  de: Number(option('max-wer-de', '30')),
  en: Number(option('max-wer-en', '15')),
};

// Two German and two English utterances, alternating, so `auto` has to
// change language between them.
const references = JSON.parse(
  readFileSync(join(clipsDir, 'refs.json'), 'utf8')
) as Reference[];
const german = references.filter((ref) => ref.lang === 'de').slice(0, 2);
const english = references.filter((ref) => ref.lang === 'en').slice(0, 2);
if (german.length < 2 || english.length < 2) {
  fail('refs.json needs at least two German and two English clips');
}
const order = [german[0], english[0], german[1], english[1]].filter(
  (ref): ref is Reference => ref !== undefined
);

const work = mkdtempSync(join(tmpdir(), 'voice-e2e-'));
const recording = join(work, 'microphone.wav');
const joined = joinClips(
  order.map((ref) => readWav(readFileSync(join(clipsDir, ref.file)))),
  { leadSeconds: LEAD_SECONDS, pauseSeconds: PAUSE_SECONDS, tailSeconds: 2 }
);
writeWav(recording, joined.samples, joined.sampleRate);
const recordingSeconds = joined.samples.length / joined.sampleRate;

const playwright = loadPlaywright();
const browser = await playwright.chromium.launch({
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${recording}%noloop`,
    ...(device === 'webgpu' ? ['--enable-unsafe-webgpu'] : []),
  ],
});

const externalRequests: string[] = [];
const pageErrors: string[] = [];
const consoleErrors: string[] = [];
let exitCode = 0;

try {
  const origin = new URL(fixtureUrl).origin;
  const context = await browser.newContext({
    viewport: { width: 1100, height: 800 },
    locale: 'de-AT',
  });
  await context.route(
    (url) =>
      !/^(data|blob|about|file):/.test(url.href) &&
      (origin === 'null' || url.origin !== origin),
    async (route) => {
      externalRequests.push(
        `${route.request().method()} ${route.request().url()}`
      );
      await route.abort('blockedbyclient');
    }
  );
  const page = await context.newPage();
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  const url = new URL(fixtureUrl);
  url.searchParams.set('ui', 'de');
  url.searchParams.set('model', model ?? 'fast');
  url.searchParams.set('device', device ?? 'wasm');
  url.searchParams.set('language', language ?? 'auto');

  const fixtureState = () =>
    page.evaluate(() => window.__MACRO_DEMO_VOICE_FIXTURE__?.state());
  const waitForState = (wanted: string, timeout: number) =>
    page.waitForFunction(
      (state) => window.__MACRO_DEMO_VOICE_FIXTURE__?.state() === state,
      wanted,
      { timeout }
    );

  await page.goto(url.href, {
    waitUntil: 'domcontentloaded',
    timeout: 120_000,
  });
  const button = page.getByTestId('demo-voice-button');
  await button.waitFor({ timeout: 120_000 });
  const idleLabel = await button.getAttribute('aria-label');

  // Without a folder the button says the model is missing and offers the folder.
  await button.click();
  await page
    .locator('[data-testid="demo-voice-error"][data-kind="no-model"]')
    .waitFor({ timeout: 30_000 });
  const offersFolder = await page
    .getByTestId('demo-voice-choose-folder')
    .isVisible();

  // The models folder, as `<input webkitdirectory>` delivers it.
  const loadStarted = Date.now();
  await page
    .getByTestId('demo-voice-folder-input')
    .setInputFiles(resolve(modelsDir));
  await waitForState('ready', 300_000);
  const firstLoadMs = Date.now() - loadStarted;
  const engine = await page.evaluate(() =>
    window.__MACRO_DEMO_VOICE_FIXTURE__?.engine()
  );

  // Listen while the recording plays, then stop; `stop` waits for the last text.
  await button.click();
  await waitForState('listening', 30_000);
  const listenStarted = Date.now();
  const listeningLabel = await button.getAttribute('aria-label');
  await page.getByTestId('demo-voice-waveform').waitFor({ timeout: 10_000 });
  let sawSpeaking = false;
  while (Date.now() - listenStarted < (recordingSeconds + 0.5) * 1000) {
    sawSpeaking ||=
      (await page.getByTestId('demo-voice').getAttribute('data-speaking')) ===
      'true';
    await page.waitForTimeout(250);
  }
  await button.click();
  await waitForState('ready', 240_000);
  const drainMs = Date.now() - listenStarted - recordingSeconds * 1000;

  const events = (await page.evaluate(
    () => window.__MACRO_DEMO_VOICE_FIXTURE__?.events ?? []
  )) as LoggedEvent[];
  const finals = events
    .filter((event) => event.type === 'final')
    .map((event) => event.detail as VoiceFinal);
  const partials = events
    .filter((event) => event.type === 'partial')
    .map((event) => event.detail as VoicePartial);
  const transcript =
    (await page.getByTestId('demo-voice-transcript').textContent()) ?? '';
  const shot = option('shot');
  if (shot) await page.screenshot({ path: shot });

  // Long utterances are cut at pauses, so one spoken utterance may arrive as
  // several finals: consecutive finals in one language are one utterance.
  const runs: { language: string; text: string; latencies: number[] }[] = [];
  for (const final of finals) {
    const last = runs.at(-1);
    if (last && last.language === final.language) {
      last.text += ` ${final.text}`;
      last.latencies.push(final.latencyMs);
    } else {
      runs.push({
        language: final.language,
        text: final.text,
        latencies: [final.latencyMs],
      });
    }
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
      latenciesMs: run?.latencies ?? [],
    };
  });

  // Stable text only grows within an utterance.
  let stableShrank = 0;
  const lastStable = new Map<number, string>();
  for (const partial of partials) {
    const before = lastStable.get(partial.utterance) ?? '';
    if (partial.stable.split(' ').length < before.split(' ').length) {
      stableShrank += 1;
    }
    lastStable.set(partial.utterance, partial.stable);
  }

  // After a reload the model comes from the browser's storage: no folder.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByTestId('demo-voice-button').waitFor({ timeout: 120_000 });
  const reloadStarted = Date.now();
  const reloaded = await page.evaluate(() =>
    window.__MACRO_DEMO_VOICE_FIXTURE__?.load()
  );
  const cachedLoadMs = Date.now() - reloadStarted;
  const stateAfterReload = await fixtureState();

  const problems: string[] = [];
  if (idleLabel !== 'Spracheingabe starten')
    problems.push(`idle label "${idleLabel}"`);
  if (listeningLabel !== 'Spracheingabe beenden') {
    problems.push(`listening label "${listeningLabel}"`);
  }
  if (!offersFolder)
    problems.push('no folder button while the model is missing');
  if (!sawSpeaking) problems.push('the button never showed speech');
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
  if (!partials.length) problems.push('no partial text');
  if (stableShrank) problems.push(`stable text shrank ${stableShrank} times`);
  for (const final of finals) {
    if (!transcript.includes(final.text))
      problems.push('transcript lacks a final');
  }
  if (!reloaded || stateAfterReload !== 'ready') {
    problems.push(`after reload: ${stateAfterReload}`);
  }
  if (externalRequests.length)
    problems.push(`${externalRequests.length} external requests`);
  if (pageErrors.length) problems.push(`${pageErrors.length} page errors`);

  const report = {
    fixture: fixtureUrl,
    model,
    language,
    engine,
    recordingSeconds: Math.round(recordingSeconds * 10) / 10,
    firstLoadMs,
    cachedLoadMs,
    drainMs: Math.round(drainMs),
    finals: finals.length,
    partials: partials.length,
    utterances,
    externalRequests,
    pageErrors,
    consoleErrors,
    problems,
    sources: [...new Set(order.map((ref) => `${ref.source} (${ref.licence})`))],
  };
  const json = option('json');
  if (json) writeFileSync(json, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  if (problems.length) exitCode = 1;
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
process.exit(exitCode);
