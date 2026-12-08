import { describe, expect, it } from 'vitest';
import { GALLERY_CARDS } from '../gallery/cards';
import { DRIVE_FAVORITES } from '../seed/storage-drive-projects/favorites';
import {
  overviewShotUrl,
  pickCards,
  SHOT_CARDS,
  shotUrl,
} from './gallery-shots';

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

  it('opens overview cards from the plain demo with its tools', () => {
    const url = new URL(overviewShotUrl('http://localhost:3006/app/', 'de'));
    expect(url.searchParams.get('demo-ui')).toBe('macro');
    expect(url.searchParams.get('demo-theme')).toBe('light');
    expect(url.searchParams.has('demo-tools')).toBe(true);
    expect(url.searchParams.has('demo-clean')).toBe(false);
    expect(url.searchParams.has('demo-fast')).toBe(true);
    expect(url.href).not.toContain('demo-fast=');
  });

  it('shoots every look and every app card of the overview', () => {
    for (const look of GALLERY_CARDS) {
      expect(SHOT_CARDS.some((card) => card.id === look.id)).toBe(true);
    }
    for (const favorite of DRIVE_FAVORITES) {
      expect(
        SHOT_CARDS.some((card) => card.id === `file-${favorite.kind}`)
      ).toBe(true);
    }
    expect(SHOT_CARDS.some((card) => card.id === 'feature-booking')).toBe(true);
  });

  it('picks cards by id, by section, or all', () => {
    expect(pickCards(undefined, undefined)).toHaveLength(SHOT_CARDS.length);
    const logos = pickCards(undefined, ['logo']);
    expect(logos.length).toBeGreaterThan(0);
    expect(
      logos.every((card) => 'look' in card && card.look.section === 'logo')
    ).toBe(true);
    const files = pickCards(undefined, ['files']);
    expect(files).toHaveLength(DRIVE_FAVORITES.length);
    expect(
      pickCards(['logo-classic-kira-dark'], ['kits']).map((card) => card.id)
    ).toEqual(['logo-classic-kira-dark']);
    expect(() => pickCards(['no-such-card'], undefined)).toThrow(
      /no-such-card/
    );
  });
});
