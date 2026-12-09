/**
 * Notices when the visitor edits the file an agent is writing into: a real
 * key pressed in an editable place, or a click that puts the caret into one.
 * The agent then pauses until the visitor resumes (the tour does the same
 * with any real input, `../agent/runtime/takeover.ts`). Scrolling, hovering
 * and clicks on buttons do not count: watching is what the visitor came for.
 */

/** The attribute that marks this feature's own controls, which never count as the visitor's edit. */
export const LIVE_EDIT_UI_ATTRIBUTE = 'data-demo-live-edit-ui';

/** Keys that are held with others and say nothing by themselves. */
const MODIFIER_KEYS = [
  'Shift',
  'Control',
  'Alt',
  'Meta',
  'CapsLock',
  'Tab',
  'Escape',
];

const EDITABLE =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]';

function targetElement(event: Event): Element | undefined {
  const [first] = event.composedPath();
  if (first instanceof Element) return first;
  return event.target instanceof Element ? event.target : undefined;
}

/** Whether the browser itself fired the event; a script's `dispatchEvent` is not. Tests pass their own, since a DOM implementation may not let an event be made trusted. */
export type EventTrust = (event: Event) => boolean;

const browserTrust: EventTrust = (event) => event.isTrusted;

/**
 * Whether the event is the visitor's own (trusted) edit of something
 * editable, outside this feature's controls.
 */
export function isVisitorEdit(
  event: Event,
  trust: EventTrust = browserTrust
): boolean {
  if (!trust(event)) return false;
  const element = targetElement(event);
  if (!element) return false;
  if (element.closest(`[${LIVE_EDIT_UI_ATTRIBUTE}]`)) return false;
  if (!element.closest(EDITABLE)) return false;
  if (event instanceof KeyboardEvent) {
    if (MODIFIER_KEYS.includes(event.key)) return false;
    // A shortcut (copy, select all) edits nothing yet.
    if ((event.ctrlKey || event.metaKey) && event.key.length === 1) {
      return ['v', 'x', 'z', 'y'].includes(event.key.toLowerCase());
    }
  }
  return true;
}

/** Calls `onInput` for each edit of the visitor's; returns the unsubscribe. */
export function watchVisitorEdits(
  onInput: () => void,
  trust: EventTrust = browserTrust
): () => void {
  const listening = new AbortController();
  const handle = (event: Event) => {
    if (isVisitorEdit(event, trust)) onInput();
  };
  for (const type of ['keydown', 'pointerdown']) {
    window.addEventListener(type, handle, {
      capture: true,
      passive: true,
      signal: listening.signal,
    });
  }
  return () => listening.abort();
}
