/**
 * True in demo builds (`VITE_DEMO_MODE=true`): every backend request is
 * answered inside the page by `src/demo`, and nothing leaves the browser.
 * The constant folds away in other builds, so guarded app patches cost nothing.
 */
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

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
