import { describe, expect, test, vi } from 'vitest';

/**
 * AltGr is reported as Ctrl+Alt on Windows (German, Austrian, Polish and other
 * layouts). A shortcut that only checks Ctrl swallows the character AltGr types:
 * AltGr+E is the euro sign (ę on Polish programmers), AltGr+Shift+X is Ź.
 */
const key = (code: string, init: KeyboardEventInit) =>
  new KeyboardEvent('keydown', { code, ...init });

async function load(isMac: boolean) {
  vi.resetModules();
  vi.doMock('@core/constant/isMac', () => ({ IS_MAC: isMac }));
  const { DefaultShortcuts } = await import('./keyboardShortcutsPlugin');
  const find = (suffix: string) => {
    const shortcut = DefaultShortcuts.find((s) => s.label.endsWith(suffix));
    if (!shortcut) throw new Error(`missing shortcut ${suffix}`);
    return shortcut;
  };
  return { inlineCode: find('+e'), strikethrough: find('+shift+x') };
}

describe('default shortcuts and AltGr', () => {
  test('Ctrl+E toggles inline code on Windows/Linux', async () => {
    const { inlineCode } = await load(false);
    expect(inlineCode.test(key('KeyE', { ctrlKey: true, key: 'e' }))).toBe(
      true
    );
  });

  test('AltGr+E (Ctrl+Alt+E, types the euro sign) is not the inline code shortcut', async () => {
    const { inlineCode } = await load(false);
    expect(
      inlineCode.test(key('KeyE', { ctrlKey: true, altKey: true, key: '€' }))
    ).toBe(false);
  });

  test('Ctrl+Shift+X toggles strikethrough, AltGr+Shift+X (Ź) does not', async () => {
    const { strikethrough } = await load(false);
    expect(
      strikethrough.test(
        key('KeyX', { ctrlKey: true, shiftKey: true, key: 'X' })
      )
    ).toBe(true);
    expect(
      strikethrough.test(
        key('KeyX', { ctrlKey: true, altKey: true, shiftKey: true, key: 'Ź' })
      )
    ).toBe(false);
  });

  test('Cmd+E and Cmd+Shift+X still match on macOS', async () => {
    const { inlineCode, strikethrough } = await load(true);
    expect(inlineCode.test(key('KeyE', { metaKey: true, key: 'e' }))).toBe(
      true
    );
    expect(
      strikethrough.test(
        key('KeyX', { metaKey: true, shiftKey: true, key: 'X' })
      )
    ).toBe(true);
  });
});
