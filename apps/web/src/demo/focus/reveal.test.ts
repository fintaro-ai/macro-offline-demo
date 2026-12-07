import { describe, expect, it } from 'vitest';
import { createRevealBook } from './reveal';

describe('createRevealBook', () => {
  it('starts with every part hidden', () => {
    const book = createRevealBook();
    expect(book.revealed()).toEqual([]);
    expect(book.hidden()).toEqual([
      'rail',
      'sidebar',
      'header',
      'dock',
      'panes',
    ]);
    expect(book.token()).toBe('');
  });

  it('shows a part once and says when it was new', () => {
    const book = createRevealBook();
    expect(book.reveal('header')).toBe(true);
    expect(book.reveal('header')).toBe(false);
    expect(book.isRevealed('header')).toBe(true);
    expect(book.isRevealed('rail')).toBe(false);
  });

  it('lists shown parts in a fixed order, whatever order they came in', () => {
    const book = createRevealBook();
    book.reveal('dock');
    book.reveal('rail');
    expect(book.token()).toBe('rail dock');
    expect(book.hidden()).toEqual(['sidebar', 'header', 'panes']);
  });

  it('shows everything at once, and says whether anything was hidden', () => {
    const book = createRevealBook(['rail']);
    expect(book.revealAll()).toBe(true);
    expect(book.hidden()).toEqual([]);
    expect(book.revealAll()).toBe(false);
  });

  it('hides everything again on reset', () => {
    const book = createRevealBook(['rail', 'header']);
    book.reset();
    expect(book.revealed()).toEqual([]);
  });
});
