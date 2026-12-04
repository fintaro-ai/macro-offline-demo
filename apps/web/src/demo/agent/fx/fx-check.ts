/**
 * Records the live agent's effects and measures their frames: plays chapters
 * at reading speed in a real browser, saves a screen recording and still
 * frames of it, and reports how long the frames took, overall and while the
 * cursor was flying.
 *
 *   bun src/demo/agent/fx/fx-check.ts http://localhost:3041/ \
 *     [--out=<dir>] [--chapters=<id>,<id>] [--viewport=desktop|phone] \
 *     [--locale=de|en] [--speed=<n>] [--motion=reduce] [--scheme=dark|light] \
 *     [--frames=<per second>]
 *
 * Prints one JSON report. The recording is `<out>/<name>.webm`, the stills
 * `<out>/<name>-0001.png` and so on, where the name says viewport, locale
 * and options. Looking at the stills is the test: nothing here judges them.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { CDPSession, Page } from 'playwright';
import { demoUrl, loadPlaywright, waitForDemo } from '../../scripts/smoke';
import type { RunResult } from '../core/runner';

type Viewport = 'desktop' | 'phone';

type FrameSample = {
  /** Milliseconds since the frame before. */
  deltas: number[];
  /** Whether the cursor had moved since the frame before. */
  moving: boolean[];
  /** Durations of the frames the browser itself reports as long. */
  long: number[];
  /** In those frames, time scripts spent forcing style and layout. */
  forcedLayoutMs: number;
  stopped: boolean;
};

type FrameStats = {
  frames: number;
  medianMs: number;
  p95Ms: number;
  maxMs: number;
  /** Frames that missed a 30 Hz deadline. */
  over33Ms: number;
  over50Ms: number;
};

declare global {
  interface Window {
    __fxFrames?: FrameSample;
  }
}

const LOAD_TIMEOUT_MS = 300_000;
const DEFAULT_STILLS_PER_SECOND = 2;

const SIZES = {
  desktop: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
};

const PHONE_DEVICE = {
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
};

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

function stats(deltas: number[]): FrameStats {
  const sorted = [...deltas].sort((first, second) => first - second);
  const at = (share: number) =>
    sorted[Math.min(Math.floor(sorted.length * share), sorted.length - 1)] ?? 0;
  const round = (value: number) => Math.round(value * 10) / 10;

  return {
    frames: sorted.length,
    medianMs: round(at(0.5)),
    p95Ms: round(at(0.95)),
    maxMs: round(sorted[sorted.length - 1] ?? 0),
    over33Ms: sorted.filter((delta) => delta > 33.4).length,
    over50Ms: sorted.filter((delta) => delta > 50).length,
  };
}

/** What the renderer has spent so far, by the browser's own count. */
type Spent = {
  layouts: number;
  styleRecalcs: number;
  layoutMs: number;
  styleMs: number;
  scriptMs: number;
};

async function spentSoFar(session: CDPSession): Promise<Spent> {
  const { metrics } = await session.send('Performance.getMetrics');
  const value = (name: string) =>
    metrics.find((metric) => metric.name === name)?.value ?? 0;
  return {
    layouts: value('LayoutCount'),
    styleRecalcs: value('RecalcStyleCount'),
    layoutMs: value('LayoutDuration') * 1000,
    styleMs: value('RecalcStyleDuration') * 1000,
    scriptMs: value('ScriptDuration') * 1000,
  };
}

/**
 * The fields of a `long-animation-frame` entry read here. Typed locally: the
 * DOM lib does not carry them yet.
 */
type LongFrame = PerformanceEntry & {
  scripts?: readonly { forcedStyleAndLayoutDuration: number }[];
};

/** Starts sampling every animation frame of the page. */
async function sampleFrames(page: Page): Promise<void> {
  await page.evaluate(() => {
    const sample: FrameSample = {
      deltas: [],
      moving: [],
      long: [],
      forcedLayoutMs: 0,
      stopped: false,
    };
    window.__fxFrames = sample;

    let last = performance.now();
    let lastPlace = '';
    const tick = (now: number) => {
      const cursor = document.querySelector<HTMLElement>(
        '[data-demo-agent-cursor]'
      );
      const place = cursor?.style.transform ?? '';
      sample.deltas.push(now - last);
      sample.moving.push(place !== lastPlace && lastPlace !== '');
      last = now;
      lastPlace = place;
      if (!sample.stopped) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);

    const supported = PerformanceObserver.supportedEntryTypes;
    if (!supported.includes('long-animation-frame')) return;
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        sample.long.push(entry.duration);
        // Entries of the observed type carry the fields `LongFrame` reads.
        const frame = entry as LongFrame;
        for (const script of frame.scripts ?? []) {
          sample.forcedLayoutMs += script.forcedStyleAndLayoutDuration;
        }
      }
    });
    observer.observe({ type: 'long-animation-frame' });
  });
}

async function takeFrames(page: Page): Promise<FrameSample> {
  return page.evaluate(() => {
    const sample = window.__fxFrames;
    if (!sample) throw new Error('no frames were sampled');
    sample.stopped = true;
    return sample;
  });
}

/** Saves stills of the recording, `perSecond` of them for each second. */
function extractStills(video: string, prefix: string, perSecond: number): void {
  const result = spawnSync(
    'ffmpeg',
    ['-y', '-i', video, '-vf', `fps=${perSecond}`, `${prefix}-%04d.png`],
    { stdio: 'ignore' }
  );
  if (result.status !== 0) {
    console.error('ffmpeg did not extract stills; the recording is kept');
  }
}

async function main(): Promise<void> {
  const baseUrl = process.argv[2];
  if (!baseUrl || baseUrl.startsWith('--')) {
    console.error('usage: bun src/demo/agent/fx/fx-check.ts <demo url>');
    process.exit(2);
  }

  const outDir = resolve(argument('out') ?? '/tmp/demo-agent-fx');
  mkdirSync(outDir, { recursive: true });
  const viewport: Viewport =
    argument('viewport') === 'phone' ? 'phone' : 'desktop';
  const locale = argument('locale') === 'en' ? 'en' : 'de';
  const speed = Number(argument('speed') ?? 1);
  const reduced = argument('motion') === 'reduce';
  const scheme = argument('scheme') === 'dark' ? 'dark' : 'light';
  const chapters = (argument('chapters') ?? 'home-und-aufgabe,branding')
    .split(',')
    .filter((id) => id.length > 0);
  const perSecond = Number(argument('frames') ?? DEFAULT_STILLS_PER_SECOND);

  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: SIZES[viewport],
    ...(viewport === 'phone' ? PHONE_DEVICE : {}),
    locale: locale === 'en' ? 'en-US' : 'de-AT',
    timezoneId: 'Europe/Vienna',
    reducedMotion: reduced ? 'reduce' : 'no-preference',
    colorScheme: scheme,
    recordVideo: { dir: outDir, size: SIZES[viewport] },
  });
  // A dev server's hot reload would restart the page in the middle of a
  // recording: its socket opens here and never hears of a change.
  const host = new URL(baseUrl).host;
  await context.routeWebSocket(
    (url) => url.host === host,
    () => undefined
  );
  const recordingSince = Date.now();
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));

  const url = new URL(demoUrl({ baseUrl, locale, reset: true }, '/home'));
  url.searchParams.set('demo-shell', '');
  // The live agent is one of the demo's tools.
  url.searchParams.set('demo-tools', '');
  await page.goto(url.href.replace(/=(?=&|#|$)/g, ''), {
    waitUntil: 'commit',
    timeout: LOAD_TIMEOUT_MS,
  });
  await waitForDemo(page, 600, LOAD_TIMEOUT_MS);
  await page.waitForFunction(
    () => window.__MACRO_DEMO__?.agent !== undefined,
    undefined,
    { timeout: LOAD_TIMEOUT_MS }
  );
  const loadSeconds = Math.round((Date.now() - recordingSince) / 1000);

  // One session for both readings: its counts start when it is enabled.
  const metrics = await page.context().newCDPSession(page);
  await metrics.send('Performance.enable');
  await sampleFrames(page);
  const before = await spentSoFar(metrics);
  const runs: { chapter: string; result: RunResult | undefined }[] = [];
  const started = Date.now();
  if (chapters.length > 1) {
    const result = await page.evaluate(
      (tourSpeed) => window.__MACRO_DEMO__?.agent?.tour({ speed: tourSpeed }),
      speed
    );
    runs.push({ chapter: 'tour', result });
  } else {
    for (const chapter of chapters) {
      const result = await page.evaluate(
        ([id, chapterSpeed]) =>
          window.__MACRO_DEMO__?.agent?.run(id, { speed: chapterSpeed }),
        [chapter, speed] as const
      );
      runs.push({ chapter, result });
    }
  }
  const playedMs = Date.now() - started;
  const frames = await takeFrames(page);
  const after = await spentSoFar(metrics);
  // The summary and its counters play after the run has ended.
  await page.waitForTimeout(3000);

  const video = page.video();
  await context.close();
  await browser.close();

  const options = [reduced ? 'still' : '', scheme === 'dark' ? 'dark' : '']
    .filter((option) => option.length > 0)
    .map((option) => `-${option}`)
    .join('');
  const name = `${chapters.length > 1 ? 'tour' : chapters[0]}-${viewport}-${locale}${options}`;
  const recorded = await video?.path();
  const file = join(outDir, `${name}.webm`);
  if (recorded) {
    renameSync(recorded, file);
    extractStills(file, join(outDir, name), perSecond);
  }

  const flying = frames.deltas.filter((_delta, index) => frames.moving[index]);
  const perFrame = (total: number) =>
    Math.round((total / Math.max(frames.deltas.length, 1)) * 100) / 100;
  const report = {
    name,
    video: recorded ? file : undefined,
    // The recording starts with the page load: stills before this are loading.
    loadSeconds,
    playedSeconds: Math.round(playedMs / 1000),
    runs: runs.map(({ chapter, result }) => ({
      chapter,
      status: result?.status,
      error: result?.error,
      steps: result?.outcomes.length ?? 0,
      notOk: (result?.outcomes ?? []).filter(
        (step) => step.status === 'failed' || step.status === 'skipped'
      ),
    })),
    frames: {
      all: stats(frames.deltas),
      whileCursorFlies: stats(flying),
      longAnimationFrames: frames.long.length,
      longestAnimationFrameMs: Math.round(Math.max(0, ...frames.long)),
      forcedLayoutMs: Math.round(frames.forcedLayoutMs),
    },
    // Counts do not depend on how busy the machine is: a layout per frame
    // or less means nothing lays the page out twice in a frame.
    perFrame: {
      layouts: perFrame(after.layouts - before.layouts),
      styleRecalcs: perFrame(after.styleRecalcs - before.styleRecalcs),
      layoutMs: perFrame(after.layoutMs - before.layoutMs),
      styleMs: perFrame(after.styleMs - before.styleMs),
      scriptMs: perFrame(after.scriptMs - before.scriptMs),
    },
    pageErrors,
  };
  console.log(JSON.stringify(report, null, 2));

  const failed = report.runs.some((run) => run.status !== 'done');
  process.exit(failed || pageErrors.length > 0 ? 1 : 0);
}

await main();
