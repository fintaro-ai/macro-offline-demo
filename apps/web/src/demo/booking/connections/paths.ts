/**
 * The simulated provider sign-in (`sign-in-view.tsx`): the demo's stand-in
 * for the Google and Microsoft consent pages. `POST /auth/link/gmail|outlook`
 * sends the app here; the page records the chosen account on the pending
 * link and returns to `/inbox-link-callback`.
 */
export const DEMO_SIGN_IN_PATH = '/demo-sign-in';
