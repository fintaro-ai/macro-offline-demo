import { describe, expect, it } from 'vitest';
import { hotkeyOf } from './matcher';
import { hotkeyStrokes } from './press';
import { KEY_LESSONS } from './shortcuts';

describe('the key events of a hotkey', () => {
  it('presses a plain key down and up', () => {
    const strokes = hotkeyStrokes('c', false);
    expect(strokes.map((stroke) => [stroke.type, stroke.init.key])).toEqual([
      ['keydown', 'c'],
      ['keyup', 'c'],
    ]);
  });

  it('holds Control for the registry cmd away from a Mac', () => {
    const strokes = hotkeyStrokes('cmd+k', false);
    expect(strokes.map((stroke) => [stroke.type, stroke.init.key])).toEqual([
      ['keydown', 'Control'],
      ['keydown', 'k'],
      ['keyup', 'k'],
      ['keyup', 'Control'],
    ]);
    expect(strokes[1]?.init.ctrlKey).toBe(true);
    expect(strokes[1]?.init.metaKey).toBe(false);
  });

  it('holds Meta for cmd on a Mac', () => {
    const strokes = hotkeyStrokes('cmd+k', true);
    expect(strokes[0]?.init.key).toBe('Meta');
    expect(strokes[1]?.init.metaKey).toBe(true);
    expect(strokes[1]?.init.ctrlKey).toBe(false);
  });

  it('lets every modifier go at the end', () => {
    const last = hotkeyStrokes('shift+cmd+k', false).at(-1);
    expect(last?.init.key).toBe('Control');
    expect(last?.init.ctrlKey).toBe(false);
    expect(last?.init.shiftKey).toBe(false);
  });

  it('types the question mark for shift and slash', () => {
    const key = hotkeyStrokes('shift+/', false).find(
      (stroke) => stroke.type === 'keydown' && stroke.init.code === 'Slash'
    );
    expect(key?.init.key).toBe('?');
    expect(key?.init.shiftKey).toBe(true);
  });

  it('names Escape and Backslash the way a keyboard does', () => {
    expect(
      hotkeyStrokes('cmd+escape', false).some(
        (stroke) => stroke.init.key === 'Escape'
      )
    ).toBe(true);
    expect(hotkeyStrokes('\\', false)[0]?.init.code).toBe('Backslash');
  });
});

describe('every lesson key', () => {
  it.each([false, true])(
    'reads back as itself from its own key events (mac: %s)',
    (mac) => {
      for (const lesson of KEY_LESSONS) {
        for (const key of lesson.keys) {
          const down = hotkeyStrokes(key, mac).filter(
            (stroke) =>
              stroke.type === 'keydown' &&
              !['Control', 'Meta', 'Shift', 'Alt'].includes(
                String(stroke.init.key)
              )
          );
          expect(down, `${lesson.id}: ${key}`).toHaveLength(1);
          const init = down[0]?.init;
          expect(
            hotkeyOf(
              {
                key: String(init?.key),
                code: String(init?.code),
                shiftKey: Boolean(init?.shiftKey),
                ctrlKey: Boolean(init?.ctrlKey),
                altKey: Boolean(init?.altKey),
                metaKey: Boolean(init?.metaKey),
              },
              mac
            ),
            `${lesson.id}: ${key}`
          ).toBe(key);
        }
      }
    }
  );
});
