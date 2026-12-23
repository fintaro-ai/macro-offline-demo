/**
 * The filmed page as the recorder drives it: a headless Chromium whose frames
 * are drawn only when asked for (`HeadlessExperimental.beginFrame`), with the
 * film's clock inside (`page/install.ts`). One frame of the page is then one
 * frame of the film: its layout, its observers and its picture belong to the
 * same moment.
 */
import { join } from 'node:path';
import type { Browser, CDPSession, Page, Request } from 'playwright';
import { loadPlaywright } from '../smoke';
import type {
  FilmApi,
  FilmFailure,
  FilmLine,
  FilmReport,
  FilmSetup,
} from './page/install';

export type FilmPageOptions = {
  url: string;
  size: { width: number; height: number };
  scale: number;
  fps: number;
  locale: 'de' | 'en';
  startDate: number;
  startSelector: string;
  tracks: FilmSetup['tracks'];
};

export type FilmPage = {
  /** Every act of the show, in order. */
  acts: string[];
  /**
   * Moves the page to a frame of the film, counted from the show's start. While
   * the next screen opens out of sight the page goes on and the film waits.
   */
  goTo: (frame: number) => Promise<FilmReport>;
  /** The page as it stands now, as a PNG. */
  picture: () => Promise<Buffer>;
  /** The page lays itself out and nobody sees it: for acts that are passed. */
  pass: () => Promise<void>;
  drawFigure: (on: boolean) => Promise<void>;
  moments: () => Promise<ReturnType<FilmApi['moments']>>;
  lines: () => Promise<FilmLine[]>;
  failure: () => Promise<FilmFailure | undefined>;
  /** Uncaught errors of the page so far. */
  pageErrors: string[];
  close: () => Promise<void>;
};

const TIME_ZONE = 'Europe/Vienna';
const LOAD_TIMEOUT_MS = 240_000;
/** While the page loads it is drawn about as often as on a screen. */
const LOADING_FRAME_MS = 16;
const ASK_EVERY_FRAMES = 6;
/** A request that never ends does not stop the film. */
const LONGEST_REQUEST_MS = 15_000;
const REQUEST_LOOK_MS = 4;

/** Lossless, and packed no longer than it takes to send. */
const PICTURE = { format: 'png', optimizeForSpeed: true } as const;

/** WebGL without a graphics card. */
export const WEBGL_ARGS = [
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
];

const BROWSER_ARGS = [
  ...WEBGL_ARGS,
  // Every frame is asked for, and complete when it comes.
  '--enable-begin-frame-control',
  '--run-all-compositor-stages-before-draw',
  '--disable-new-content-rendering-timeout',
  '--disable-threaded-animation',
  '--disable-threaded-scrolling',
  '--disable-checker-imaging',
];

async function pageScript(setup: FilmSetup): Promise<string> {
  const built = await Bun.build({
    entrypoints: [join(import.meta.dir, 'page/install.ts')],
    target: 'browser',
    format: 'iife',
    define: { FILM_SETUP: JSON.stringify(setup) },
  });
  const [script] = built.outputs;
  if (!script) throw new Error('the page script could not be bundled');
  return script.text();
}

/** Whether the page still loads something (chunks, pictures, fonts). */
function watchRequests(page: Page): () => boolean {
  const open = new Map<Request, number>();
  page.on('request', (request) => open.set(request, Date.now()));
  page.on('requestfinished', (request) => open.delete(request));
  page.on('requestfailed', (request) => open.delete(request));
  return () => {
    const oldest = Date.now() - LONGEST_REQUEST_MS;
    return [...open.values()].some((since) => since > oldest);
  };
}

/** Opens a page whose frames only this session draws. */
async function openControlledPage(
  browser: Browser,
  options: FilmPageOptions
): Promise<{ page: Page; session: CDPSession }> {
  const context = await browser.newContext({
    viewport: null,
    locale: options.locale === 'en' ? 'en-US' : 'de-AT',
    timezoneId: TIME_ZONE,
  });
  const first = await context.newPage();
  const about = await context.newCDPSession(first);
  const { targetInfo } = await about.send('Target.getTargetInfo');

  const control = await browser.newBrowserCDPSession();
  const opened = context.waitForEvent('page');
  await control.send('Target.createTarget', {
    url: 'about:blank',
    browserContextId: targetInfo.browserContextId,
    enableBeginFrameControl: true,
    ...options.size,
  });
  const page = await opened;
  await first.close();
  return { page, session: await context.newCDPSession(page) };
}

export async function openFilmPage(
  options: FilmPageOptions
): Promise<FilmPage> {
  const { hostname } = new URL(options.url);
  const browser = await loadPlaywright().chromium.launch({
    args: [
      ...BROWSER_ARGS,
      `--force-device-scale-factor=${options.scale}`,
      // The page reaches the demo's own server and nothing else.
      '--no-proxy-server',
      `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE ${hostname}`,
    ],
  });
  const { page, session } = await openControlledPage(browser, options);

  const pageErrors: string[] = [];
  page.on('pageerror', (error) => {
    pageErrors.push(`${error.name}: ${error.message}`);
  });
  const loading = watchRequests(page);
  const ask = <Answer>(call: string) =>
    page.evaluate<Answer>(`window.__SHOW_FILM__.${call}`);

  /** The time drawn last, on the browser's own clock (`TimeTicks`). */
  let ticks = Number(process.hrtime.bigint()) / 1e6;
  const frameMs = 1000 / options.fps;
  const draw = (
    ms: number,
    how: { noDisplayUpdates?: boolean; screenshot?: typeof PICTURE } = {}
  ) => {
    ticks += ms;
    return session.send('HeadlessExperimental.beginFrame', {
      frameTimeTicks: ticks,
      interval: ms,
      ...how,
    });
  };

  /** Draws frames in real time until the show has begun. */
  const waitForShow = async (): Promise<string[]> => {
    const deadline = Date.now() + LOAD_TIMEOUT_MS;
    for (let count = 0; Date.now() < deadline; count += 1) {
      ticks = Math.max(ticks, Number(process.hrtime.bigint()) / 1e6);
      await draw(LOADING_FRAME_MS);
      await Bun.sleep(LOADING_FRAME_MS / 2);
      if (count % ASK_EVERY_FRAMES > 0) continue;
      // A page that reloads into its start has nothing to say meanwhile.
      const acts = await ask<string[] | undefined>('begun()').catch(
        () => undefined
      );
      if (acts) return acts;
    }
    throw new Error(
      `no show began within ${LOAD_TIMEOUT_MS / 1000} s on ${options.url}${pageErrors.map((error) => `\n${error}`).join('')}`
    );
  };

  const arrive = async (call: string): Promise<FilmReport> => {
    let report = await ask<FilmReport>(call);
    // What the server sent may ask for more.
    while (loading()) {
      while (loading()) await Bun.sleep(REQUEST_LOOK_MS);
      report = await ask<FilmReport>('settle()');
    }
    return report;
  };
  const pass = async (): Promise<void> => {
    await draw(frameMs, { noDisplayUpdates: true });
  };
  const goTo = async (frame: number): Promise<FilmReport> => {
    let report = await arrive(`step(${frame * frameMs})`);
    while (report.unseen && report.progress === 'playing') {
      await pass();
      report = await arrive(`skip(${frameMs})`);
    }
    return report;
  };

  try {
    await page.addInitScript({
      content: await pageScript({
        startDate: options.startDate,
        openedAt: Date.now(),
        tracks: options.tracks,
        startSelector: options.startSelector,
      }),
    });
    await page.goto(options.url, { waitUntil: 'commit' });
    const acts = await waitForShow();

    return {
      acts,
      goTo,
      picture: async () => {
        const { screenshotData } = await draw(frameMs, {
          screenshot: PICTURE,
        });
        if (!screenshotData) throw new Error('the browser drew no picture');
        return Buffer.from(screenshotData, 'base64');
      },
      pass,
      drawFigure: (on) => ask(`drawFigure(${on})`),
      moments: () => ask('moments()'),
      lines: () => ask('lines()'),
      failure: () => ask('failure()'),
      pageErrors,
      close: () => browser.close(),
    };
  } catch (error) {
    await browser.close();
    throw error;
  }
}
