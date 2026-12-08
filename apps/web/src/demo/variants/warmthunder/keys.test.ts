/** The shell's page keys, and the keys it leaves to a field being typed in. */
import { afterEach, describe, expect, it } from 'vitest';
import { shellKeyOf, snapKeyAction } from './keys';

afterEach(() => {
  document.body.innerHTML = '';
});

/** Dispatches a keydown on `target` and returns the event and its key. */
function press(
  target: EventTarget,
  init: KeyboardEventInit,
  options: { windows?: boolean } = {}
) {
  let seen: ReturnType<typeof shellKeyOf>;
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  });
  const listen = (e: Event) => {
    seen = shellKeyOf(e as KeyboardEvent, options);
  };
  window.addEventListener('keydown', listen);
  target.dispatchEvent(event);
  window.removeEventListener('keydown', listen);
  return { event, key: seen };
}

function add<K extends keyof HTMLElementTagNameMap>(tag: K) {
  const element = document.createElement(tag);
  document.body.append(element);
  return element;
}

describe('shellKeyOf', () => {
  it('takes Alt+digit and Alt+F by key position outside fields', () => {
    const button = add('button');
    expect(
      press(button, { key: '[', code: 'Digit5', altKey: true }).key
    ).toEqual({
      key: 'tab',
      n: 5,
    });
    expect(press(button, { key: 'ƒ', code: 'KeyF', altKey: true }).key).toEqual(
      {
        key: 'focus',
      }
    );
    expect(
      press(button, { key: 'z', metaKey: true, shiftKey: true }).key
    ).toEqual({
      key: 'redo',
    });
    expect(press(button, { key: 'k', ctrlKey: true }).key).toEqual({
      key: 'palette',
    });
  });

  it('leaves Alt keys and undo to a native view text field', () => {
    for (const field of [add('textarea'), add('input')]) {
      const typed = press(field, { key: '[', code: 'Digit5', altKey: true });
      expect(typed.key).toBeUndefined();
      expect(typed.event.defaultPrevented).toBe(false);
      expect(
        press(field, { key: 'ƒ', code: 'KeyF', altKey: true }).key
      ).toBeUndefined();
      expect(press(field, { key: 'z', metaKey: true }).key).toBeUndefined();
    }
  });

  it('leaves them to an editor', () => {
    const editor = add('div');
    editor.setAttribute('contenteditable', 'true');
    expect(
      press(editor, { key: '|', code: 'Digit7', altKey: true }).key
    ).toBeUndefined();
  });

  it('still takes Escape and the palette in a field', () => {
    const field = add('textarea');
    expect(press(field, { key: 'Escape' }).key).toEqual({ key: 'escape' });
    expect(press(field, { key: 'k', metaKey: true }).key).toEqual({
      key: 'palette',
    });
  });

  it('takes the window keys on the window desktop only', () => {
    const button = add('button');
    const desk = { windows: true };
    expect(
      press(button, { key: '`', code: 'Backquote', altKey: true }, desk).key
    ).toEqual({ key: 'cycle', back: false });
    expect(
      press(
        button,
        { key: '`', code: 'Backquote', altKey: true, shiftKey: true },
        desk
      ).key
    ).toEqual({ key: 'cycle', back: true });
    expect(
      press(button, { key: 'ArrowLeft', code: 'ArrowLeft', altKey: true }, desk)
        .key
    ).toEqual({ key: 'snap', dir: 'left' });
    expect(
      press(button, { key: 'µ', code: 'KeyM', altKey: true }, desk).key
    ).toEqual({ key: 'minimize' });
    expect(
      press(button, { key: '∑', code: 'KeyW', altKey: true }, desk).key
    ).toEqual({ key: 'close' });
    expect(
      press(button, { key: 'ø', code: 'KeyO', altKey: true }, desk).key
    ).toEqual({ key: 'overview' });
    expect(
      press(button, { key: '∂', code: 'KeyD', altKey: true }, desk).key
    ).toEqual({ key: 'desktop' });
    // Alt+digit and Alt+F still work there.
    expect(
      press(button, { key: '¡', code: 'Digit1', altKey: true }, desk).key
    ).toEqual({ key: 'tab', n: 1 });
    expect(
      press(button, { key: 'ƒ', code: 'KeyF', altKey: true }, desk).key
    ).toEqual({ key: 'focus' });
    // In the tab layout the window keys are nobody's.
    expect(
      press(button, { key: '`', code: 'Backquote', altKey: true }).key
    ).toBeUndefined();
    expect(
      press(button, { key: 'µ', code: 'KeyM', altKey: true }).key
    ).toBeUndefined();
  });

  it('leaves the window keys to a field, and Shift+Alt+F to the page', () => {
    const field = add('input');
    expect(
      press(
        field,
        { key: '`', code: 'Backquote', altKey: true },
        {
          windows: true,
        }
      ).key
    ).toBeUndefined();
    expect(
      press(add('button'), {
        key: 'Ï',
        code: 'KeyF',
        altKey: true,
        shiftKey: true,
      }).key
    ).toBeUndefined();
  });
});

describe('snapKeyAction', () => {
  const free = { state: 'normal' as const, snap: 'none' };
  it('snaps to a half on left and right', () => {
    expect(snapKeyAction('left', free)).toBe('left');
    expect(snapKeyAction('right', { state: 'max', snap: 'none' })).toBe(
      'right'
    );
  });
  it('maximizes on up and restores a maximized window', () => {
    expect(snapKeyAction('up', free)).toBe('maximize');
    expect(snapKeyAction('up', { state: 'max', snap: 'none' })).toBe('restore');
  });
  it('restores a placed window on down and minimizes a free one', () => {
    expect(snapKeyAction('down', { state: 'max', snap: 'none' })).toBe(
      'restore'
    );
    expect(snapKeyAction('down', { state: 'normal', snap: 'left' })).toBe(
      'restore'
    );
    expect(snapKeyAction('down', free)).toBe('minimize');
  });
});
