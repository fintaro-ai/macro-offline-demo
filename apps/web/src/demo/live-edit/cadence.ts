/**
 * The pace at which an agent types: what a visitor can follow without being
 * bored. Pure: given a text, a pace and a seeded random source it plans the
 * keystrokes of one typing run, in script milliseconds at speed 1. The
 * session divides each wait by the run's speed (`atSpeed`).
 *
 * What makes it read as someone typing rather than a ticker: characters come
 * in bursts of a few quick keys, there are short thinking pauses at word
 * starts, longer ones after a comma, a sentence or a line, and now and then a
 * wrong key that is noticed, left for a moment and taken back. Whatever the
 * slips, applying every tick in order gives exactly the text.
 */
import type { TypingPace } from './types';

/** The speeds a viewer picks in the control bar. */
export const LIVE_SPEEDS = [0.5, 1, 2] as const;
export type LiveSpeed = (typeof LIVE_SPEEDS)[number];
export const DEFAULT_LIVE_SPEED: LiveSpeed = 1;

/** The speed of `LIVE_SPEEDS` nearest to `speed` (the live agent's own steps map onto it). */
export function nearestLiveSpeed(speed: number): LiveSpeed {
  let nearest: LiveSpeed = DEFAULT_LIVE_SPEED;
  for (const step of LIVE_SPEEDS) {
    if (Math.abs(step - speed) <= Math.abs(nearest - speed)) nearest = step;
  }
  return nearest;
}

/** What `ms` of script time takes at `speed`. */
export function atSpeed(ms: number, speed: number): number {
  return ms / Math.max(speed, 0.1);
}

/** A random source in [0, 1). */
export type Rng = () => number;

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** A small deterministic generator (mulberry32): the same seed, the same run. */
export function createRng(seed: string | number): Rng {
  let state = typeof seed === 'number' ? seed >>> 0 : hashSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** One keystroke event: wait `delayMs`, then add `insert` or take `remove` characters off the end. */
export type TypingTick = {
  delayMs: number;
  insert?: string;
  remove?: number;
};

export type CadenceOptions = {
  rng: Rng;
  pace?: TypingPace;
  /** Wrong keys that are taken back; on by default. */
  slips?: boolean;
};

type Pace = {
  /** The gap between two keys in a calm stretch. */
  keyMs: number;
  /** Probability of a wrong key per word of four letters or more. */
  slipChance: number;
};

const PACES: Record<Exclude<TypingPace, 'stream'>, Pace> = {
  calm: { keyMs: 78, slipChance: 0.09 },
  brisk: { keyMs: 40, slipChance: 0.04 },
};

/** `stream`: the gap between two chunks, and the longest chunk of a long line. */
const STREAM_GAP_MS = [70, 170] as const;
const STREAM_BLANK_LINE_MS = [160, 300] as const;
const STREAM_PIECE = 48;

/**
 * A model's output as it arrives: a line (or a piece of a long one) per
 * keystroke event, a little longer after a blank line. Applying the ticks in
 * order still ends at `text`.
 */
function planStream(text: string, rng: Rng): TypingTick[] {
  const ticks: TypingTick[] = [];
  let owed = between(rng, FIRST_KEY_MS);
  for (const line of text.match(/[^\n]*\n|[^\n]+/g) ?? []) {
    const chars = Array.from(line);
    for (let at = 0; at < chars.length; at += STREAM_PIECE) {
      const piece = chars.slice(at, at + STREAM_PIECE).join('');
      ticks.push({
        delayMs: round(owed + between(rng, STREAM_GAP_MS)),
        insert: piece,
      });
      owed = 0;
    }
    if (line.trim() === '' && line.length > 0) {
      owed = between(rng, STREAM_BLANK_LINE_MS);
    }
  }
  return ticks;
}

/** The pause before the first key, as if the agent had just looked at the page. */
const FIRST_KEY_MS = [160, 360] as const;
/** Keys that come at this share of the calm gap, inside a burst. */
const BURST_SHARE = 0.45;
const BURST_LENGTH = [3, 9] as const;
/** The pause an agent takes after noticing a wrong key. */
const NOTICE_MS = [170, 340] as const;
/** The chance of a moment of thought when a burst starts. */
const THINK_CHANCE = 0.12;
const THINK_MS = [140, 380] as const;
/** A slip needs a word at least this long (letters). */
const SLIP_WORD_MIN = 4;

/** Keys next to a letter on the keyboard, where a finger lands by mistake. */
const NEIGHBOURS: Record<string, string> = {
  a: 's',
  b: 'v',
  c: 'x',
  d: 's',
  e: 'r',
  f: 'g',
  g: 'f',
  h: 'j',
  i: 'o',
  j: 'h',
  k: 'l',
  l: 'k',
  m: 'n',
  n: 'm',
  o: 'p',
  p: 'o',
  q: 'w',
  r: 'e',
  s: 'd',
  t: 'r',
  u: 'i',
  v: 'b',
  w: 'e',
  x: 'c',
  y: 't',
  z: 'u',
};

function between(rng: Rng, [low, high]: readonly [number, number]): number {
  return low + rng() * (high - low);
}

function round(ms: number): number {
  return Math.max(1, Math.round(ms));
}

/** The pause a character leaves after it: sentence, clause, line. */
function pauseAfter(char: string, rng: Rng): number {
  if (char === '\n') return between(rng, [320, 620]);
  if ('.!?'.includes(char)) return between(rng, [260, 520]);
  if (':;'.includes(char)) return between(rng, [180, 340]);
  if (char === ',') return between(rng, [90, 190]);
  return 0;
}

function isLetter(char: string | undefined): boolean {
  return char !== undefined && /^[a-z]$/i.test(char);
}

/** The index where the letters of the word starting at `start` end. */
function wordEnd(chars: readonly string[], start: number): number {
  let end = start;
  while (end < chars.length && isLetter(chars[end])) end += 1;
  return end;
}

/**
 * The keystrokes that type `text`. Applying them in order (insert appends,
 * remove takes characters off the end) always ends at `text`.
 */
export function planTyping(
  text: string,
  options: CadenceOptions
): TypingTick[] {
  const { rng } = options;
  if (options.pace === 'stream') return planStream(text, rng);
  const pace = PACES[options.pace ?? 'calm'];
  const slips = options.slips ?? true;
  const chars = Array.from(text);
  const ticks: TypingTick[] = [];
  if (chars.length === 0) return ticks;

  /** Time owed before the next key: the first look, a pause after a sentence. */
  let owed = between(rng, FIRST_KEY_MS);
  let burstLeft = 0;
  /** The index of the letter this word's wrong key replaces, if the word has a slip. */
  let slipAt: number | undefined;

  const push = (tick: Omit<TypingTick, 'delayMs'>, gap: number) => {
    ticks.push({ delayMs: round(owed + gap), ...tick });
    owed = 0;
  };

  /** The gap before a key: quick inside a burst, an even beat at its start. */
  const keyGap = (): number => {
    if (burstLeft > 0) {
      burstLeft -= 1;
      return pace.keyMs * BURST_SHARE * (0.7 + rng() * 0.6);
    }
    burstLeft = Math.floor(between(rng, BURST_LENGTH));
    const think = rng() < THINK_CHANCE ? between(rng, THINK_MS) : 0;
    return pace.keyMs * (0.8 + rng() * 0.6) + think;
  };

  for (let index = 0; index < chars.length; index += 1) {
    const char = chars[index] as string;
    const previous = chars[index - 1];

    if ((previous === undefined || /\s/.test(previous)) && isLetter(char)) {
      slipAt = undefined;
      const length = wordEnd(chars, index) - index;
      if (slips && length >= SLIP_WORD_MIN && rng() < pace.slipChance) {
        // Not the first letter, and one more letter follows it.
        slipAt = index + 1 + Math.floor(rng() * (length - 2));
      }
    }

    if (slipAt === index && isLetter(char)) {
      slipAt = undefined;
      const wrong = NEIGHBOURS[char.toLowerCase()] ?? 'e';
      push(
        { insert: char === char.toLowerCase() ? wrong : wrong.toUpperCase() },
        keyGap()
      );
      // Sometimes the next key goes in before the slip is noticed.
      const next = chars[index + 1];
      const carriedOn = rng() < 0.4 && isLetter(next);
      if (carriedOn && next !== undefined) push({ insert: next }, keyGap());
      // Noticed: a moment of nothing, then the wrong keys come off.
      owed = between(rng, NOTICE_MS);
      push({ remove: carriedOn ? 2 : 1 }, pace.keyMs * 0.6);
      burstLeft = 0;
    }

    push({ insert: char }, keyGap());
    owed = pauseAfter(char, rng);
    if (owed > 0) burstLeft = 0;
  }
  return ticks;
}

/** The text a list of ticks types (what applying them in order leaves). */
export function textOfTicks(ticks: readonly TypingTick[]): string {
  let text = '';
  for (const tick of ticks) {
    if (tick.remove) text = text.slice(0, text.length - tick.remove);
    if (tick.insert) text += tick.insert;
  }
  return text;
}

/** How long the ticks take at speed 1, in milliseconds. */
export function scriptMsOf(ticks: readonly TypingTick[]): number {
  return ticks.reduce((total, tick) => total + tick.delayMs, 0);
}
