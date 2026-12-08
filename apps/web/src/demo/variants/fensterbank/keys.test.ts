/** Fensterbank's page keys, by key position. */
import { describe, expect, it } from 'vitest';
import { ctrlAltTab, shellKeyOf, snapKeyAction } from './keys';

type Init = Partial<KeyboardEventInit>;

function press(init: Init): KeyboardEvent {
  return new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...init,
  });
}

describe('shellKeyOf', () => {
  it('opens entries by Alt+digit, by key position', () => {
    expect(
      shellKeyOf(press({ altKey: true, code: 'Digit3', key: '£' }), {
        desk: true,
      })
    ).toEqual({ key: 'entry', n: 3 });
    expect(
      shellKeyOf(press({ altKey: true, code: 'Digit3', key: '3' }), {
        desk: false,
      })
    ).toEqual({ key: 'entry', n: 3 });
  });

  it('steps the switcher with Alt+` and Ctrl+Alt+Tab, backwards with Shift', () => {
    expect(
      shellKeyOf(press({ altKey: true, code: 'Backquote' }), { desk: true })
    ).toEqual({ key: 'switch', back: false });
    expect(
      shellKeyOf(press({ altKey: true, shiftKey: true, code: 'Backquote' }), {
        desk: true,
      })
    ).toEqual({ key: 'switch', back: true });
    expect(
      shellKeyOf(press({ altKey: true, ctrlKey: true, code: 'Tab' }), {
        desk: true,
      })
    ).toEqual({ key: 'switch', back: false });
    expect(
      shellKeyOf(
        press({ altKey: true, ctrlKey: true, shiftKey: true, code: 'Tab' }),
        { desk: true }
      )
    ).toEqual({ key: 'switch', back: true });
  });

  it('maps the window keys on a desk only', () => {
    const left = press({ altKey: true, code: 'ArrowLeft' });
    expect(shellKeyOf(left, { desk: true })).toEqual({
      key: 'snap',
      dir: 'left',
    });
    expect(shellKeyOf(left, { desk: false })).toBeUndefined();
    expect(
      shellKeyOf(press({ altKey: true, code: 'KeyM' }), { desk: true })
    ).toEqual({ key: 'minimize' });
    expect(
      shellKeyOf(press({ altKey: true, code: 'KeyW' }), { desk: true })
    ).toEqual({ key: 'close' });
    expect(
      shellKeyOf(press({ altKey: true, code: 'KeyO' }), { desk: true })
    ).toEqual({ key: 'overview' });
    expect(
      shellKeyOf(press({ altKey: true, code: 'KeyD' }), { desk: true })
    ).toEqual({ key: 'desktop' });
  });

  it('opens the start menu with Alt+S, on a phone too', () => {
    expect(
      shellKeyOf(press({ altKey: true, code: 'KeyS' }), { desk: false })
    ).toEqual({ key: 'start' });
    expect(
      shellKeyOf(press({ altKey: true, shiftKey: true, code: 'KeyS' }), {
        desk: true,
      })
    ).toBeUndefined();
  });

  it('ignores plain keys and Ctrl/Meta combinations', () => {
    expect(
      shellKeyOf(press({ code: 'Digit1' }), { desk: true })
    ).toBeUndefined();
    expect(
      shellKeyOf(press({ metaKey: true, altKey: true, code: 'KeyM' }), {
        desk: true,
      })
    ).toBeUndefined();
  });

  it('leaves the keys to a field being typed in', () => {
    const field = document.createElement('input');
    document.body.append(field);
    const event = new KeyboardEvent('keydown', {
      altKey: true,
      code: 'Digit2',
      bubbles: true,
    });
    field.dispatchEvent(event);
    Object.defineProperty(event, 'target', { value: field });
    expect(shellKeyOf(event, { desk: true })).toBeUndefined();
    expect(ctrlAltTab(event)).toBeUndefined();
    field.remove();
  });
});

describe('ctrlAltTab', () => {
  it('needs Ctrl, Alt and Tab, and no Meta', () => {
    expect(
      ctrlAltTab(press({ ctrlKey: true, altKey: true, code: 'Tab' }))
    ).toEqual({
      back: false,
    });
    expect(ctrlAltTab(press({ altKey: true, code: 'Tab' }))).toBeUndefined();
    expect(
      ctrlAltTab(
        press({ ctrlKey: true, altKey: true, metaKey: true, code: 'Tab' })
      )
    ).toBeUndefined();
  });
});

describe('snapKeyAction', () => {
  it('snaps to a half on left and right', () => {
    expect(snapKeyAction('left', { state: 'normal', snap: 'none' })).toBe(
      'left'
    );
    expect(snapKeyAction('right', { state: 'max', snap: 'none' })).toBe(
      'right'
    );
  });

  it('maximizes on up and restores a maximized window', () => {
    expect(snapKeyAction('up', { state: 'normal', snap: 'none' })).toBe(
      'maximize'
    );
    expect(snapKeyAction('up', { state: 'max', snap: 'none' })).toBe('restore');
  });

  it('restores a placed window on down and minimizes a free one', () => {
    expect(snapKeyAction('down', { state: 'max', snap: 'none' })).toBe(
      'restore'
    );
    expect(snapKeyAction('down', { state: 'normal', snap: 'left' })).toBe(
      'restore'
    );
    expect(snapKeyAction('down', { state: 'normal', snap: 'none' })).toBe(
      'minimize'
    );
  });
});
