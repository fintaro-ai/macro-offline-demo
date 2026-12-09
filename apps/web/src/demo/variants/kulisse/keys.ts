/**
 * Kulisse's page keys, read by key position (`event.code`), since Option and
 * Alt change `event.key` on some keyboards. A field being typed in keeps its
 * keys (`typingIn`).
 *
 * - Alt+1…9: the dock's entries by number.
 * - Alt+` and Alt+Shift+`: the next and the previous window.
 * - Escape: back to the window that was on the stage before, only while
 *   focus is in the kit's own chrome (`inKitChrome`); Macro's own Escape
 *   (closing a menu or a dialog in the frame) never moves the stage.
 * - Alt+→ and Alt+←: show the next waiting window beside the front, or
 *   separate the pair. Alt+M and Alt+W send the front window aside and close
 *   it; Alt+O and Alt+D are the overview and the free desktop (the stage off).
 *
 * The floating frame passes the same keys on (`VARIANT_KEY`), so they work
 * while Macro has the focus too, except Escape (the shell drops it).
 */
import type { VariantWindowKey } from '../frame-messages';
import {
  altDigit,
  altPress,
  type KitKeyEvent,
  typingIn,
  windowKeyOf,
} from '../kit/keys';

export type KulisseKey =
  | { key: 'escape' }
  | { key: 'tab'; n: number }
  | VariantWindowKey;

/**
 * The key a page key press stands for, if any; the window keys only on a
 * window desktop (`windows`).
 */
export function kulisseKeyOf(
  event: KitKeyEvent,
  options: { windows: boolean }
): KulisseKey | undefined {
  if (event.key === 'Escape') {
    if (typingIn(event) || event.altKey) return undefined;
    return { key: 'escape' };
  }
  if (!altPress(event)) return undefined;
  if (options.windows) {
    const key = windowKeyOf(event);
    if (key) return key;
  }
  const n = altDigit(event);
  return n ? { key: 'tab', n } : undefined;
}

/** The kit's own chrome: the places Escape may take the stage back from. */
const CHROME = '.ku-strip, .ku-topline, .ku-launcher, .ku-drop';

/**
 * Whether the press comes from the kit's own chrome, or from nothing in
 * particular (the page body). A press inside Macro's content, or any other
 * element, is not the kit's to answer.
 */
export function inKitChrome(event: KitKeyEvent): boolean {
  const first = event.composedPath?.()[0];
  const target = first instanceof Element ? first : event.target;
  if (!(target instanceof Element)) return false;
  if (target === document.body || target === document.documentElement)
    return true;
  return target.closest(CHROME) !== null;
}
