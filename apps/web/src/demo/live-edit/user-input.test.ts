/**
 * What counts as the visitor editing: trusted keys and clicks in editable
 * places, never the agent's synthetic events or this feature's own controls.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  isVisitorEdit,
  LIVE_EDIT_UI_ATTRIBUTE,
  watchVisitorEdits,
} from './user-input';

// A DOM implementation does not let a script make an event trusted, so the
// tests mark the events they stand for the browser's own and hand the check in.
const MARKED = new WeakSet<Event>();
const marked = (event: Event) => MARKED.has(event);

function trusted<T extends Event>(event: T): T {
  MARKED.add(event);
  return event;
}

function dispatch(target: Element, event: Event): Event {
  target.dispatchEvent(event);
  return event;
}

function editable(): HTMLElement {
  const element = document.createElement('div');
  element.setAttribute('contenteditable', 'true');
  document.body.append(element);
  return element;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('isVisitorEdit', () => {
  it('counts a real key pressed in an editor', () => {
    const editor = editable();
    const event = dispatch(
      editor,
      trusted(
        new KeyboardEvent('keydown', {
          key: 'a',
          bubbles: true,
          composed: true,
        })
      )
    );
    expect(isVisitorEdit(event, marked)).toBe(true);
  });

  it('counts a real click that puts the caret in a field', () => {
    const input = document.createElement('input');
    document.body.append(input);
    const event = dispatch(
      input,
      trusted(new MouseEvent('pointerdown', { bubbles: true, composed: true }))
    );
    expect(isVisitorEdit(event, marked)).toBe(true);
  });

  it('ignores synthetic events, such as an agent typing', () => {
    const editor = editable();
    const event = dispatch(
      editor,
      new KeyboardEvent('keydown', { key: 'a', bubbles: true, composed: true })
    );
    expect(isVisitorEdit(event, marked)).toBe(false);
  });

  it('ignores keys outside anything editable, and clicks on buttons', () => {
    const button = document.createElement('button');
    document.body.append(button);
    const key = dispatch(
      button,
      trusted(
        new KeyboardEvent('keydown', {
          key: 'a',
          bubbles: true,
          composed: true,
        })
      )
    );
    const click = dispatch(
      button,
      trusted(new MouseEvent('pointerdown', { bubbles: true, composed: true }))
    );
    expect(isVisitorEdit(key, marked)).toBe(false);
    expect(isVisitorEdit(click, marked)).toBe(false);
  });

  it("ignores this feature's own controls, even a field in them", () => {
    const bar = document.createElement('div');
    bar.setAttribute(LIVE_EDIT_UI_ATTRIBUTE, '');
    const input = document.createElement('input');
    bar.append(input);
    document.body.append(bar);
    const event = dispatch(
      input,
      trusted(
        new KeyboardEvent('keydown', {
          key: 'a',
          bubbles: true,
          composed: true,
        })
      )
    );
    expect(isVisitorEdit(event, marked)).toBe(false);
  });

  it('ignores modifier keys, Tab and Escape, and shortcuts that edit nothing', () => {
    const editor = editable();
    for (const key of ['Shift', 'Control', 'Meta', 'Alt', 'Tab', 'Escape']) {
      const event = dispatch(
        editor,
        trusted(
          new KeyboardEvent('keydown', { key, bubbles: true, composed: true })
        )
      );
      expect(isVisitorEdit(event, marked)).toBe(false);
    }
    const copy = dispatch(
      editor,
      trusted(
        new KeyboardEvent('keydown', {
          key: 'c',
          ctrlKey: true,
          bubbles: true,
          composed: true,
        })
      )
    );
    const paste = dispatch(
      editor,
      trusted(
        new KeyboardEvent('keydown', {
          key: 'v',
          ctrlKey: true,
          bubbles: true,
          composed: true,
        })
      )
    );
    expect(isVisitorEdit(copy, marked)).toBe(false);
    expect(isVisitorEdit(paste, marked)).toBe(true);
  });
});

describe('watchVisitorEdits', () => {
  it('calls back for the visitor and stops after the unsubscribe', () => {
    const editor = editable();
    const onInput = vi.fn();
    const stop = watchVisitorEdits(onInput, marked);
    editor.dispatchEvent(
      trusted(
        new KeyboardEvent('keydown', {
          key: 'a',
          bubbles: true,
          composed: true,
        })
      )
    );
    editor.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'b', bubbles: true, composed: true })
    );
    expect(onInput).toHaveBeenCalledTimes(1);
    stop();
    editor.dispatchEvent(
      trusted(
        new KeyboardEvent('keydown', {
          key: 'c',
          bubbles: true,
          composed: true,
        })
      )
    );
    expect(onInput).toHaveBeenCalledTimes(1);
  });
});
