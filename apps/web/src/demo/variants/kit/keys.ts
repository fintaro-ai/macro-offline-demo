/**
 * Key helpers every UI kit's page shares. Alt keys go by key position
 * (`event.code`), since Option+digit and Option+letter type other characters
 * on a Mac; while a text field or editor has focus they stay the field's
 * (Option+5…9 type `[ ] | { }` on a German Mac), the same rule the frame
 * bridge keeps (`typingTarget` in `frame-nav.tsx`).
 */
import { isEditableInput } from '@core/util/isEditableInput';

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
