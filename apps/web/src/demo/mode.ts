/**
 * True in demo builds (`VITE_DEMO_MODE=true`): every backend request is
 * answered inside the page by `src/demo`, and nothing leaves the browser.
 * The constant folds away in other builds, so guarded app patches cost nothing.
 */
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

/**
 * True in the GitHub Pages build (`VITE_DEMO_PAGES=true`, set by
 * `demo:pages:build`): the Demo button stays at the bottom right at rest
 * instead of only on hover, and the phone's More menu offers its Demo row
 * without `?demo-tools`. Other demo builds keep the hot corner.
 */
export const DEMO_PAGES =
  DEMO_MODE && import.meta.env.VITE_DEMO_PAGES === 'true';

/**
 * The origin every demo service resolves to. `.invalid` never resolves
 * (RFC 2606), so a request that escaped the in-page router could not reach
 * a real host either.
 */
export const DEMO_ORIGIN = 'https://demo.invalid';

/** The WebSocket form of `DEMO_ORIGIN`. */
export const DEMO_WS_ORIGIN = 'wss://demo.invalid';

/** The host part of `DEMO_ORIGIN`, which the network layer routes in-page. */
export const DEMO_HOST = 'demo.invalid';

/** The query parameter a device frame's app loads with. */
export const FRAME_PARAM = 'demo-frame';

/** The separately seeded signup simulation embedded in a studio device. */
export function isStudioOnboardingPreview(): boolean {
  if (typeof window === 'undefined' || window.parent === window) return false;
  const params = new URLSearchParams(window.location.search);
  const device = params.get(FRAME_PARAM);
  return (
    (device === 'desktop' || device === 'phone' || device === 'tablet') &&
    params.get('demo-frame-onboarding') === '1'
  );
}

/**
 * The query parameter a UI kit variant's live frame loads with; `none` asks
 * the app to leave its navigation chrome out (`demoFrameChromeless`).
 */
export const CHROME_PARAM = 'demo-chrome';

/**
 * Whether this document is a framed demo app asked to draw no navigation
 * chrome (`?demo-chrome=none`): no sidebar or rail, no phone dock. The page
 * around the frame draws the navigation instead (`variants/frame-nav.tsx`).
 * Never true at the top level, so the plain demo keeps Macro's chrome.
 */
export function demoFrameChromeless(): boolean {
  if (typeof window === 'undefined' || window.parent === window) return false;
  return (
    new URLSearchParams(window.location.search).get(CHROME_PARAM) === 'none'
  );
}

/**
 * The query parameter that picks a chromeless frame's layout; `float` lays
 * Macro's split panes out as floating windows (`demoFrameFloating`).
 */
export const LAYOUT_PARAM = 'demo-layout';

/**
 * Whether this document is a chromeless variant frame asked to lay its panes
 * out as floating windows (`?demo-chrome=none&demo-layout=float`): each split
 * pane becomes one window of the kit's desktop
 * (`variants/kit/float/floating-splits.tsx`). Never true at the top level.
 */
export function demoFrameFloating(): boolean {
  if (!demoFrameChromeless()) return false;
  return (
    new URLSearchParams(window.location.search).get(LAYOUT_PARAM) === 'float'
  );
}
