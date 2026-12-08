/**
 * Kulisse's page keys, read by key position (`event.code`), since Option and
 * Alt change `event.key` on some keyboards. A field being typed in keeps its
 * keys (`typingIn`).
 *
 * - Alt+1…9: the dock's entries by number.
 * - Alt+` and Alt+Shift+`: the next and the previous window.
 * - Escape: back to the window that was on the stage before.
 * - Alt+→ and Alt+←: show the next waiting window beside the front, or
 *   separate the pair. Alt+M and Alt+W send the front window aside and close
 *   it; Alt+O and Alt+D are the overview and the free desktop (the stage off).
 *
 * The floating frame passes the same keys on (`VARIANT_KEY`), so they work
 * while Macro has the focus too.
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
