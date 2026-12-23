/**
 * What makes the agent's hands look like a person's: a typing rhythm with
 * bursts and pauses, and now and then a small, honest mistake that is
 * noticed and corrected (a pointer that lands beside a small target, a wrong
 * key). Pure: every choice comes from a seeded generator, so the same
 * chapter with the same seed plays the same way.
 *
 * A mistake never changes what the run does: a miss only moves the pointer
 * (the press happens on the target), and a wrong character is taken back
 * before the next right one, so the keys of a plan always spell the text.
 */
import type { Box } from './geometry';
import type { Point } from './motion';

/** Seeded numbers in [0, 1) (mulberry32): the same seed, the same numbers. */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** A seed from a name (a chapter id) and a base seed (FNV-1a). */
export function seedOf(name: string, base = 0): number {
  let hash = (0x811c9dc5 ^ base) >>> 0;
  for (let index = 0; index < name.length; index++) {
    hash ^= name.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/** Above this speed nobody could follow a mistake: none is played. */
export const MAX_MISTAKE_SPEED = 2;

export type MistakeConditions = {
  speed: number;
  /** The page runs with `?demo-fast`. */
  fast: boolean;
  reducedMotion: boolean;
  /** Tests switched mistakes off (`agent.motion({ mistakes: false })`). */
  disabled: boolean;
};

/** Whether mistakes are played at all right now. */
export function mistakesAllowed(conditions: MistakeConditions): boolean {
  if (conditions.disabled || conditions.fast || conditions.reducedMotion) {
    return false;
  }
  return conditions.speed <= MAX_MISTAKE_SPEED;
}

// --- The pointer -----------------------------------------------------------

/** A target whose smaller side is at most this is easy to miss. */
const SMALL_TARGET = 32;
/** A flight at least this long can end beside its target. */
const LONG_FLIGHT = 520;
const SMALL_TARGET_MISS_CHANCE = 0.2;
const LONG_FLIGHT_MISS_CHANCE = 0.08;
/** So many approaches lie between two misses at least. */
export const APPROACHES_BETWEEN_MISSES = 5;
/** How far beside the target's edge a miss lands. */
const MISS_PAST = { from: 7, span: 9 };
const MISS_ASIDE = { from: 3, span: 6 };
/** How long it takes to notice the miss. */
const MISS_NOTICE_MS = { from: 170, span: 130 };

export type Miss = {
  /** Where the pointer lands first: beside the target, never on it. */
  point: Point;
  /** How long it rests there before it corrects, at speed 1. */
  noticeMs: number;
};

export type MissInput = {
  from: Point;
  /** Where the pointer is meant to land. */
  aim: Point;
  target: Box;
  /** Approaches since the last miss. */
  sinceLastMiss: number;
  random: () => number;
};

function inside(point: Point, box: Box): boolean {
  return (
    point.x >= box.left &&
    point.x <= box.left + box.width &&
    point.y >= box.top &&
    point.y <= box.top + box.height
  );
}

/**
 * Whether this approach lands beside its target first, and where: only a
 * small target or the end of a long flight is missed, and never twice in a
 * row. The point lies outside the target, past it on the pointer's way.
 */
export function planMiss(input: MissInput): Miss | undefined {
  const { from, aim, target, random } = input;
  if (input.sinceLastMiss < APPROACHES_BETWEEN_MISSES) return undefined;

  const length = Math.hypot(aim.x - from.x, aim.y - from.y);
  if (length < 1) return undefined;
  const small = Math.min(target.width, target.height) <= SMALL_TARGET;
  let chance = 0;
  if (small) chance = SMALL_TARGET_MISS_CHANCE;
  else if (length >= LONG_FLIGHT) chance = LONG_FLIGHT_MISS_CHANCE;
  if (chance === 0 || random() >= chance) return undefined;

  const along = { x: (aim.x - from.x) / length, y: (aim.y - from.y) / length };
  const normal = { x: -along.y, y: along.x };
  const aside =
    (MISS_ASIDE.from + random() * MISS_ASIDE.span) * (random() < 0.5 ? -1 : 1);
  const beyond = MISS_PAST.from + random() * MISS_PAST.span;

  // Walk along the way until the target's box is left, then a little further.
  let past = 0;
  const step = 2;
  const limit = target.width + target.height + step;
  while (
    past < limit &&
    inside({ x: aim.x + along.x * past, y: aim.y + along.y * past }, target)
  ) {
    past += step;
  }
  const point = {
    x: aim.x + along.x * (past + beyond) + normal.x * aside,
    y: aim.y + along.y * (past + beyond) + normal.y * aside,
  };
  if (inside(point, target)) return undefined;

  return {
    point,
    noticeMs: MISS_NOTICE_MS.from + random() * MISS_NOTICE_MS.span,
  };
}

// --- The keyboard ----------------------------------------------------------

export type Keystroke =
  | {
      kind: 'key';
      character: string;
      /** The pause after the key, at speed 1. */
      afterMs: number;
    }
  | {
      /**
       * A wrong key, noticed and taken back: `wrong` goes in, then `carried`
       * (what the hand typed on before it noticed), then one Backspace for
       * each of them. The keys after the slip type the right text again.
       */
      kind: 'slip';
      wrong: string;
      carried: string;
      /** The pause after each character of the slip. */
      keyMs: number;
      /** How long it takes to notice. */
      noticeMs: number;
      /** The pause after each Backspace. */
      backspaceMs: number;
    };

export type KeyboardLayout = 'qwertz' | 'qwerty';

/**
 * How fast the hand types. `calm` is for a walkthrough the visitor reads
 * along with: slower than the usual pace, more pauses to think, and no wrong
 * key. `quick` is for a word that opens a menu, whose whole list would flash
 * by before the word narrows it: in one go, and no wrong key either. `swift` is
 * for a show, where nobody waits for the last word: twice as fast as the usual
 * pace and without slips. All follow the run's speed.
 */
export type TypingPace = 'calm' | 'swift' | 'quick';

export type TypingOptions = {
  random: () => number;
  /** Whether wrong keys are played; the rhythm is always there. */
  slips: boolean;
  layout?: KeyboardLayout;
  /** Unset is the usual pace. */
  pace?: TypingPace;
};

const ROWS: Record<KeyboardLayout, readonly string[]> = {
  qwertz: ['qwertzuiop', 'asdfghjkl', 'yxcvbnm'],
  qwerty: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
};

/** A text shorter than this is typed without a slip. */
export const SHORTEST_TEXT_WITH_SLIPS = 12;
/** One slip in about this many characters that could take one. */
const CHARACTERS_PER_SLIP = 34;
const CHARACTERS_BETWEEN_SLIPS = 14;
const MOST_SLIPS = 2;
/** How often the hand types one more character before it notices. */
const CARRY_ON_CHANCE = 0.3;

const WITHIN_WORD_MS = { from: 18, span: 24 };
/** The same key twice is quick. */
const REPEAT_FACTOR = 0.7;
const AFTER_SPACE_MS = { from: 55, span: 60 };
const AFTER_COMMA_MS = { from: 110, span: 80 };
const AFTER_SENTENCE_MS = { from: 170, span: 120 };
const AFTER_LINE_MS = { from: 180, span: 80 };
/** Now and then the next word takes a thought. */
const THOUGHT_CHANCE = 0.16;
const THOUGHT_MS = { from: 190, span: 150 };
const NOTICE_MS = { from: 230, span: 170 };
/**
 * The usual pace stretches the quick rhythm above by this much: brisk, but
 * slow enough to read along: about 15 characters a second at speed 1.
 */
export const USUAL_TYPING_FACTOR = 1.45;
/** The calm pace stretches every pause by this much. */
export const CALM_TYPING_FACTOR = 2.25;
/** The quick pace is one press after the other. */
const QUICK_TYPING_FACTOR = 0.1;
/** The swift pace still has its rhythm, with shorter pauses. */
const SWIFT_TYPING_FACTOR = 0.6;
/** The calm pace thinks before about every third word. */
const CALM_THOUGHT_CHANCE = 0.3;
const BACKSPACE_MS = { from: 60, span: 40 };

function isLetter(character: string | undefined): boolean {
  return character !== undefined && /\p{L}/u.test(character);
}

/** The key beside `character` on its row, in the same case; undefined when it has none. */
export function neighbourKey(
  character: string,
  layout: KeyboardLayout,
  random: () => number
): string | undefined {
  const lower = character.toLowerCase();
  for (const row of ROWS[layout]) {
    const at = row.indexOf(lower);
    if (at === -1) continue;
    const beside = [row[at - 1], row[at + 1]].filter(
      (key): key is string => key !== undefined
    );
    const picked = beside[Math.floor(random() * beside.length)] ?? beside[0];
    if (picked === undefined) return undefined;
    return character === lower ? picked : picked.toUpperCase();
  }
  return undefined;
}

function span(range: { from: number; span: number }, random: () => number) {
  return range.from + random() * range.span;
}

function brisk(
  character: string,
  previous: string | undefined,
  random: () => number,
  thoughtChance: number
): number {
  if (character === '\n') return span(AFTER_LINE_MS, random);
  if (/[.!?]/.test(character)) return span(AFTER_SENTENCE_MS, random);
  if (/[,;:]/.test(character)) return span(AFTER_COMMA_MS, random);
  if (/\s/.test(character)) {
    const thought = random() < thoughtChance ? span(THOUGHT_MS, random) : 0;
    return span(AFTER_SPACE_MS, random) + thought;
  }
  const within = span(WITHIN_WORD_MS, random);
  return character === previous ? within * REPEAT_FACTOR : within;
}

const TYPING_FACTORS: Record<TypingPace, number> = {
  calm: CALM_TYPING_FACTOR,
  swift: SWIFT_TYPING_FACTOR,
  quick: QUICK_TYPING_FACTOR,
};

function typingFactor(pace: TypingPace | undefined): number {
  return pace ? TYPING_FACTORS[pace] : USUAL_TYPING_FACTOR;
}

function thoughtChance(pace: TypingPace | undefined): number {
  return pace === 'calm' ? CALM_THOUGHT_CHANCE : THOUGHT_CHANCE;
}

/**
 * The pause after a key at speed 1. The runner divides it by the run's speed
 * like every other wait, so every pace follows the speed the visitor picked.
 */
function pauseAfter(
  character: string,
  previous: string | undefined,
  random: () => number,
  pace: TypingPace | undefined
): number {
  return (
    brisk(character, previous, random, thoughtChance(pace)) * typingFactor(pace)
  );
}

function middle(range: { from: number; span: number }): number {
  return range.from + range.span / 2;
}

/**
 * About how long `text` takes to type at speed 1 at `pace`, without slips:
 * each pause at the middle of its range, thoughts by their chance. What the
 * chapter cards estimate with (`steps.ts`).
 */
export function expectedTypingMs(text: string, pace?: TypingPace): number {
  const characters = [...text];
  let total = 0;
  for (const [index, character] of characters.entries()) {
    let ms: number;
    if (character === '\n') ms = middle(AFTER_LINE_MS);
    else if (/[.!?]/.test(character)) ms = middle(AFTER_SENTENCE_MS);
    else if (/[,;:]/.test(character)) ms = middle(AFTER_COMMA_MS);
    else if (/\s/.test(character)) {
      ms = middle(AFTER_SPACE_MS) + thoughtChance(pace) * middle(THOUGHT_MS);
    } else {
      const within = middle(WITHIN_WORD_MS);
      ms =
        character === characters[index - 1] ? within * REPEAT_FACTOR : within;
    }
    total += ms * typingFactor(pace);
  }
  return total;
}

/**
 * Plans the keys for `text`: a rhythm of quick bursts inside words, short
 * pauses between them and longer ones after punctuation, and, when `slips`
 * are on and the text is long enough, an occasional wrong key in the middle
 * of a word. The calm pace is slower and thinks more often; only the usual
 * pace slips.
 * The `key` entries of the plan always spell `text` exactly.
 */
export function planTyping(text: string, options: TypingOptions): Keystroke[] {
  const { random, pace } = options;
  const layout = options.layout ?? 'qwertz';
  const characters = [...text];
  const canSlip =
    options.slips &&
    pace === undefined &&
    characters.length >= SHORTEST_TEXT_WITH_SLIPS;

  const plan: Keystroke[] = [];
  let slips = 0;
  let sinceSlip = CHARACTERS_BETWEEN_SLIPS;

  for (const [index, character] of characters.entries()) {
    const previous = characters[index - 1];
    const next = characters[index + 1];
    sinceSlip += 1;

    // Only in the middle of a word: its first and last letter, digits,
    // punctuation and spaces are never mistyped.
    const midWord =
      isLetter(character) &&
      isLetter(previous) &&
      isLetter(next) &&
      isLetter(characters[index - 2]);
    const due =
      canSlip &&
      midWord &&
      slips < MOST_SLIPS &&
      sinceSlip > CHARACTERS_BETWEEN_SLIPS;
    if (due && random() < 1 / CHARACTERS_PER_SLIP) {
      const wrong = neighbourKey(character, layout, random);
      if (wrong !== undefined && wrong !== character) {
        const carriesOn =
          isLetter(characters[index + 2]) && random() < CARRY_ON_CHANCE;
        plan.push({
          kind: 'slip',
          wrong,
          carried: carriesOn && next !== undefined ? next : '',
          keyMs: span(WITHIN_WORD_MS, random),
          noticeMs: span(NOTICE_MS, random),
          backspaceMs: span(BACKSPACE_MS, random),
        });
        slips += 1;
        sinceSlip = 0;
      }
    }

    plan.push({
      kind: 'key',
      character,
      afterMs: pauseAfter(character, previous, random, pace),
    });
  }
  return plan;
}

/** What a field holds after the plan was typed into `before`. */
export function typedText(plan: readonly Keystroke[], before = ''): string {
  let field = before;
  for (const stroke of plan) {
    if (stroke.kind === 'key') {
      field += stroke.character;
      continue;
    }
    const slipped = stroke.wrong + stroke.carried;
    field += slipped;
    field = field.slice(0, field.length - [...slipped].length);
  }
  return field;
}

/** How long the plan takes at speed 1. */
export function typingMs(plan: readonly Keystroke[]): number {
  let total = 0;
  for (const stroke of plan) {
    if (stroke.kind === 'key') {
      total += stroke.afterMs;
      continue;
    }
    const count = [...(stroke.wrong + stroke.carried)].length;
    total += count * stroke.keyMs + stroke.noticeMs;
    total += count * stroke.backspaceMs;
  }
  return total;
}

/** What the agent knows about the field it types into. */
export type FieldTraits = {
  /** An input's `type`. */
  type?: string;
  autocomplete?: string;
  /** Name, id and label, as far as the field has them. */
  name?: string;
  /** The field completes, filters or searches while text goes in. */
  completes: boolean;
};

const SECRET_TYPES = ['password', 'email', 'url', 'tel', 'number', 'search'];
const SECRET_WORDS = /pass|secret|token|pin|code|otp|key/i;

/**
 * Whether a wrong key may be played in this field: never where the text is
 * a secret or must match exactly at every keystroke (passwords, codes,
 * addresses, numbers), and never where the field reacts to every character
 * (a search or a picker would act on the wrong text).
 */
export function fieldTakesSlips(traits: FieldTraits): boolean {
  if (traits.completes) return false;
  if (traits.type && SECRET_TYPES.includes(traits.type.toLowerCase())) {
    return false;
  }
  const autocomplete = traits.autocomplete?.toLowerCase() ?? '';
  if (/password|one-time-code|cc-|email|tel|url/.test(autocomplete)) {
    return false;
  }
  return !SECRET_WORDS.test(traits.name ?? '');
}
