/**
 * Key helpers every UI kit's page shares. Alt keys go by key position
 * (`event.code`), since Option+digit and Option+letter type other characters
 * on a Mac; while a text field or editor has focus they stay the field's
 * (Option+5…9 type `[ ] | { }` on a German Mac), the same rule the frame
 * bridge keeps (`typingTarget` in `frame-nav.tsx`).
 */
import { isEditableInput } from '@core/util/isEditableInput';
import type { VariantSnapKey, VariantWindowKey } from '../frame-messages';

export type KitKeyEvent = Pick<
  KeyboardEvent,
  'key' | 'code' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'target'
> & { composedPath?: () => EventTarget[] };

/**
 * Whether the press goes to a text field or editor. Read from the composed
 * path, so a field in a shadow root counts, and from `isContentEditable`,
 * so a node inside an editor counts too.
 */
export function typingIn(event: KitKeyEvent): boolean {
  const first = event.composedPath?.()[0];
  const target = first instanceof Element ? first : event.target;
  if (!(target instanceof Element)) return false;
  if (isEditableInput(target) === true) return true;
  if (target instanceof HTMLSelectElement) return true;
  return target instanceof HTMLElement && target.isContentEditable;
}

/** Whether the press is Alt (Option) alone with a key, outside fields. */
export function altPress(event: KitKeyEvent): boolean {
  return event.altKey && !event.metaKey && !event.ctrlKey && !typingIn(event);
}

/** The digit 1…9 of an Alt+digit press, by key position; else undefined. */
export function altDigit(event: KitKeyEvent): number | undefined {
  if (!altPress(event) || event.shiftKey) return undefined;
  const digit = /^Digit([1-9])$/.exec(event.code)?.[1];
  return digit ? Number(digit) : undefined;
}

/**
 * The lower-case letter of a ⌘/Ctrl+letter press (`k`, `z`), or undefined.
 * Read from `key`, since the shortcut follows the keyboard layout.
 */
export function modLetter(event: KitKeyEvent): string | undefined {
  if (!(event.metaKey || event.ctrlKey) || event.altKey) return undefined;
  const letter = event.key.toLowerCase();
  return /^[a-z]$/.test(letter) ? letter : undefined;
}

/** The Alt+arrow snap keys of a window desktop, by key position. */
export const SNAP_CODES: Readonly<Record<string, VariantSnapKey>> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

/** The Alt+letter window keys of a window desktop, by key position. */
export const WINDOW_CODES: Readonly<Record<string, VariantWindowKey>> = {
  KeyM: { key: 'minimize' },
  KeyW: { key: 'close' },
  KeyO: { key: 'overview' },
  KeyD: { key: 'desktop' },
};

/**
 * The window key an Alt press stands for, if any: Alt+` and Alt+Shift+`
 * (next and previous window), Alt+arrows (snap) and the Alt+letters above.
 * One table for the page (`warmthunder/keys.ts`) and for the floating frame
 * that passes the same keys on (`frame-nav.tsx`), so the two never drift.
 */
export function windowKeyOf(
  event: Pick<KeyboardEvent, 'code' | 'shiftKey'>
): VariantWindowKey | undefined {
  if (event.code === 'Backquote') return { key: 'cycle', back: event.shiftKey };
  if (event.shiftKey) return undefined;
  const dir = SNAP_CODES[event.code];
  if (dir) return { key: 'snap', dir };
  return WINDOW_CODES[event.code];
}

/** Whether a key-up lets go of Alt (Option), which ends a window cycle. */
export function altReleased(event: Pick<KeyboardEvent, 'code'>): boolean {
  return event.code === 'AltLeft' || event.code === 'AltRight';
}
