/**
 * The agent's hands: real DOM events, dispatched the way a browser sends
 * them for a mouse, a finger and a keyboard, so the app's own handlers run.
 * Text goes in through the browser's own editing (`insertText`), which fires
 * trusted `beforeinput`/`input` events that inputs and Lexical editors
 * handle exactly as typing.
 */

export type Point = { x: number; y: number };

export type PointerKind = 'mouse' | 'touch';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]',
  '[contenteditable="true"]',
  '[contenteditable=""]',
].join(', ');

const MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta'] as const;

type Modifier = (typeof MODIFIERS)[number];

function mouseInit(point: Point, buttons: number): MouseEventInit {
  return {
    bubbles: true,
    cancelable: true,
    composed: true,
    view: window,
    clientX: point.x,
    clientY: point.y,
    screenX: point.x,
    screenY: point.y,
    button: 0,
    buttons,
  };
}

function pointerInit(
  point: Point,
  buttons: number,
  kind: PointerKind
): PointerEventInit {
  return {
    ...mouseInit(point, buttons),
    pointerId: 1,
    pointerType: kind,
    isPrimary: true,
    pressure: buttons ? 0.5 : 0,
    width: kind === 'touch' ? 24 : 1,
    height: kind === 'touch' ? 24 : 1,
  };
}

/** The element and its ancestors, innermost first. */
function chain(element: Element | null): Element[] {
  const elements: Element[] = [];
  for (let current = element; current; current = current.parentElement) {
    elements.push(current);
  }
  return elements;
}

let hovered: Element | null = null;

/**
 * Moves the pointer onto `target`: leave events for what it was over, enter
 * events for what it is over now, then a move. Tooltips and hover states
 * follow, as with a real mouse.
 */
export function hover(target: Element, point: Point): void {
  const previous = hovered?.isConnected ? hovered : null;
  if (previous === target) {
    target.dispatchEvent(
      new PointerEvent('pointermove', pointerInit(point, 0, 'mouse'))
    );
    target.dispatchEvent(new MouseEvent('mousemove', mouseInit(point, 0)));
    return;
  }

  const entering = chain(target);
  const leaving = chain(previous);
  const pointer = pointerInit(point, 0, 'mouse');
  const mouse = mouseInit(point, 0);

  if (previous) {
    previous.dispatchEvent(
      new PointerEvent('pointerout', { ...pointer, relatedTarget: target })
    );
    previous.dispatchEvent(
      new MouseEvent('mouseout', { ...mouse, relatedTarget: target })
    );
    for (const element of leaving.filter(
      (entry) => !entering.includes(entry)
    )) {
      element.dispatchEvent(
        new PointerEvent('pointerleave', { ...pointer, bubbles: false })
      );
      element.dispatchEvent(
        new MouseEvent('mouseleave', { ...mouse, bubbles: false })
      );
    }
  }

  target.dispatchEvent(
    new PointerEvent('pointerover', { ...pointer, relatedTarget: previous })
  );
  target.dispatchEvent(
    new MouseEvent('mouseover', { ...mouse, relatedTarget: previous })
  );
  // Enter events go from the outermost newly entered element inwards.
  const entered = entering
    .filter((entry) => !leaving.includes(entry))
    .reverse();
  for (const element of entered) {
    element.dispatchEvent(
      new PointerEvent('pointerenter', { ...pointer, bubbles: false })
    );
    element.dispatchEvent(
      new MouseEvent('mouseenter', { ...mouse, bubbles: false })
    );
  }
  target.dispatchEvent(new PointerEvent('pointermove', pointer));
  target.dispatchEvent(new MouseEvent('mousemove', mouse));
  hovered = target;
}

/** Forgets the hover, with leave events, when the cursor goes away. */
export function unhover(): void {
  const previous = hovered?.isConnected ? hovered : null;
  hovered = null;
  if (!previous) return;

  const rect = previous.getBoundingClientRect();
  const point = { x: rect.left, y: rect.top };
  previous.dispatchEvent(
    new PointerEvent('pointerout', pointerInit(point, 0, 'mouse'))
  );
  previous.dispatchEvent(new MouseEvent('mouseout', mouseInit(point, 0)));
  for (const element of chain(previous)) {
    element.dispatchEvent(
      new PointerEvent('pointerleave', {
        ...pointerInit(point, 0, 'mouse'),
        bubbles: false,
      })
    );
    element.dispatchEvent(
      new MouseEvent('mouseleave', { ...mouseInit(point, 0), bubbles: false })
    );
  }
}

/** What a press on `target` focuses, as the browser would choose it. */
function focusTarget(target: Element): HTMLElement | undefined {
  const focusable = target.closest(FOCUSABLE);
  return focusable instanceof HTMLElement ? focusable : undefined;
}

/**
 * The first half of a click: the pointer goes down and focus moves. Returns
 * the second half, to call after the press has been held for a moment.
 */
export function pressPointer(
  target: Element,
  point: Point,
  kind: PointerKind
): () => void {
  const down = pointerInit(point, 1, kind);
  const pointerAllowed = target.dispatchEvent(
    new PointerEvent('pointerdown', down)
  );
  const mouseAllowed = target.dispatchEvent(
    new MouseEvent('mousedown', { ...mouseInit(point, 1), detail: 1 })
  );

  // A handler that cancels the press keeps focus where it is (menu rows that
  // must not take focus from their search field).
  if (pointerAllowed && mouseAllowed) {
    const focusable = focusTarget(target);
    if (focusable) focusable.focus({ preventScroll: true });
    else if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  return () => {
    // The press may have replaced what is under the pointer (a menu closing).
    const under = document.elementFromPoint(point.x, point.y);
    const release = target.isConnected ? target : (under ?? document.body);
    release.dispatchEvent(
      new PointerEvent('pointerup', pointerInit(point, 0, kind))
    );
    release.dispatchEvent(
      new MouseEvent('mouseup', { ...mouseInit(point, 0), detail: 1 })
    );

    // A click needs press and release on the same element.
    if (release !== target) return;
    target.dispatchEvent(
      new PointerEvent('click', { ...pointerInit(point, 0, kind), detail: 1 })
    );
  };
}

function isTextField(
  element: Element | null
): element is HTMLInputElement | HTMLTextAreaElement {
  return (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement
  );
}

function editable(element: Element | null): element is HTMLElement {
  return (
    isTextField(element) ||
    (element instanceof HTMLElement && element.isContentEditable)
  );
}

function keyInit(
  key: string,
  modifiers: readonly Modifier[]
): KeyboardEventInit {
  return {
    key,
    code: key.length === 1 ? `Key${key.toUpperCase()}` : key,
    bubbles: true,
    cancelable: true,
    composed: true,
    view: window,
    shiftKey: modifiers.includes('Shift'),
    ctrlKey: modifiers.includes('Control'),
    altKey: modifiers.includes('Alt'),
    metaKey: modifiers.includes('Meta'),
  };
}

/** Sets a field's value the way typing does, for browsers without `insertText`. */
function appendToField(
  field: HTMLInputElement | HTMLTextAreaElement,
  text: string
): void {
  const prototype =
    field instanceof HTMLInputElement
      ? HTMLInputElement.prototype
      : HTMLTextAreaElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
  setter?.call(field, field.value + text);
  field.dispatchEvent(
    new InputEvent('input', {
      bubbles: true,
      data: text,
      inputType: 'insertText',
    })
  );
}

/** Pastes into an editor that did not take `insertText` (Lexical reads the data). */
function pasteInto(element: HTMLElement, text: string): void {
  const data = new DataTransfer();
  data.setData('text/plain', text);
  element.dispatchEvent(
    new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
      clipboardData: data,
    })
  );
}

/**
 * Puts the caret at the end of the focused editor when it has none, and says
 * whether it did. An editor whose content the app has just reset (a cleared
 * draft) keeps the focus but drops its selection, and typing goes nowhere
 * until a caret is back; a visitor would click into the field.
 */
export function restoreCaretInFocused(): boolean {
  const target = document.activeElement;
  if (!editable(target) || isTextField(target)) return false;
  const selection = window.getSelection();
  if (!selection) return false;
  if (selection.rangeCount > 0 && target.contains(selection.anchorNode)) {
    return false;
  }
  selection.selectAllChildren(target);
  selection.collapseToEnd();
  return true;
}

/** Types one character into the focused field; false when nothing is editable. */
export function typeCharacter(character: string): boolean {
  const target = document.activeElement;
  if (!editable(target)) return false;

  target.dispatchEvent(new KeyboardEvent('keydown', keyInit(character, [])));
  // The browser's own editing: trusted beforeinput and input events.
  const inserted = document.execCommand('insertText', false, character);
  if (!inserted) {
    if (isTextField(target)) appendToField(target, character);
    else pasteInto(target, character);
  }
  target.dispatchEvent(new KeyboardEvent('keyup', keyInit(character, [])));
  return true;
}

/**
 * Takes back the character before the caret, as Backspace does; false when
 * nothing is editable. A Lexical editor deletes on the key itself, a field
 * through the browser's own editing.
 */
export function deleteBackward(): boolean {
  const target = document.activeElement;
  if (!editable(target)) return false;

  const editor = lexicalEditor(target);
  const allowed = (editor ?? target).dispatchEvent(
    new KeyboardEvent('keydown', keyInit('Backspace', []))
  );
  if (!editor && allowed) {
    const deleted = document.execCommand('delete');
    if (!deleted && isTextField(target)) dropLastCharacter(target);
  }
  (editor ?? target).dispatchEvent(
    new KeyboardEvent('keyup', keyInit('Backspace', []))
  );
  return true;
}

/**
 * Takes back the character before the caret through the browser's own
 * editing (a trusted `beforeinput` "deleteContentBackward"), for an editor
 * that did not act on the Backspace key (a touch layout's editor reads the
 * input event, not the key). False when nothing is editable.
 */
export function deleteBackwardByInput(): boolean {
  const target = document.activeElement;
  if (!editable(target)) return false;
  const deleted = document.execCommand('delete');
  if (!deleted && isTextField(target)) dropLastCharacter(target);
  return true;
}

/** Removes a field's last character the way Backspace does, without `delete`. */
function dropLastCharacter(
  field: HTMLInputElement | HTMLTextAreaElement
): void {
  const prototype =
    field instanceof HTMLInputElement
      ? HTMLInputElement.prototype
      : HTMLTextAreaElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
  setter?.call(field, [...field.value].slice(0, -1).join(''));
  field.dispatchEvent(
    new InputEvent('input', {
      bubbles: true,
      inputType: 'deleteContentBackward',
    })
  );
}

/** What the focused field holds, or undefined when nothing is editable. */
export function focusedText(): string | undefined {
  const target = document.activeElement;
  if (isTextField(target)) return target.value;
  return editable(target) ? (target.textContent ?? '') : undefined;
}

/**
 * What the focused field is, as far as typing cares: its type and name, and
 * whether it searches, completes or picks while text goes in.
 */
export function focusedFieldTraits():
  | { type?: string; autocomplete?: string; name?: string; completes: boolean }
  | undefined {
  const target = document.activeElement;
  if (!editable(target)) return undefined;

  const read = (name: string) => target.getAttribute(name) ?? undefined;
  const completing = read('aria-autocomplete') ?? 'none';
  const completes =
    target.closest('[role="combobox"], [role="searchbox"], [cmdk-input]') !==
      null ||
    completing !== 'none' ||
    target.hasAttribute('aria-controls') ||
    target.hasAttribute('aria-activedescendant') ||
    target.hasAttribute('list');
  return {
    type: isTextField(target) ? target.type : undefined,
    autocomplete: read('autocomplete'),
    name: [read('name'), target.id, read('aria-label'), read('placeholder')]
      .filter(Boolean)
      .join(' '),
    completes,
  };
}

/**
 * The select-all shortcut of this platform. Lexical editors keep their own
 * selection and take the shortcut, not the browser's `selectAll` command.
 */
function selectAllModifiers(): readonly Modifier[] {
  return /Mac|iPod|iPhone|iPad/.test(navigator.platform)
    ? ['Meta']
    : ['Control'];
}

function lexicalEditor(element: Element | null): HTMLElement | undefined {
  const editor = element?.closest('[data-lexical-editor="true"]');
  return editor instanceof HTMLElement ? editor : undefined;
}

/** Selects everything in the focused field; the caller deletes after a tick. */
export function selectAllInFocused(): boolean {
  const target = document.activeElement;
  if (!editable(target)) return false;

  if (isTextField(target)) {
    target.select();
    return true;
  }
  const editor = lexicalEditor(target);
  if (editor) {
    editor.dispatchEvent(
      new KeyboardEvent('keydown', keyInit('a', selectAllModifiers()))
    );
    return true;
  }
  document.execCommand('selectAll');
  return true;
}

/** Whether the focused field holds any text. */
export function focusedHasText(): boolean {
  const target = document.activeElement;
  if (isTextField(target)) return target.value.length > 0;
  return editable(target) && (target.textContent ?? '').length > 0;
}

export function deleteSelection(): void {
  // A Lexical editor deletes its own selection on Backspace; the browser's
  // `delete` command would act on a selection the editor does not share.
  const editor = lexicalEditor(document.activeElement);
  if (editor) {
    editor.dispatchEvent(
      new KeyboardEvent('keydown', keyInit('Backspace', []))
    );
    editor.dispatchEvent(new KeyboardEvent('keyup', keyInit('Backspace', [])));
    return;
  }
  document.execCommand('delete');
}

/**
 * Presses a key (`Enter`, `Escape`, `Shift+Enter`) on `target`, or on what has
 * focus. When no handler takes it, Enter does what the browser would do: it
 * activates a button or link and submits a field's form.
 *
 * These events are not marked as the agent's own, so the app's hotkeys
 * ignore them (single-key shortcuts like `c` for New): scripts click
 * instead, and the keyboard chapter presses shortcuts with `keys/press.ts`.
 */
export function pressKey(combination: string, target?: Element): void {
  const parts = combination.split('+');
  const key = parts.pop() ?? '';
  const modifiers = MODIFIERS.filter((modifier) => parts.includes(modifier));

  const element = target ?? document.activeElement ?? document.body;
  const allowed = element.dispatchEvent(
    new KeyboardEvent('keydown', keyInit(key, modifiers))
  );

  if (allowed && key === 'Enter' && modifiers.length === 0) {
    if (
      element instanceof HTMLButtonElement ||
      element instanceof HTMLAnchorElement
    ) {
      element.click();
    } else if (element instanceof HTMLInputElement) {
      element.form?.requestSubmit();
    }
  }
  element.dispatchEvent(new KeyboardEvent('keyup', keyInit(key, modifiers)));
}
