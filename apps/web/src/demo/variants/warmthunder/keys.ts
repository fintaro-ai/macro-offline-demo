/**
 * The shell's own keys on the page: Escape, ⌘K (palette), ⌘Z / ⇧⌘Z (undo,
 * redo), Alt+1…9 (the rail's tabs) and Alt+F (Focus). Alt keys go by key
 * position, since Option+digit types other characters on a Mac. While a
 * text field or editor has focus, undo and the Alt keys stay the field's:
 * Option+5…9 type `[ ] | { }` on a German Mac and Option+F types `ƒ`, the
 * same rule the frame bridge keeps (`typingTarget` in `frame-nav.tsx`).
 */
import { isEditableInput } from '@core/util/isEditableInput';

export type WtKey =
  | { key: 'escape' }
  | { key: 'palette' }
  | { key: 'undo' }
  | { key: 'redo' }
  | { key: 'focus' }
  | { key: 'tab'; n: number };

type KeyEvent = Pick<
  KeyboardEvent,
  'key' | 'code' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'target'
> & { composedPath?: () => EventTarget[] };

/**
 * Whether the press goes to a text field or editor. Read from the composed
 * path, so a field in a shadow root counts, and from `isContentEditable`,
 * so a node inside an editor counts too.
 */
export function typingIn(event: KeyEvent): boolean {
  const first = event.composedPath?.()[0];
  const target = first instanceof Element ? first : event.target;
  if (!(target instanceof Element)) return false;
  if (isEditableInput(target) === true) return true;
  if (target instanceof HTMLSelectElement) return true;
  return target instanceof HTMLElement && target.isContentEditable;
}

/** The shell key a page key press stands for, if any. */
export function shellKeyOf(event: KeyEvent): WtKey | undefined {
  if (event.key === 'Escape') return { key: 'escape' };
  const mod = event.metaKey || event.ctrlKey;
  const letter = event.key.toLowerCase();
  if (mod && letter === 'k') return { key: 'palette' };
  if (mod && letter === 'z') {
    if (typingIn(event)) return undefined;
    return event.shiftKey ? { key: 'redo' } : { key: 'undo' };
  }
  if (!event.altKey || mod || typingIn(event)) return undefined;
  if (event.code === 'KeyF') return { key: 'focus' };
  const digit = /^Digit([1-9])$/.exec(event.code)?.[1];
  return digit ? { key: 'tab', n: Number(digit) } : undefined;
}
