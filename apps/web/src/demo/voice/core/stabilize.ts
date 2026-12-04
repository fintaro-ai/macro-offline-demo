/**
 * Stable partial text. The speech model re-reads the growing utterance, and
 * each pass may rewrite its last words as more audio arrives. A word counts
 * as stable once two consecutive passes agree on it and on everything before
 * it ("local agreement"); stable words are never taken back while the
 * utterance lasts, so the visitor sees text that grows instead of flickering.
 * The utterance's final text comes from one last pass over all of it.
 */

/** Compares words without case and punctuation: „Hallo,“ agrees with „hallo“. */
export function comparable(word: string): string {
  return word
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

export function words(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

/** How many leading words both lists share. */
export function agreement(left: string[], right: string[]): number {
  const limit = Math.min(left.length, right.length);
  let count = 0;
  while (count < limit) {
    const a = comparable(left[count] ?? '');
    const b = comparable(right[count] ?? '');
    // Words of punctuation only ("–") agree with each other.
    if (a !== b) break;
    count += 1;
  }
  return count;
}

export type StableText = { stable: string; unstable: string; text: string };

export type Stabilizer = {
  /** The next pass's text in, what to show out. */
  update(hypothesis: string): StableText;
  /** What `update` last returned. */
  current(): StableText;
  reset(): void;
};

export function createStabilizer(): Stabilizer {
  let committed: string[] = [];
  let previous: string[] = [];
  let shown: StableText = { stable: '', unstable: '', text: '' };

  return {
    update(hypothesis) {
      const next = words(hypothesis);
      // Words both passes share extend the stable part, but only where the
      // new pass still agrees with what is already committed.
      const agreedWithCommitted = agreement(committed, next);
      if (agreedWithCommitted === committed.length) {
        const agreed = agreement(previous, next);
        if (agreed > committed.length) committed = next.slice(0, agreed);
      }
      previous = next;

      // A pass that contradicts committed words keeps them and shows only
      // what it has beyond their count.
      const unstable = next.slice(committed.length);
      const stable = committed.join(' ');
      const rest = unstable.join(' ');
      shown = {
        stable,
        unstable: rest,
        text: [stable, rest].filter(Boolean).join(' '),
      };
      return shown;
    },
    current: () => shown,
    reset() {
      committed = [];
      previous = [];
      shown = { stable: '', unstable: '', text: '' };
    },
  };
}

/**
 * Text the model invents for silence, music and noise: subtitle credits,
 * sound descriptions in brackets, a lone thanks. Compared without case and
 * punctuation against the whole utterance.
 */
const INVENTED = new Set(
  [
    'untertitel der amara.org-community',
    'untertitel im auftrag des zdf für funk, 2017',
    'untertitel im auftrag des zdf, 2017',
    'untertitel im auftrag des zdf, 2020',
    'untertitelung des zdf, 2020',
    'untertitel von stephanie geiges',
    'copyright wdr 2021',
    'swr 2021',
    'vielen dank fürs zuschauen',
    'vielen dank für ihre aufmerksamkeit',
    'bis zum nächsten mal',
    'thanks for watching',
    'thank you for watching',
    'subtitles by the amara.org community',
    'you',
  ].map((line) => comparable(line))
);

/**
 * A pass's raw text as the visitor should see it: no bracketed sound
 * descriptions or music notes, single spaces, and nothing at all for the
 * lines the model is known to invent.
 */
export function cleanTranscript(raw: string): string {
  const text = raw
    .replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, ' ')
    .replace(/[♪♫]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!comparable(text)) return '';
  if (INVENTED.has(comparable(text))) return '';
  return text;
}

/**
 * Whether a pass ran away: the model sometimes repeats a phrase until its
 * token limit. Three or more repeats of the same run of words at the end.
 */
export function hasRunawayRepetition(text: string): boolean {
  const list = words(text).map(comparable);
  for (let size = 1; size <= 6; size++) {
    if (list.length < size * 4) continue;
    const tail = list.slice(-size).join(' ');
    let repeats = 1;
    while (
      repeats < 4 &&
      list
        .slice(-size * (repeats + 1), list.length - size * repeats)
        .join(' ') === tail
    ) {
      repeats += 1;
    }
    if (repeats >= 4) return true;
  }
  return false;
}
