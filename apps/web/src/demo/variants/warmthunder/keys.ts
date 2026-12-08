/**
 * The shell's own keys on the page: Escape, ⌘K (palette), ⌘Z / ⇧⌘Z (undo,
 * redo), Alt+1…9 (the launcher's entries) and Alt+F (Focus). On the window
 * desktop (`windows`) also the window keys: Alt+` / Alt+Shift+` (next and
 * previous window, most recently used first), Alt+arrows (snap), Alt+M
 * (minimize), Alt+W (close), Alt+O (overview) and Alt+D (show desktop).
 *
 * Alt keys go by key position (`../kit/keys.ts`), since Option+digit types
 * other characters on a Mac. While a text field or editor has focus, undo
 * and the Alt keys stay the field's, the same rule the frame bridge keeps
 * (`typingTarget` in `frame-nav.tsx`), which passes the same keys on from
 * inside a floating frame (`VARIANT_KEY`).
 */
import type { VariantKey, VariantSnapKey } from '../frame-messages';
import {
  altDigit,
  altPress,
  type KitKeyEvent,
  modLetter,
  typingIn,
} from '../kit/keys';

export { typingIn };

export type WtKey =
  | { key: 'escape' }
  | { key: 'palette' }
  | { key: 'undo' }
  | { key: 'redo' }
  | { key: 'focus' }
  | { key: 'tab'; n: number }
  | Extract<
      VariantKey,
      { key: 'cycle' | 'snap' | 'minimize' | 'close' | 'overview' | 'desktop' }
    >;

/** The Alt+arrow snap keys, by key position. */
const SNAP_CODES: Readonly<Record<string, VariantSnapKey>> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

/** The Alt+letter window keys, by key position. */
const WINDOW_CODES: Readonly<Record<string, WtKey>> = {
  KeyM: { key: 'minimize' },
  KeyW: { key: 'close' },
  KeyO: { key: 'overview' },
  KeyD: { key: 'desktop' },
};

/** A window key, if the Alt press is one (window desktop only). */
function windowKeyOf(event: KitKeyEvent): WtKey | undefined {
  if (event.code === 'Backquote') return { key: 'cycle', back: event.shiftKey };
  if (event.shiftKey) return undefined;
  const dir = SNAP_CODES[event.code];
  if (dir) return { key: 'snap', dir };
  return WINDOW_CODES[event.code];
}

/**
 * The shell key a page key press stands for, if any; with `windows` (the
 * window desktop) the window keys too.
 */
export function shellKeyOf(
  event: KitKeyEvent,
  options: { windows?: boolean } = {}
): WtKey | undefined {
  if (event.key === 'Escape') return { key: 'escape' };
  const letter = modLetter(event);
  if (letter === 'k') return { key: 'palette' };
  if (letter === 'z') {
    if (typingIn(event)) return undefined;
    return event.shiftKey ? { key: 'redo' } : { key: 'undo' };
  }
  if (!altPress(event)) return undefined;
  if (options.windows) {
    const key = windowKeyOf(event);
    if (key) return key;
  }
  if (event.code === 'KeyF' && !event.shiftKey) return { key: 'focus' };
  const n = altDigit(event);
  return n ? { key: 'tab', n } : undefined;
}

/**
 * What a snap key does to the window in front, by its state: ← and → snap
 * it to a half, ↑ maximizes it (restores a maximized one), ↓ restores a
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
