/**
 * What a booking simulator frame (`?demo-sim`) shows differently from the
 * page around it: its colour scheme (`?demo-scheme=light|dark`) and the
 * guest's time zone (`?demo-tz=<IANA zone>`). Both stay inside the frame:
 * the app's theme mode is saved in localStorage, which the frames share
 * with the page, so a frame reads it as "follow the system" and answers the
 * colour-scheme query itself, and it never writes the mode back.
 *
 * A frame also keeps out of the browser's history. Frames share one history
 * with the page around them, and the app's router goes back by the number of
 * entries it believes lie between two of its own: with entries of other
 * documents in between it went back too far and took the page around the
 * frames along. So a frame replaces its entry where the app would add one;
 * the Back button then leaves the simulator in one step.
 *
 * `install.ts` calls this before any app module reads the theme, the zone
 * or the history. A page that is not a simulator frame is never changed.
 * Later choices of the page arrive as messages (`frame-path.ts`): a new
 * scheme answers the colour-scheme query anew and tells its listeners, so
 * the app switches its theme in place; a new zone is used by every format
 * made from then on.
 */
import { SIMULATOR_FRAME_PARAM } from './bridge';

export const FRAME_SCHEME_PARAM = 'demo-scheme';
export const FRAME_TIME_ZONE_PARAM = 'demo-tz';

const THEME_MODE_KEY = 'macro-theme-mode';
const SCHEME_QUERY = /\(\s*prefers-color-scheme:\s*(dark|light)\s*\)/;

export type FrameScheme = 'light' | 'dark';

/** The frame's scheme once `applyScheme` ran; the queries read it live. */
let frameScheme: FrameScheme | undefined;
const schemeQueries: SchemeQueryList[] = [];

type SchemeListener = (event: MediaQueryListEvent) => void;

/** A colour-scheme query answered by the frame's scheme, not the system's. */
class SchemeQueryList {
  onchange: ((event: MediaQueryListEvent) => void) | null = null;
  private readonly listeners = new Set<SchemeListener>();
  constructor(
    readonly media: string,
    private readonly asked: FrameScheme
  ) {}
  get matches(): boolean {
    return frameScheme === this.asked;
  }
  addEventListener(_type: string, listener: SchemeListener): void {
    this.listeners.add(listener);
  }
  removeEventListener(_type: string, listener: SchemeListener): void {
    this.listeners.delete(listener);
  }
  addListener(listener: SchemeListener): void {
    this.listeners.add(listener);
  }
  removeListener(listener: SchemeListener): void {
    this.listeners.delete(listener);
  }
  dispatchEvent(): boolean {
    return false;
  }
  /** Tells the listeners the answer changed. */
  notify(): void {
    const event = {
      matches: this.matches,
      media: this.media,
    } as MediaQueryListEvent;
    this.onchange?.(event);
    for (const listener of this.listeners) listener(event);
  }
}

/** Answers the colour-scheme query with `scheme` (studio frames use it too). */
export function applyScheme(scheme: FrameScheme): void {
  frameScheme = scheme;
  const matchMedia = window.matchMedia.bind(window);
  window.matchMedia = (query: string) => {
    const asked = SCHEME_QUERY.exec(query)?.[1];
    if (asked === 'dark' || asked === 'light') {
      const list = new SchemeQueryList(query, asked);
      schemeQueries.push(list);
      return list as unknown as MediaQueryList;
    }
    return matchMedia(query);
  };
  const getItem = Storage.prototype.getItem;
  const setItem = Storage.prototype.setItem;
  Storage.prototype.getItem = function (this: Storage, key: string) {
    if (key === THEME_MODE_KEY && this === window.localStorage)
      return JSON.stringify('system');
    return getItem.call(this, key);
  };
  Storage.prototype.setItem = function (
    this: Storage,
    key: string,
    value: string
  ) {
    if (key === THEME_MODE_KEY && this === window.localStorage) return;
    setItem.call(this, key, value);
  };
}

/** Switches a frame's scheme in place; false outside a simulator frame. */
export function setFrameScheme(scheme: FrameScheme): boolean {
  if (frameScheme === undefined) return false;
  if (frameScheme === scheme) return true;
  frameScheme = scheme;
  for (const list of schemeQueries) list.notify();
  return true;
}

function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The guest's zone once `applyTimeZone` ran; every new format reads it. */
let frameZone: string | undefined;

/** Formats without an explicit zone use the guest's (the picker reads it). */
function applyTimeZone(zone: string): void {
  frameZone = zone;
  const Original = Intl.DateTimeFormat;
  const Patched = function (
    locales?: string | string[],
    options?: Intl.DateTimeFormatOptions
  ) {
    return new Original(locales, {
      ...options,
      timeZone: options?.timeZone ?? frameZone,
    });
  } as unknown as typeof Intl.DateTimeFormat;
  Object.defineProperty(Patched, 'prototype', { value: Original.prototype });
  Patched.supportedLocalesOf = Original.supportedLocalesOf.bind(Original);
  Intl.DateTimeFormat = Patched;
}

/**
 * Switches a frame's guest zone; true when it changed. Views read the zone
 * when they open, so the caller opens the page again.
 */
export function setFrameTimeZone(zone: string): boolean {
  if (frameZone === undefined || frameZone === zone || !isTimeZone(zone))
    return false;
  frameZone = zone;
  return true;
}

/**
 * Navigation inside the frame replaces its one history entry. Also used by
 * the studio frames and the UI kit variants' frames (`variants/frame-env.ts`).
 */
export function keepOutOfHistory(): void {
  const replaceState = window.history.replaceState.bind(window.history);
  window.history.pushState = (state, unused, url) =>
    replaceState(state, unused, url);
}

/** Applies the frame's scheme, zone and history; does nothing outside a simulator frame. */
export function applySimulatorFrameEnvironment(): void {
  if (typeof window === 'undefined' || window.parent === window) return;
  const params = new URLSearchParams(location.search);
  if (!params.has(SIMULATOR_FRAME_PARAM)) return;
  keepOutOfHistory();
  const scheme = params.get(FRAME_SCHEME_PARAM);
  if (scheme === 'light' || scheme === 'dark') applyScheme(scheme);
  const zone = params.get(FRAME_TIME_ZONE_PARAM);
  if (zone && isTimeZone(zone)) applyTimeZone(zone);
}
