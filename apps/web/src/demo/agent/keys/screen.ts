/**
 * The page between two shortcuts, for the show and for the practice: open
 * layers closed the way a person closes them (Escape), no field with focus,
 * the navigation shown, the home view. A shortcut's result (the command bar,
 * the search, a hidden navigation) never carries into the next one.
 */
import { globalSplitManager } from '@app/signal/splitLayout';
import { openLayer } from '../runtime/driver';
import { pressKey } from '../runtime/events';
import { AGENT_UI_ATTRIBUTE } from '../runtime/targets';

/** The marker of the practice bar, whose own keys (Tab, Enter) keep working. */
export const PRACTICE_UI_ATTRIBUTE = 'data-demo-keyboard-practice';

const SETTLE_ATTEMPTS = 4;
const SETTLE_WAIT_MS = 260;

/** A real wait, also under `?demo-fast`: the page needs the time to catch up. */
export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Whether an element belongs to the agent's or the practice's own UI. */
export function isOwnUi(element: Element | null | undefined): boolean {
  return Boolean(
    element?.closest(`[${PRACTICE_UI_ATTRIBUTE}], [${AGENT_UI_ATTRIBUTE}]`)
  );
}

/** Escape, one layer at a time, until nothing is open above the page. */
export async function closeLayers(): Promise<void> {
  for (let attempt = 0; attempt < SETTLE_ATTEMPTS; attempt++) {
    if (!openLayer()) return;
    pressKey('Escape');
    await wait(SETTLE_WAIT_MS);
  }
}

/**
 * Takes focus off a field of the app, so single-key shortcuts reach the app,
 * and gives it back to the active pane: the shortcuts of a view (`cmd+.`)
 * only run while the pane's hotkey scope is the active one.
 */
export function clearFocus(): void {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && !isOwnUi(focused)) focused.blur();
  globalSplitManager()?.returnFocus();
}

/** Brings the navigation back after `cmd+.` hid it, with its own button. */
export function showNavigation(): void {
  document
    .querySelector<HTMLElement>('[data-view-sidebar-toggle="expand"]')
    ?.click();
}

/** A second pane shows in the route as `/home/~/home`. */
export const SPLIT_MARK = '/~/';

/** Closes a second pane the show opened with its shortcut, keeping the first. */
export function closeSecondPane(): void {
  if (!location.hash.includes(SPLIT_MARK)) return;
  const manager = globalSplitManager();
  const splits = manager?.splits() ?? [];
  const last = splits.at(-1);
  if (manager && last && splits.length > 1) manager.removeSplit(last.id);
}

/** The hash route on screen without its query, `/home`. */
export function currentRoute(): string {
  return location.hash.replace(/^#/, '').split('?')[0] || '/';
}

/**
 * The screen every shortcut starts from: the home view, or `route` for a
 * shortcut whose result would not show from there ("go home").
 */
export async function tidyScreen(route = '/home'): Promise<void> {
  clearFocus();
  await closeLayers();
  showNavigation();
  if (currentRoute() !== route) location.hash = `#${route}`;
  await wait(SETTLE_WAIT_MS);
  clearFocus();
}
