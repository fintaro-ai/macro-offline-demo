/** Text normal form and pattern matching shared by the prompt fields. */
import { describe, expect, it } from 'vitest';
import { holdsPattern, normalizeText, wordsOf } from './text';

describe('normalizeText', () => {
  it('lowers case, writes umlauts out and drops punctuation', () => {
    expect(normalizeText('  Posteingang   AUFRÄUMEN! ')).toBe(
      'posteingang aufraeumen'
    );
    expect(normalizeText('Übersicht')).toBe('uebersicht');
    expect(normalizeText('Straße')).toBe('strasse');
  });

  it('makes both spellings of an umlaut the same text', () => {
    expect(normalizeText('aufräumen')).toBe(normalizeText('aufraeumen'));
    expect(normalizeText('ÜBERSICHT')).toBe(normalizeText('uebersicht'));
  });

  it('drops other accents and keeps digits', () => {
    expect(normalizeText('Café 24')).toBe('cafe 24');
    expect(normalizeText('e-mail')).toBe('e mail');
  });

  it('turns blank text into nothing', () => {
    expect(normalizeText('  \t ')).toBe('');
    expect(wordsOf('?!')).toEqual([]);
  });
});

describe('holdsPattern', () => {
  const words = wordsOf('Clear the Inbox zero, Wochenplan');

  it('matches whole words, not parts of them', () => {
    expect(holdsPattern(words, 'inbox')).toBe(true);
    expect(holdsPattern(words, 'box')).toBe(false);
    expect(holdsPattern(wordsOf('monday'), 'day')).toBe(false);
  });

  it('matches a word start only where the pattern ends in a star', () => {
    expect(holdsPattern(words, 'woche*')).toBe(true);
    expect(holdsPattern(words, 'woche')).toBe(false);
  });

  it('matches several words in a row', () => {
    expect(holdsPattern(words, 'inbox zero')).toBe(true);
    expect(holdsPattern(words, 'clear inbox')).toBe(false);
  });
});
