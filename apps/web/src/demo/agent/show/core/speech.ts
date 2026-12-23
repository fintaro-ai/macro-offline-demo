/**
 * What the figure says, and how far it has got: how long a line takes, which
 * words have been said, and how wide the mouth is open. Pure. A recorded
 * voice brings its own times (`../recording.ts`); without one a line takes
 * as long as a calm speaker needs for it.
 */

/** A recorded line: its length, and its loudness (0 to 1) every `stepMs`. */
export type VoiceTrack = {
  ms: number;
  levels?: readonly number[];
  stepMs?: number;
};

/** A word of a line; the strong ones stand out in the bubble. */
export type LineWord = { text: string; strong: boolean };

/** What a script puts around the words that matter: `*drei Fragen*`. */
const STRONG_MARK = /\*/g;

/** The line as it is said, without its marks. */
export function plainLine(text: string): string {
  return text.replace(STRONG_MARK, '');
}

export function lineWords(text: string): LineWord[] {
  let strong = false;
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const marks = (word.match(STRONG_MARK) ?? []).length;
      const within = strong || marks > 0;
      if (marks % 2 === 1) strong = !strong;
      return { text: plainLine(word), strong: within };
    });
}

const BREATH_MS = 380;
const CHARACTER_MS = 61;
const SENTENCE_MS = 190;
const SHORTEST_MS = 1200;

const OPEN = /[aäàáeéèoöuüiy]/i;
const ROUND = /[bmpfvw]/i;
const PAUSE = /[.,:;!?…–]/;

export function speechMs(text: string): number {
  const said = text.trim();
  const stops = (said.match(/[.!?:…]/g) ?? []).length;
  return Math.max(
    BREATH_MS +
      said.length * CHARACTER_MS +
      Math.max(stops - 1, 0) * SENTENCE_MS,
    SHORTEST_MS
  );
}

/** How many of the line's words have been begun after `ms`. */
export function wordsBegun(
  words: readonly string[],
  ms: number,
  lineMs: number
): number {
  if (ms >= lineMs) return words.length;
  const total = words.reduce((sum, word) => sum + word.length + 1, 0);
  const at = (Math.max(ms, 0) / Math.max(lineMs, 1)) * total;
  let passed = 0;
  let begun = 0;
  for (const word of words) {
    if (passed > at) break;
    begun += 1;
    passed += word.length + 1;
  }
  return ms <= 0 ? 0 : begun;
}

/** How wide the mouth is open, from 0 to 1, `ms` into the line. */
export function mouthAt(
  text: string,
  ms: number,
  lineMs: number,
  track?: VoiceTrack
): number {
  if (ms <= 0 || ms >= lineMs) return 0;
  const { levels, stepMs = 40 } = track ?? {};
  if (levels?.length) return levels[Math.floor(ms / stepMs)] ?? 0;

  const character = text[Math.floor((ms / lineMs) * text.length)] ?? ' ';
  if (PAUSE.test(character)) return 0;
  if (ROUND.test(character)) return 0.12;
  const beat = 0.5 + 0.5 * Math.sin(ms / 47);
  return (OPEN.test(character) ? 0.72 : 0.34) * (0.55 + 0.45 * beat);
}
