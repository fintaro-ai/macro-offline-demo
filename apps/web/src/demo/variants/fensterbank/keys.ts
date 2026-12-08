/**
 * Fensterbank's page keys, by key position (`event.code`), since Option and
 * Alt change what `event.key` says on some keyboards. Alt+1…9 open entries,
 * Alt+` and Ctrl+Alt+Tab step through the window switcher, Alt+arrows snap
 * the window in front, Alt+M / W / O / D minimize, close, show all windows and
 * the desktop, Alt+S opens the start menu. A field being typed in keeps its
 * keys.
 */
import type { VariantSnapKey } from '../frame-messages';
import {
  altDigit,
  altPress,
  type KitKeyEvent,
  typingIn,
  windowKeyOf,
} from '../kit/keys';

export type FensterbankKey =
  | { key: 'entry'; n: number }
  | { key: 'switch'; back: boolean }
  | { key: 'snap'; dir: VariantSnapKey }
  | { key: 'minimize' }
  | { key: 'close' }
  | { key: 'overview' }
  | { key: 'desktop' }
  | { key: 'start' };

/** Whether the press is Ctrl+Alt+Tab (Shift: backwards), outside fields. */
export function ctrlAltTab(event: KitKeyEvent): { back: boolean } | undefined {
  if (event.code !== 'Tab') return undefined;
  if (!event.ctrlKey || !event.altKey || event.metaKey) return undefined;
  if (typingIn(event)) return undefined;
  return { back: event.shiftKey };
}

/**
 * The key a press stands for. Window keys count only on a desk (`desk`);
 * Alt+number and Alt+S work on a phone too.
 */
export function shellKeyOf(
  event: KitKeyEvent,
  options: { desk: boolean }
): FensterbankKey | undefined {
  const number = altDigit(event);
  if (number !== undefined) return { key: 'entry', n: number };
  if (altPress(event) && !event.shiftKey && event.code === 'KeyS')
    return { key: 'start' };
  if (!options.desk) return undefined;
  const switcher = ctrlAltTab(event);
  if (switcher) return { key: 'switch', back: switcher.back };
  if (!altPress(event)) return undefined;
  const window = windowKeyOf(event);
  if (!window) return undefined;
  if (window.key === 'cycle') return { key: 'switch', back: window.back };
  return window;
}

/**
 * What an Alt+arrow does to the window in front, by its state: ← and →
 * snap it to a half, ↑ maximizes it (restores a maximized one), ↓ restores a
 * maximized or snapped one and minimizes a free one.
 */
export function snapKeyAction(
  dir: VariantSnapKey,
  win: { state: 'normal' | 'min' | 'max'; snap: string }
): 'left' | 'right' | 'maximize' | 'restore' | 'minimize' {
  if (dir === 'left' || dir === 'right') return dir;
  const placed = win.state === 'max' || win.snap !== 'none';
  if (dir === 'up') return win.state === 'max' ? 'restore' : 'maximize';
  return placed ? 'restore' : 'minimize';
}
