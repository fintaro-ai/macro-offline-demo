/**
 * Werkbank's page keys, by key position (`event.code`): F3 shows every
 * window at once (the overview), Escape closes what is open, Alt+1…9 open
 * dock entries, and the window keys of a window desktop (Alt+` steps to the
 * next window, Alt+arrows snap, Alt+M minimizes, Alt+W closes, Alt+O is
 * the overview again, Alt+D shows the desktop). The frame passes the Alt
 * keys on from inside (`VARIANT_KEY`); F3 reaches the page only, since the
 * frame passes no function keys, so once focus is in a window Alt+O is the
 * overview key that works and the menus show it.
 */
import type { VariantWindowKey } from '../frame-messages';
import { altDigit, altPress, type KitKeyEvent, windowKeyOf } from '../kit/keys';

export type WerkbankKey =
  | { key: 'escape' }
  | { key: 'tab'; n: number }
  | VariantWindowKey;

/** The key that shows the overview, by key position. */
export const OVERVIEW_CODE = 'F3';

/**
 * The shell key a page key press stands for, if any; with `windows` (the
 * window desktop) the window keys and F3 too.
 */
export function werkbankKeyOf(
  event: KitKeyEvent & { code: string },
  options: { windows?: boolean } = {}
): WerkbankKey | undefined {
  if (event.key === 'Escape') return { key: 'escape' };
  const bare =
    !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
  if (options.windows && bare && event.code === OVERVIEW_CODE) {
    return { key: 'overview' };
  }
  if (!altPress(event)) return undefined;
  if (options.windows) {
    const key = windowKeyOf(event);
    if (key) return key;
  }
  const n = altDigit(event);
  return n ? { key: 'tab', n } : undefined;
}
