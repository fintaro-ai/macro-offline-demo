/**
 * Whether this page runs desktop tabs in a browser: the question app code
 * asks (`components/app/tab-layout/desktop-tabs-support.ts`, always behind
 * `DEMO_MODE`). The mode is decided once per page, from the link or the
 * stored choice at the page's first question, so switching it in the demo
 * controls takes effect with the reload they ask for (`./state.ts`), and a
 * frame or a touch device never gets it:
 *
 * - a device frame or a UI kit's live frame shows the app as the page around
 *   it decides, and a frame shares the page's storage;
 * - a touch device has no Cmd/Ctrl-click and no title area to put a strip in.
 */
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { DEMO_MODE } from '../mode';
import { bootDesktopTabsRequested } from './request';

let booted: boolean | undefined;

/** What this page was loaded with: the link's choice, else the stored one. */
export function demoDesktopTabsBooted(): boolean {
  booted ??= bootDesktopTabsRequested();
  return booted;
}

/** Whether the page is a top-level document (not a demo frame). */
function topLevel(): boolean {
  return window.parent === window;
}

/** Whether this page shows the tab strip and opens tabs. */
export function demoDesktopTabsActive(): boolean {
  if (!DEMO_MODE) return false;
  if (!topLevel() || isTouchDevice()) return false;
  return demoDesktopTabsBooted();
}
