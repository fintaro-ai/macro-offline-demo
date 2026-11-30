import { refreshTouchDevice } from '@core/mobile/isTouchDevice';

// The Branding Studio's device frames (Devices section) load the app with
// `?demo-frame=phone|tablet`. Inside such a frame the app should take the
// layout a real phone or tablet gets, so this answers the pointer and hover
// media queries the way a touch screen does. `install.ts` calls it before any
// app module reads them; a page that is not framed is never changed.

/** The query parameter a device frame's app loads with. */
export const FRAME_PARAM = 'demo-frame';

export type FrameDevice = 'phone' | 'tablet';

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

/** Touch answers for the pointer and hover queries inside a device frame. */
export function emulateFrameDevice(): void {
  if (window.parent === window) return;
  const device = new URLSearchParams(location.search).get(FRAME_PARAM);
  if (device !== 'phone' && device !== 'tablet') return;
  const matchMedia = window.matchMedia.bind(window);
  window.matchMedia = (query: string) => {
    if (TOUCH_QUERY.test(query)) return fixedQueryList(query, true);
    if (MOUSE_QUERY.test(query)) return fixedQueryList(query, false);
    return matchMedia(query);
  };
  refreshTouchDevice();
}

/** The app's own address with a device frame's parameter and hash route. */
export function frameAddress(device: FrameDevice, path: string): string {
  const url = new URL(location.href);
  url.hash = '';
  url.searchParams.set(FRAME_PARAM, device);
  if (path === '/onboarding')
    url.searchParams.set('demo-frame-onboarding', '1');
  else url.searchParams.delete('demo-frame-onboarding');
  return `${url.href}#${path}`;
}

export function isStudioOnboardingPreview(): boolean {
  const params = new URLSearchParams(location.search);
  const device = params.get(FRAME_PARAM);
  return (
    window.parent !== window &&
    (device === 'phone' || device === 'tablet') &&
    params.get('demo-frame-onboarding') === '1'
  );
}
