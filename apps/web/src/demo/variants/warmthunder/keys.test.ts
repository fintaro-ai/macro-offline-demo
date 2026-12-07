/** The shell's page keys, and the keys it leaves to a field being typed in. */
import { afterEach, describe, expect, it } from 'vitest';
import { shellKeyOf } from './keys';

afterEach(() => {
  document.body.innerHTML = '';
});

/** Dispatches a keydown on `target` and returns the event and its key. */
function press(target: EventTarget, init: KeyboardEventInit) {
  let seen: ReturnType<typeof shellKeyOf>;
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  });
  const listen = (e: Event) => {
    seen = shellKeyOf(e as KeyboardEvent);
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
});
