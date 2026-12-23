import { describe, expect, it } from 'vitest';
import { lineWords, mouthAt, plainLine, speechMs, wordsBegun } from './speech';

const LINE = 'Drei Fragen, eine Antwort. Eine davon entscheidest du.';
const WORDS = LINE.split(' ');

describe('speechMs', () => {
  it('gives a longer line more time, and a word a moment', () => {
    expect(speechMs('Ja.')).toBeGreaterThanOrEqual(1200);
    expect(speechMs(LINE)).toBeGreaterThan(speechMs('Drei Fragen.'));
  });
});

describe('the words that matter', () => {
  it('stand out in the bubble and are said without their marks', () => {
    const line = 'Oben steht die *Rösterei*, mit *drei Fragen*.';
    expect(plainLine(line)).toBe('Oben steht die Rösterei, mit drei Fragen.');
    const strong = lineWords(line)
      .filter((word) => word.strong)
      .map((word) => word.text);
    expect(strong).toEqual(['Rösterei,', 'drei', 'Fragen.']);
  });

  it('are none in a plain line', () => {
    expect(lineWords(LINE).some((word) => word.strong)).toBe(false);
    expect(lineWords(LINE)).toHaveLength(WORDS.length);
  });
});

describe('wordsBegun', () => {
  it('begins with the first word and has them all at the end', () => {
    expect(wordsBegun(WORDS, 0, 4000)).toBe(0);
    expect(wordsBegun(WORDS, 1, 4000)).toBe(1);
    expect(wordsBegun(WORDS, 4000, 4000)).toBe(WORDS.length);
  });

  it('never takes a word back', () => {
    let begun = 0;
    for (let ms = 0; ms <= 4000; ms += 50) {
      const now = wordsBegun(WORDS, ms, 4000);
      expect(now).toBeGreaterThanOrEqual(begun);
      begun = now;
    }
  });
});

describe('mouthAt', () => {
  it('is shut before and after the line', () => {
    expect(mouthAt(LINE, 0, 4000)).toBe(0);
    expect(mouthAt(LINE, 4000, 4000)).toBe(0);
  });

  it('follows a recorded voice where there is one', () => {
    const track = { ms: 200, levels: [0.1, 0.9, 0.3], stepMs: 40 };
    expect(mouthAt(LINE, 45, 200, track)).toBe(0.9);
    expect(mouthAt(LINE, 190, 200, track)).toBe(0);
  });

  it('moves while a line without a recording is said', () => {
    const open = Array.from({ length: 40 }, (_, at) =>
      mouthAt(LINE, 50 + at * 90, 4000)
    );
    expect(Math.max(...open)).toBeGreaterThan(0.4);
    expect(Math.min(...open)).toBeLessThan(0.15);
  });
});
