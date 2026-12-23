/**
 * Beside a tutorial's task the page answers a hand that misses by a little:
 * a press anywhere on a composer goes to its text, and a letter typed beside
 * any field runs no shortcut, which would open something else over the task.
 */
import { isEditableInput } from '@core/util/isEditableInput';
import { isAgentKey } from '../../../agent-keys';

/** The composers of a conversation, with everything on them. */
const COMPOSER = '[data-agent-composer], [data-input]';
const EDITOR = '[contenteditable="true"]';
/** What a press or a letter on a composer or a menu is meant for itself. */
const CONTROL =
  'button, a, input, select, textarea, [contenteditable], [role="button"], [role="menuitem"], [role="option"]';
/** Goes to the entry that begins with the letter. */
const TYPES_AHEAD = '[role="menu"], [role="listbox"], [role="tree"]';

function toTheText(event: MouseEvent): void {
  const { target } = event;
  if (event.button !== 0 || !(target instanceof Element)) return;
  if (target.closest(CONTROL)) return;
  const editor = target.closest(COMPOSER)?.querySelector<HTMLElement>(EDITOR);
  if (!editor) return;
  // The press itself would give the focus to the pane behind.
  event.preventDefault();
  editor.focus();
  const selection = getSelection();
  selection?.selectAllChildren(editor);
  selection?.collapseToEnd();
}

function isLetter({ key, ctrlKey, metaKey, altKey }: KeyboardEvent): boolean {
  // The space bar presses the button in focus.
  return key.length === 1 && key !== ' ' && !ctrlKey && !metaKey && !altKey;
}

function keepLetter(event: KeyboardEvent): void {
  const { target } = event;
  // A shortcut that the figure presses is there to be shown.
  if (isAgentKey(event) || !isLetter(event)) return;
  if (!(target instanceof Element)) return;
  if (isEditableInput(target) || target.closest(TYPES_AHEAD)) return;
  event.stopPropagation();
}

/** From now until the returned function is called. */
export function easeTheirPage(): () => void {
  const listening = new AbortController();
  // On the window, before the app's own shortcuts on the document.
  const options = { capture: true, signal: listening.signal };
  window.addEventListener('mousedown', toTheText, options);
  window.addEventListener('keydown', keepLetter, options);
  return () => listening.abort();
}
