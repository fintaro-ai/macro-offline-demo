/**
 * Whether this browser asked for desktop tabs, the way the installed desktop
 * program shows Macro: a tab strip in the title area, one split layout per
 * tab (`components/app/tab-layout`). `?demo-desktop-tabs` turns the mode on,
 * `?demo-desktop-tabs=off` turns it off again; the choice is remembered in
 * localStorage, and the demo controls switch it too (`./state.ts`). The key
 * carries the demo's storage prefix, so starts and locale switches keep it
 * and a full reset (`?demo-reset`) brings the plain app back
 * (`../lifecycle.ts`). Works with the demo tools on or off.
 *
 * Import-free: the installer reads it at boot, before any app module.
 */

export const DESKTOP_TABS_PARAM = 'demo-desktop-tabs';
export const DESKTOP_TABS_STORAGE_KEY = 'macro-demo:desktop-tabs';

/**
 * What localStorage holds while the mode is on; off removes this key. The
 * app's own tab persistence (`macro:desktop:tabs:<user>`) is not ours to
 * touch: it stays until a demo start or reset clears the page's storage.
 */
const ON = '1';
const ON_WORDS = ['', 'on', '1', 'true', 'an', 'ein'];
const OFF_WORDS = ['off', '0', 'false', 'aus'];

/** What a link's value asks for; undefined for a value that means neither. */
export function desktopTabsRequest(
  value: string | null | undefined
): boolean | undefined {
  if (value === null || value === undefined) return undefined;
  const word = value.trim().toLowerCase();
  if (ON_WORDS.includes(word)) return true;
  if (OFF_WORDS.includes(word)) return false;
  return undefined;
}

/** The stored choice; off without storage. */
export function readDesktopTabsRequested(): boolean {
  try {
    return localStorage.getItem(DESKTOP_TABS_STORAGE_KEY) === ON;
  } catch {
    return false;
  }
}

/** Stores the choice; off removes its key and nothing else. */
export function writeDesktopTabsRequested(on: boolean): void {
  try {
    if (on) localStorage.setItem(DESKTOP_TABS_STORAGE_KEY, ON);
    else localStorage.removeItem(DESKTOP_TABS_STORAGE_KEY);
  } catch {
    // Without storage the mode lasts for this page only.
  }
}

/** What this page was loaded with; pinned at boot, so later switches wait for a reload. */
let booted: boolean | undefined;

/** The mode this page was loaded with: the link's choice, else the stored one. */
export function bootDesktopTabsRequested(): boolean {
  booted ??= readDesktopTabsRequested();
  return booted;
}

/**
 * Stores a link's choice, removes the parameter (so the demo controls can
 * switch the mode later without the address overriding them) and pins the
 * page's mode. Runs after the boot wipe, so a reset link can carry it. An
 * unknown value changes nothing.
 */
export function applyDesktopTabsBootParam(): void {
  const url = new URL(location.href);
  if (url.searchParams.has(DESKTOP_TABS_PARAM)) {
    const request = desktopTabsRequest(
      url.searchParams.get(DESKTOP_TABS_PARAM)
    );
    url.searchParams.delete(DESKTOP_TABS_PARAM);
    history.replaceState(history.state, '', url.href);
    // A page without storage keeps the link's choice for this load.
    if (request !== undefined) {
      writeDesktopTabsRequested(request);
      booted = request;
    }
  }
  bootDesktopTabsRequested();
}
