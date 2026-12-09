import { demoDesktopTabsActive } from '@app/demo/desktop-tabs/active';
import { DEMO_MODE } from '@app/demo/mode';
import { hasOverlayTitleBar, isPlatform } from '@core/util/platform';
import { type as osType } from '@tauri-apps/plugin-os';

/**
 * Whether this build can show desktop tabs; the flag still decides per user.
 * The macOS desktop app can. A demo build can also in a browser that asked for
 * them (`?demo-desktop-tabs`, `demo/desktop-tabs`): the only place the demo
 * stands in for the desktop app.
 */
export function desktopTabsSupported(): boolean {
  if (DEMO_MODE && demoDesktopTabsActive()) return true;

  return isPlatform('desktop') && osType() === 'macos';
}

/**
 * Whether the page has the desktop title bar (`DesktopTitleBar`): the macOS
 * app draws it over the page's top 40px, and a demo browser that asked for
 * desktop tabs draws it at the top for the tab strip to sit in.
 */
export function hasDesktopTitleBar(): boolean {
  if (DEMO_MODE && demoDesktopTabsActive()) return true;

  return hasOverlayTitleBar();
}

/**
 * Whether the title bar leaves room for the native window controls at its
 * left. A browser has none, so the demo's bar starts at the page's edge.
 */
export function titleBarHasWindowControls(): boolean {
  return hasOverlayTitleBar();
}
