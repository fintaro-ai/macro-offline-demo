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
 */
import { SIMULATOR_FRAME_PARAM } from './bridge';

export const FRAME_SCHEME_PARAM = 'demo-scheme';
export const FRAME_TIME_ZONE_PARAM = 'demo-tz';

const THEME_MODE_KEY = 'macro-theme-mode';
const SCHEME_QUERY = /\(\s*prefers-color-scheme:\s*(dark|light)\s*\)/;

function fixedQueryList(media: string, matches: boolean): MediaQueryList {
  return {
    matches,
    media,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  };
}

function applyScheme(scheme: 'light' | 'dark'): void {
  const matchMedia = window.matchMedia.bind(window);
  window.matchMedia = (query: string) => {
    const asked = SCHEME_QUERY.exec(query)?.[1];
    if (asked) return fixedQueryList(query, asked === scheme);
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

function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** Formats without an explicit zone use the guest's (the picker reads it). */
function applyTimeZone(zone: string): void {
  const Original = Intl.DateTimeFormat;
  const Patched = function (
    locales?: string | string[],
    options?: Intl.DateTimeFormatOptions
  ) {
    return new Original(locales, {
      ...options,
      timeZone: options?.timeZone ?? zone,
    });
  } as unknown as typeof Intl.DateTimeFormat;
  Object.defineProperty(Patched, 'prototype', { value: Original.prototype });
  Patched.supportedLocalesOf = Original.supportedLocalesOf.bind(Original);
  Intl.DateTimeFormat = Patched;
}

/** Navigation inside the frame replaces its one history entry. */
function keepOutOfHistory(): void {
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
