/**
 * Turns a real key press into the registry's hotkey spelling and follows a
 * lesson's key sequence ("g", then "h"). The spelling is the hotkey root's
 * own (`normalizeEventKeyPress`, modifiers sorted ctrl, opt, shift, cmd), so
 * a press matches here exactly when the app would match it. Pure: no DOM,
 * no timers (the caller passes the clock).
 */
import {
  EVENT_MODIFIER_KEYS,
  shiftPunctuationMap,
} from '@core/hotkey/constants';
import { normalizeEventKeyPress } from '@core/hotkey/utils';

const MODIFIER_ORDER = ['ctrl', 'opt', 'shift', 'cmd'] as const;

/** What of a key event the spelling needs. */
export type KeyInput = Pick<
  KeyboardEvent,
  'key' | 'code' | 'shiftKey' | 'ctrlKey' | 'altKey' | 'metaKey'
>;

/**
 * The registry hotkey of a key press (`cmd+k`, `shift+/`, `g`), or
 * undefined for a modifier pressed alone. On other platforms than macOS
 * Control is the "cmd" of the registry and Meta counts for nothing, as in
 * the hotkey root.
 */
export function hotkeyOf(input: KeyInput, mac: boolean): string | undefined {
  const key = normalizeEventKeyPress(input as KeyboardEvent);
  if (EVENT_MODIFIER_KEYS.has(key)) return undefined;

  // Away from a Mac Control is the registry's cmd, which then sorts last
  // like on a Mac (`getKeyString`: ctrl, opt, shift, cmd).
  const held: Record<(typeof MODIFIER_ORDER)[number], boolean> = {
    ctrl: mac && input.ctrlKey,
    opt: input.altKey,
    shift: input.shiftKey,
    cmd: mac ? input.metaKey : input.ctrlKey,
  };
  const modifiers = MODIFIER_ORDER.filter((name) => held[name]);
  return [...modifiers, key].join('+');
}

/**
 * The hotkey a press means when the keyboard layout needed Shift only to type
 * its character, or undefined when Shift was the person's own choice. On a
 * German layout `/` is Shift+7 and `;` is Shift+comma: the event says key `/`
 * with Shift held, which the hotkey root spells `shift+/` (the shortcut list,
 * not the search). A US layout's shifted punctuation (`?` for `/`) and an
 * upper-case letter keep their Shift: those are the registry's own spelling.
 */
export function layoutAlias(input: KeyInput, mac: boolean): string | undefined {
  if (!input.shiftKey) return undefined;
  const key = input.key;
  if (key.length !== 1 || key.trim() === '') return undefined;
  if (key.toLowerCase() !== key.toUpperCase()) return undefined;
  if (key in shiftPunctuationMap) return undefined;
  return hotkeyOf({ ...input, shiftKey: false }, mac);
}

/** Waiting longer than this between two presses starts the sequence over (the app's "g" leader waits as long). */
export const SEQUENCE_TIMEOUT_MS = 2000;

export type Feed =
  /** The press belongs to the sequence and more is expected. */
  | 'progress'
  /** The sequence is complete. */
  | 'match'
  /** Not what was asked for; the sequence starts over. */
  | 'wrong';

export type SequenceMatcher = {
  feed: (hotkey: string, now: number) => Feed;
  /** Presses matched so far (the app is waiting in a leader's scope when above 0). */
  matched: () => number;
  reset: () => void;
};

/** Follows `expected` press by press. */
export function createSequenceMatcher(
  expected: readonly string[],
  timeoutMs = SEQUENCE_TIMEOUT_MS
): SequenceMatcher {
  let index = 0;
  let last = 0;
  const timedOut = (now: number) => index > 0 && now - last > timeoutMs;

  return {
    feed: (hotkey, now) => {
      if (timedOut(now)) index = 0;
      last = now;
      if (expected[index] !== hotkey) {
        // The first key again starts the sequence over: "g", "g", "h" ends
        // on the "h" (the practice takes the app out of its leader scope
        // first, so the app reads the second "g" as a new leader too).
        const restart = index > 0 && expected[0] === hotkey;
        index = restart ? 1 : 0;
        return restart ? 'progress' : 'wrong';
      }
      index += 1;
      if (index < expected.length) return 'progress';
      index = 0;
      return 'match';
    },
    matched: () => index,
    reset: () => {
      index = 0;
    },
  };
}
