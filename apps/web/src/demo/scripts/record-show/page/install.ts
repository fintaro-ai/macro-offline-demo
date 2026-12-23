/**
 * Runs in the filmed page before any of its own scripts: puts the page on
 * the film's clock (`clock.ts`) and offers `window.__SHOW_FILM__` to the
 * recorder. The page loads in real time; when the show opens its stage, time
 * stops, and from then on only `step` moves it. Bundled by `../film-page.ts`,
 * which fills in `FILM_SETUP`.
 */

import type { VoiceTrack } from '../../../agent/show/core/speech';
import type { ShowRecordingApi } from '../../../agent/show/recording';
import type { ShowMoment } from '../../../agent/show/state';
import type {} from '../../../runtime/api';
import { Activity, watchActivity } from './activity';
import { FilmedAnimations } from './animations';
import { ShowClock } from './clock';
import { type FigureCanvas, watchFigureCanvas } from './figure-canvas';
import { SkippedTime } from './skipped-time';

export type FilmSetup = {
  /** The page's date and time when the show begins, in Unix milliseconds. */
  startDate: number;
  /** When the recorder opened the page, on the real clock. */
  openedAt: number;
  /** The recorded voice, by line id. */
  tracks: Readonly<Record<string, VoiceTrack>>;
  /** What appears on the page as the show begins. */
  startSelector: string;
};

export type FilmLine = { id: string; text: string };

/** What the recorder has to know about the page after each step. */
export type FilmReport = {
  /** The act on stage; undefined before the first. */
  act: string | undefined;
  /** The clip this moment is a part of (`ShowMoment`, `begin` to `end`). */
  clip: string | undefined;
  /** The film's last picture has been shown, whatever the page still does. */
  closed: boolean;
  /** The next screen opens out of sight: `skip` until there is one to film. */
  unseen: boolean;
  /** It has ended once its last act is over and the page is whole again. */
  progress: 'playing' | 'ended' | 'failed';
  line: FilmLine | undefined;
};

export type FilmFailure = { error: string; step: string | undefined };

export type FilmApi = {
  /** Undefined until the show has begun; then every act's id, in order. */
  begun: () => string[] | undefined;
  /** Moves the page to `ms` after the show began, and waits until it is done. */
  step: (ms: number) => Promise<FilmReport>;
  /** The page's time goes on by `ms`, and the film's does not. */
  skip: (ms: number) => Promise<FilmReport>;
  /** Waits again, without moving time: something arrived from the server. */
  settle: () => Promise<FilmReport>;
  /** Whether the 3D figure is drawn. */
  drawFigure: (on: boolean) => void;
  /** What happened when, in milliseconds after the show began. */
  moments: () => ShowMoment[];
  /** Everything the show and its tutorial say. */
  lines: () => FilmLine[];
  failure: () => FilmFailure | undefined;
};

/** What the windows of one page share. */
type FilmCore = {
  clock: ShowClock;
  activity: Activity;
  dateNow: () => number;
  /** The story goes on: from now on the date is `ms` later. */
  later: (ms: number) => void;
  random: () => number;
  roots: Set<WeakRef<ShadowRoot>>;
  documents: Set<Document>;
};

type Host = Window & typeof globalThis;

declare const FILM_SETUP: FilmSetup;

declare global {
  interface Window {
    __SHOW_FILM__?: FilmApi;
    __SHOW_FILM_CORE__?: FilmCore;
  }
}

/** The page loads in the minutes before the show, so its date never jumps back. */
const LOADING_MS = 120_000;
/** Real time given to other threads while the page waits for them. */
const PAUSE_MS = 1;
const RANDOM_SEED = 0x5ee1;
/** What idle work may use up each time it is asked, so it always does as much. */
const IDLE_ROUNDS = 8;

/** The same numbers in every recording (mulberry32). */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

function createCore(host: Host, setup: FilmSetup): FilmCore {
  const now = host.performance.now.bind(host.performance);
  const realDate = host.Date.now;
  const realRandom = host.Math.random;
  const setNative = host.setTimeout.bind(host);
  const clearNative = host.clearTimeout.bind(host);

  const hop = () =>
    new Promise<void>((resolve) => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => {
        port1.close();
        resolve();
      };
      port2.postMessage(undefined);
    });

  const clock = new ShowClock({
    now,
    setTimeout: (run, ms) => setNative(run, ms),
    clearTimeout: (handle) => clearNative(handle),
    requestFrame: host.requestAnimationFrame.bind(host),
    cancelFrame: host.cancelAnimationFrame.bind(host),
    hop,
    report: host.reportError.bind(host),
  });
  const activity = new Activity({
    now,
    hop,
    pause: () => new Promise((resolve) => setNative(resolve, PAUSE_MS)),
  });

  const seeded = seededRandom(RANDOM_SEED);
  let stop: { at: number; date: number } | undefined;
  let laterBy = 0;
  const dateNow = () => {
    if (stop) return Math.floor(stop.date + clock.now() - stop.at + laterBy);
    const loaded = setup.startDate - LOADING_MS + (realDate() - setup.openedAt);
    if (clock.frozen) {
      stop = { at: clock.now(), date: Math.max(setup.startDate, loaded) };
      return stop.date;
    }
    return loaded;
  };

  return {
    clock,
    activity,
    dateNow,
    later: (ms) => {
      laterBy += ms;
    },
    random: () => (clock.frozen ? seeded() : realRandom()),
    roots: new Set(),
    documents: new Set(),
  };
}

function installDate(host: Host, core: FilmCore): void {
  const RealDate = host.Date;
  const FilmDate = new Proxy(RealDate, {
    construct: (target, values, called) =>
      Reflect.construct(
        target,
        values.length > 0 ? values : [core.dateNow()],
        called
      ),
    apply: () => new RealDate(core.dateNow()).toString(),
    get: (target, key) =>
      key === 'now' ? core.dateNow : Reflect.get(target, key),
  });
  RealDate.prototype.constructor = FilmDate;
  host.Date = FilmDate;
}

function installTimers(host: Host, core: FilmCore): void {
  const { clock } = core;
  const alive = () => !host.closed;
  const nativeTimeout = host.setTimeout;

  const timer =
    (repeat: boolean) =>
    (run: TimerHandler, delay = 0, ...values: unknown[]): number => {
      // Code given as text is not worth running on the film's clock.
      if (typeof run !== 'function') return nativeTimeout(run, delay);
      return clock.setTimer({
        run: () => run.apply(host, values),
        delay: Number(delay),
        repeat,
        alive,
      });
    };
  const clear = (id: number | undefined) => clock.clearTimer(Number(id));

  // A frame inside the page counts its own time from its own beginning.
  const origin = clock.now() - host.performance.now();
  const now = () => clock.now() - origin;

  Object.assign(host, {
    setTimeout: timer(false),
    setInterval: timer(true),
    clearTimeout: clear,
    clearInterval: clear,
    requestAnimationFrame: (run: FrameRequestCallback) =>
      clock.requestFrame(() => {
        if (alive()) run.call(host, now());
      }),
    cancelAnimationFrame: (id: number) => clock.cancelFrame(id),
    requestIdleCallback: (run: IdleRequestCallback) =>
      clock.setTimer({
        run: () => {
          let rounds = IDLE_ROUNDS;
          run.call(host, {
            didTimeout: false,
            timeRemaining: () => Math.max(rounds--, 0),
          });
        },
        delay: 1,
        alive,
      }),
    cancelIdleCallback: clear,
  });

  Object.defineProperty(host.performance, 'now', { value: now });
  Object.defineProperty(host.performance, 'timeOrigin', {
    get: () => core.dateNow() - now(),
  });
  Object.defineProperty(host.Event.prototype, 'timeStamp', { get: now });
  host.AbortSignal.timeout = (ms) => {
    const limit = new host.AbortController();
    host.setTimeout(
      () => limit.abort(new DOMException('signal timed out', 'TimeoutError')),
      ms
    );
    return limit.signal;
  };
}

/** `document.getAnimations()` leaves out what runs inside shadow roots. */
function watchShadowRoots(host: Host, core: FilmCore): void {
  const { prototype } = host.Element;
  const { attachShadow } = prototype;
  prototype.attachShadow = function (options) {
    const root = Reflect.apply(attachShadow, this, [options]);
    core.roots.add(new WeakRef(root));
    return root;
  };
}

function* animationRoots(core: FilmCore): Generator<Document | ShadowRoot> {
  for (const each of core.documents) {
    if (each.defaultView) yield each;
    else core.documents.delete(each);
  }
  for (const reference of core.roots) {
    const root = reference.deref();
    if (!root) core.roots.delete(reference);
    else if (root.isConnected) yield root;
  }
}

/** Puts one window of the page on the film's clock. */
function installWindow(host: Host, core: FilmCore): void {
  installDate(host, core);
  installTimers(host, core);
  watchShadowRoots(host, core);
  watchActivity(host, core.activity);
  host.Math.random = core.random;
  core.documents.add(host.document);

  // The caret blinks on the browser's clock; in a film it stands still.
  const calm = new host.CSSStyleSheet();
  calm.replaceSync(':root { caret-animation: manual }');
  host.document.adoptedStyleSheets.push(calm);
}

function agentState() {
  return window.__MACRO_DEMO__?.agent?.state();
}

/** Nobody is there who could let a held show go on. */
const HELD = new Set(['failed', 'stopped', 'paused', 'takeover']);

function progressOf(
  status: string | undefined,
  onStage: boolean
): FilmReport['progress'] {
  if (status && HELD.has(status)) return 'failed';
  return status === 'done' && !onStage ? 'ended' : 'playing';
}

/** The show's part of a scene's id: `<chapter>:<act>`. */
function actOf(sceneId: string): string {
  return sceneId.slice(sceneId.indexOf(':') + 1);
}

function createFilm(
  core: FilmCore,
  figure: FigureCanvas,
  setup: FilmSetup
): FilmApi {
  const { clock, activity } = core;
  const animations = new FilmedAnimations();
  const skipped = new SkippedTime();
  let since = 0;
  /** Where the show's run stood when it was last seen. */
  let act: string | undefined;
  let status: string | undefined;

  // The voice's times go in as soon as the page can take them.
  let recording: ShowRecordingApi | undefined;
  Object.defineProperty(window, '__MACRO_SHOW__', {
    configurable: true,
    get: () => recording,
    set: (api: ShowRecordingApi | undefined) => {
      recording = api;
      api?.voice(setup.tracks);
      api?.onLater(core.later);
    },
  });

  const start = new MutationObserver(() => {
    if (!document.querySelector(setup.startSelector)) return;
    start.disconnect();
    since = clock.freeze();
    core.dateNow();
    animations.hold(animationRoots(core), since);
  });
  start.observe(document, { childList: true, subtree: true });

  const lineNow = (): FilmLine | undefined => {
    const id = recording
      ?.moments()
      .filter((moment) => moment.kind === 'line')
      .at(-1)?.id;
    const text = document
      .querySelector('.demo-show-words')
      ?.textContent?.replace(/\s+/g, ' ')
      .trim();
    return id && text ? { id, text } : undefined;
  };

  /** The film's edge passed last: where one begins, or where it ends. */
  const edgeNow = () =>
    recording
      ?.moments()
      .findLast(({ kind }) => kind === 'begin' || kind === 'end');

  const settle = async (): Promise<FilmReport> => {
    await activity.settle();
    // Last, so what the page has just begun starts with this frame.
    animations.place(animationRoots(core), clock.now());
    const { scenes, run } = agentState() ?? {};
    const scene = run && scenes?.[run.sceneIndex];
    if (scene) act = actOf(scene.id);
    // A run that is over may be put away before the page is whole again.
    if (run) status = run.status;
    const edge = edgeNow();
    return {
      act,
      clip: edge?.kind === 'begin' ? edge.id : undefined,
      closed: edge?.kind === 'end',
      unseen: recording?.unseen() ?? false,
      progress: progressOf(
        status,
        document.querySelector(setup.startSelector) !== null
      ),
      line: lineNow(),
    };
  };

  const moveTo = async (at: number): Promise<FilmReport> => {
    await clock.advance(at, async () => {
      await activity.settle();
    });
    return settle();
  };

  return {
    begun: () =>
      clock.frozen
        ? (agentState()?.scenes ?? []).map((scene) => actOf(scene.id))
        : undefined,
    step: (ms) => moveTo(since + ms + skipped.ms),
    skip: (ms) => {
      const now = clock.now();
      skipped.add(now, ms);
      return moveTo(now + ms);
    },
    settle,
    drawFigure: figure.show,
    moments: () =>
      (recording?.moments() ?? []).map((moment) => ({
        ...moment,
        at: moment.at - since - skipped.before(moment.at),
      })),
    lines: () =>
      (recording?.lines() ?? []).map(({ id, text }) => ({ id, text })),
    failure: () => {
      const run = agentState()?.run;
      if (!run || !HELD.has(run.status)) return undefined;
      const failed = run.outcomes.findLast(
        (outcome) => outcome.status === 'failed'
      );
      return {
        error: run.error ?? `the show stands still: ${run.status}`,
        step:
          failed && [failed.label, failed.detail].filter(Boolean).join(': '),
      };
    },
  };
}

/** The core of the page this window is a frame of, if it is one. */
function outerCore(): FilmCore | undefined {
  try {
    return window.parent === window
      ? undefined
      : window.parent.__SHOW_FILM_CORE__;
  } catch {
    // A page of another origin: this window keeps a clock of its own.
    return undefined;
  }
}

const outer = outerCore();
const core = outer ?? createCore(window, FILM_SETUP);
window.__SHOW_FILM_CORE__ = core;
installWindow(window, core);
if (!outer) {
  window.__SHOW_FILM__ = createFilm(
    core,
    watchFigureCanvas(window),
    FILM_SETUP
  );
}
