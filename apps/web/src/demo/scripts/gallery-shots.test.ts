import { describe, expect, it } from 'vitest';
import { GALLERY_CARDS } from '../gallery/cards';
import { pickCards, shotUrl } from './gallery-shots';

describe('gallery-shots', () => {
  it('shoots the card’s own link, without simulated delays', () => {
    const card = GALLERY_CARDS.find(
      (entry) => entry.id === 'kits-warmthunder-tabs-macro-dark'
    );
    if (!card) throw new Error('card missing');
    const url = new URL(shotUrl('http://localhost:3006/app/', card, 'en'));
    expect(`${url.origin}${url.pathname}`).toBe('http://localhost:3006/app/');
    expect(url.searchParams.get('demo-ui')).toBe('warmthunder-tabs');
    expect(url.searchParams.get('demo-theme')).toBe('dark');
    expect(url.searchParams.get('demo-locale')).toBe('en');
    expect(url.searchParams.has('demo-fast')).toBe(true);
    expect(url.href).not.toContain('demo-fast=');
  });

  it('picks cards by id, by section, or all', () => {
    expect(pickCards(undefined, undefined)).toHaveLength(GALLERY_CARDS.length);
    expect(
      pickCards(undefined, ['logo']).every((card) => card.section === 'logo')
    ).toBe(true);
    expect(
      pickCards(['logo-classic-kira-dark'], ['kits']).map((card) => card.id)
    ).toEqual(['logo-classic-kira-dark']);
    expect(() => pickCards(['no-such-card'], undefined)).toThrow(
      /no-such-card/
    );
  });
});
