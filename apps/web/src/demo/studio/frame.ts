import { refreshTouchDevice } from '@core/mobile/isTouchDevice';
import {
  applyScheme,
  FRAME_SCHEME_PARAM,
  type FrameScheme,
  keepOutOfHistory,
} from '../booking/frame-env';
import { FRAME_PARAM } from '../mode';
import { stripUrlState } from '../url-state/params';
import { FRAME_KIT_PARAM, type FrameKit } from './engine/draft';

// The Branding Studio's device frames (Devices section) load the app with
// `?demo-frame=desktop|phone|tablet`. Inside such a frame the app takes the
// layout the device gets (a touch screen answers the pointer and hover
// queries for phone and tablet), keeps out of the page's history, and, with
// `?demo-scheme=light|dark`, shows that scheme whatever the page shows
// (booking/frame-env.ts), so light and dark can sit side by side.
// `?demo-frame-kit=draft|saved` picks the studio draft or the saved kit
// (engine/draft.ts). `install.ts` calls this before any app module reads them;
// a page that is not framed is never changed.

export type FrameDevice = 'desktop' | 'phone' | 'tablet';

const DEVICES: readonly FrameDevice[] = ['desktop', 'phone', 'tablet'];
const TOUCH_QUERY = /\((any-)?(pointer:\s*coarse|hover:\s*none)\)/;
const MOUSE_QUERY = /\((any-)?(pointer:\s*fine|hover:\s*hover)\)/;

/** A media query answer that never changes. */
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

function frameDevice(params: URLSearchParams): FrameDevice | undefined {
  const device = params.get(FRAME_PARAM);
  return DEVICES.find((entry) => entry === device);
}

/** Touch answers for the pointer and hover queries. */
function emulateTouch(): void {
  const matchMedia = window.matchMedia.bind(window);
  window.matchMedia = (query: string) => {
    if (TOUCH_QUERY.test(query)) return fixedQueryList(query, true);
    if (MOUSE_QUERY.test(query)) return fixedQueryList(query, false);
    return matchMedia(query);
  };
  refreshTouchDevice();
}

/** The device, scheme and history of a studio device frame; nothing elsewhere. */
export function applyStudioFrameEnvironment(): void {
  if (window.parent === window) return;
  const params = new URLSearchParams(location.search);
  const device = frameDevice(params);
  if (!device) return;
  keepOutOfHistory();
  const scheme = params.get(FRAME_SCHEME_PARAM);
  if (scheme === 'light' || scheme === 'dark') applyScheme(scheme);
  if (device !== 'desktop') emulateTouch();
}

export type FrameOptions = {
  /** Light or dark whatever the page shows; absent: the page's mode. */
  scheme?: FrameScheme;
  /** The studio draft (default) or the kit as saved. */
  kit?: FrameKit;
};

/**
 * The app's own address with a device frame's parameters and hash route.
 * The page's state and one-shot parameters stay out (`url-state/params.ts`):
 * the frame shares the page's storage, and a kept `?demo-locale` or
 * `?demo-reset` would act on it again.
 */
export function frameAddress(
  device: FrameDevice,
  path: string,
  options: FrameOptions = {}
): string {
  const url = stripUrlState(new URL(location.href));
  url.hash = '';
  url.searchParams.set(FRAME_PARAM, device);
  url.searchParams.set(FRAME_KIT_PARAM, options.kit ?? 'draft');
  if (options.scheme) url.searchParams.set(FRAME_SCHEME_PARAM, options.scheme);
  else url.searchParams.delete(FRAME_SCHEME_PARAM);
  if (path === '/onboarding')
    url.searchParams.set('demo-frame-onboarding', '1');
  else url.searchParams.delete('demo-frame-onboarding');
  return `${url.href}#${path}`;
}
