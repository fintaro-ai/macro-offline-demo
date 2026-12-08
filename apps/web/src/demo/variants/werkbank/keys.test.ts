/**
 * Werkbank's page keys: F3 for the overview, Escape, Alt+number and the
 * window keys, only where they belong.
 */
import { describe, expect, it } from 'vitest';
import { werkbankKeyOf } from './keys';

function press(init: Partial<KeyboardEvent> & { code: string }) {
  return {
    key: '',
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    target: null,
    ...init,
  };
}

describe('werkbankKeyOf', () => {
  it('shows the overview on F3 on the window desktop only', () => {
    const f3 = press({ code: 'F3', key: 'F3' });
    expect(werkbankKeyOf(f3, { windows: true })).toEqual({ key: 'overview' });
    expect(werkbankKeyOf(f3, { windows: false })).toBeUndefined();
    expect(
      werkbankKeyOf(press({ code: 'F3', key: 'F3', ctrlKey: true }), {
        windows: true,
      })
    ).toBeUndefined();
  });

  it('reads Escape by its key', () => {
    expect(werkbankKeyOf(press({ code: 'Escape', key: 'Escape' }))).toEqual({
      key: 'escape',
    });
  });

  it('reads Alt+digit by key position, whatever character Alt types', () => {
    expect(
      werkbankKeyOf(press({ code: 'Digit3', key: '³', altKey: true }))
    ).toEqual({ key: 'tab', n: 3 });
  });

  it('reads the window keys by key position on the desktop', () => {
    const options = { windows: true };
    expect(
      werkbankKeyOf(press({ code: 'KeyM', key: 'µ', altKey: true }), options)
    ).toEqual({ key: 'minimize' });
    expect(
      werkbankKeyOf(
        press({ code: 'ArrowLeft', key: 'ArrowLeft', altKey: true }),
        options
      )
    ).toEqual({ key: 'snap', dir: 'left' });
    expect(
      werkbankKeyOf(press({ code: 'KeyM', key: 'm', altKey: true }), {
        windows: false,
      })
    ).toBeUndefined();
  });
});
