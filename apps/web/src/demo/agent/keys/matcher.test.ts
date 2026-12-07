import { describe, expect, it } from 'vitest';
import {
  createSequenceMatcher,
  hotkeyOf,
  type KeyInput,
  layoutAlias,
  SEQUENCE_TIMEOUT_MS,
} from './matcher';

function press(key: string, init: Partial<KeyInput> = {}): KeyInput {
  return {
    key,
    code: '',
    shiftKey: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    ...init,
  };
}

describe('the hotkey of a key press', () => {
  it('spells a plain key in lower case', () => {
    expect(hotkeyOf(press('c'), false)).toBe('c');
    expect(hotkeyOf(press('C', { shiftKey: true }), false)).toBe('shift+c');
  });

  it('reads Control as the registry cmd away from a Mac', () => {
    expect(hotkeyOf(press('k', { ctrlKey: true }), false)).toBe('cmd+k');
    expect(hotkeyOf(press('k', { metaKey: true }), false)).toBe('k');
  });

  it('reads Command as the registry cmd on a Mac, Control as ctrl', () => {
    expect(hotkeyOf(press('k', { metaKey: true }), true)).toBe('cmd+k');
    expect(hotkeyOf(press('k', { ctrlKey: true }), true)).toBe('ctrl+k');
  });

  it('writes the modifiers in the registry order', () => {
    expect(
      hotkeyOf(
        press('k', { ctrlKey: true, shiftKey: true, altKey: true }),
        false
      )
    ).toBe('opt+shift+cmd+k');
  });

  it('spells shift and slash the way the registry holds the question mark', () => {
    expect(hotkeyOf(press('?', { code: 'Slash', shiftKey: true }), false)).toBe(
      'shift+/'
    );
  });

  it('ignores a modifier pressed alone', () => {
    expect(hotkeyOf(press('Shift', { shiftKey: true }), false)).toBeUndefined();
    expect(
      hotkeyOf(press('Control', { ctrlKey: true }), false)
    ).toBeUndefined();
    expect(hotkeyOf(press('Meta', { metaKey: true }), true)).toBeUndefined();
  });

  it('names Escape like the registry', () => {
    expect(hotkeyOf(press('Escape', { ctrlKey: true }), false)).toBe(
      'cmd+escape'
    );
  });
});

describe('a key a layout needs Shift for', () => {
  it('reads a German slash (Shift+7) as the slash', () => {
    const slash = press('/', { code: 'Digit7', shiftKey: true });
    // The app spells it with the Shift, which is the shortcut list's key.
    expect(hotkeyOf(slash, false)).toBe('shift+/');
    expect(layoutAlias(slash, false)).toBe('/');
    expect(layoutAlias(slash, true)).toBe('/');
  });

  it('reads a German semicolon (Shift+comma) with Control as cmd+;', () => {
    const settings = press(';', {
      code: 'Comma',
      shiftKey: true,
      ctrlKey: true,
    });
    expect(hotkeyOf(settings, false)).toBe('shift+cmd+;');
    expect(layoutAlias(settings, false)).toBe('cmd+;');
    const mac = press(';', { code: 'Comma', shiftKey: true, metaKey: true });
    expect(layoutAlias(mac, true)).toBe('cmd+;');
  });

  it('keeps the Shift of a US question mark and of a capital letter', () => {
    expect(
      layoutAlias(press('?', { code: 'Slash', shiftKey: true }), false)
    ).toBeUndefined();
    expect(
      layoutAlias(press('?', { code: 'Minus', shiftKey: true }), false)
    ).toBeUndefined();
    expect(layoutAlias(press('G', { shiftKey: true }), false)).toBeUndefined();
    expect(layoutAlias(press('Ä', { shiftKey: true }), false)).toBeUndefined();
  });

  it('reads nothing without Shift, for Shift+Space or a named key', () => {
    expect(layoutAlias(press('/', { code: 'Slash' }), false)).toBeUndefined();
    expect(layoutAlias(press(' ', { shiftKey: true }), false)).toBeUndefined();
    expect(
      layoutAlias(press('Escape', { shiftKey: true }), false)
    ).toBeUndefined();
  });
});

describe('a sequence matcher', () => {
  it('matches a single key at once', () => {
    const matcher = createSequenceMatcher(['cmd+k']);
    expect(matcher.feed('cmd+k', 0)).toBe('match');
  });

  it('calls any other key wrong', () => {
    const matcher = createSequenceMatcher(['cmd+k']);
    expect(matcher.feed('cmd+j', 0)).toBe('wrong');
    expect(matcher.feed('k', 10)).toBe('wrong');
    expect(matcher.feed('cmd+k', 20)).toBe('match');
  });

  it('follows a sequence press by press', () => {
    const matcher = createSequenceMatcher(['g', 'h']);
    expect(matcher.feed('g', 0)).toBe('progress');
    expect(matcher.matched()).toBe(1);
    expect(matcher.feed('h', 300)).toBe('match');
    expect(matcher.matched()).toBe(0);
  });

  it('starts over after a wrong second key', () => {
    const matcher = createSequenceMatcher(['g', 'h']);
    matcher.feed('g', 0);
    expect(matcher.feed('t', 100)).toBe('wrong');
    expect(matcher.matched()).toBe(0);
    // The first key counts again as the start of the sequence.
    expect(matcher.feed('g', 200)).toBe('progress');
    expect(matcher.feed('h', 300)).toBe('match');
  });

  it('starts over at the first key pressed again', () => {
    const matcher = createSequenceMatcher(['g', 'h']);
    matcher.feed('g', 0);
    expect(matcher.feed('g', 100)).toBe('progress');
    expect(matcher.matched()).toBe(1);
    expect(matcher.feed('h', 200)).toBe('match');
  });

  it('follows g, x, g, h to the end', () => {
    const matcher = createSequenceMatcher(['g', 'h']);
    expect(
      ['g', 'x', 'g', 'h'].map((key, index) => matcher.feed(key, index * 100))
    ).toEqual(['progress', 'wrong', 'progress', 'match']);
  });

  it('starts over when the second key comes too late', () => {
    const matcher = createSequenceMatcher(['g', 'h']);
    matcher.feed('g', 0);
    expect(matcher.feed('h', SEQUENCE_TIMEOUT_MS + 1)).toBe('wrong');
  });

  it('keeps the sequence for a press just in time', () => {
    const matcher = createSequenceMatcher(['g', 'h']);
    matcher.feed('g', 0);
    expect(matcher.feed('h', SEQUENCE_TIMEOUT_MS)).toBe('match');
  });

  it('resets on request', () => {
    const matcher = createSequenceMatcher(['g', 'h']);
    matcher.feed('g', 0);
    matcher.reset();
    expect(matcher.feed('h', 10)).toBe('wrong');
  });

  it('asks for nothing when no key is expected', () => {
    const matcher = createSequenceMatcher([]);
    expect(matcher.feed('a', 0)).toBe('wrong');
  });
});
