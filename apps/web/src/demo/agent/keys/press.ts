/**
 * Presses a registry hotkey (`cmd+k`, `shift+/`, `g`) the way a keyboard
 * would: the modifier goes down, the key goes down and up, the modifier goes
 * up, all as real `KeyboardEvent`s on the focused element. The events are
 * marked as the agent's own (`../../agent-keys.ts`), which is all the app's
 * hotkey root needs to act on them; nothing calls a handler directly.
 */

import { shiftPunctuationReverseMap } from '@core/hotkey/constants';
import { markAgentKey } from '../../agent-keys';

export type KeyStroke = { type: 'keydown' | 'keyup'; init: KeyboardEventInit };

const KEY_NAMES: Record<string, string> = {
  escape: 'Escape',
  enter: 'Enter',
  tab: 'Tab',
  space: ' ',
  arrowup: 'ArrowUp',
  arrowdown: 'ArrowDown',
  arrowleft: 'ArrowLeft',
  arrowright: 'ArrowRight',
};

const CODE_NAMES: Record<string, string> = {
  '/': 'Slash',
  '\\': 'Backslash',
  ';': 'Semicolon',
  '.': 'Period',
  ',': 'Comma',
};

function keyOf(base: string, shift: boolean): string {
  const named = KEY_NAMES[base];
  if (named) return named;
  if (shift && base in shiftPunctuationReverseMap) {
    return shiftPunctuationReverseMap[
      base as keyof typeof shiftPunctuationReverseMap
    ];
  }
  return shift && base.length === 1 ? base.toUpperCase() : base;
}

function codeOf(base: string, key: string): string {
  const named = CODE_NAMES[base];
  if (named) return named;
  if (/^[a-z]$/.test(base)) return `Key${base.toUpperCase()}`;
  if (/^[0-9]$/.test(base)) return `Digit${base}`;
  return key;
}

/**
 * The key events of one hotkey, in order. "cmd" is Control on platforms
 * other than macOS, where the registry treats Control as its "cmd".
 */
export function hotkeyStrokes(hotkey: string, mac: boolean): KeyStroke[] {
  const parts = hotkey.split('+');
  const base = parts.pop() ?? '';
  const shift = parts.includes('shift');
  const alt = parts.includes('opt');
  const cmd = parts.includes('cmd');
  const ctrl = parts.includes('ctrl');

  // Modifiers in the order a hand presses them; each stays down for the key.
  const down: { key: string; code: string }[] = [];
  if (ctrl || (cmd && !mac)) down.push({ key: 'Control', code: 'ControlLeft' });
  if (alt) down.push({ key: 'Alt', code: 'AltLeft' });
  if (shift) down.push({ key: 'Shift', code: 'ShiftLeft' });
  if (cmd && mac) down.push({ key: 'Meta', code: 'MetaLeft' });

  const flags = {
    ctrlKey: ctrl || (cmd && !mac),
    altKey: alt,
    shiftKey: shift,
    metaKey: cmd && mac,
  };
  const key = keyOf(base, shift);
  const strokes: KeyStroke[] = [];
  const pressed = {
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    metaKey: false,
  };
  for (const modifier of down) {
    if (modifier.key === 'Control') pressed.ctrlKey = true;
    if (modifier.key === 'Alt') pressed.altKey = true;
    if (modifier.key === 'Shift') pressed.shiftKey = true;
    if (modifier.key === 'Meta') pressed.metaKey = true;
    strokes.push({
      type: 'keydown',
      init: { ...modifier, ...pressed },
    });
  }
  strokes.push({
    type: 'keydown',
    init: { key, code: codeOf(base, key), ...flags },
  });
  strokes.push({
    type: 'keyup',
    init: { key, code: codeOf(base, key), ...flags },
  });
  for (const modifier of [...down].reverse()) {
    if (modifier.key === 'Control') pressed.ctrlKey = false;
    if (modifier.key === 'Alt') pressed.altKey = false;
    if (modifier.key === 'Shift') pressed.shiftKey = false;
    if (modifier.key === 'Meta') pressed.metaKey = false;
    strokes.push({ type: 'keyup', init: { ...modifier, ...pressed } });
  }
  return strokes;
}

/** Whether this machine is a Mac, as the hotkey root decides it. */
export function isMacPlatform(): boolean {
  return (
    navigator.platform?.startsWith('Mac') || navigator.userAgent.includes('Mac')
  );
}

/** Dispatches one hotkey on the focused element (or the page). */
export function pressHotkey(hotkey: string, target?: Element): void {
  const element = target ?? document.activeElement ?? document.body;
  for (const stroke of hotkeyStrokes(hotkey, isMacPlatform())) {
    element.dispatchEvent(
      markAgentKey(
        new KeyboardEvent(stroke.type, {
          bubbles: true,
          cancelable: true,
          composed: true,
          view: window,
          ...stroke.init,
        })
      )
    );
  }
}
