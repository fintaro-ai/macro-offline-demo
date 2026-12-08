import { describe, expect, it } from 'vitest';
import {
  EMPTY_MANIFEST,
  type GalleryShot,
  mergeGalleryManifests,
  parseGalleryManifest,
  shotFileName,
  shotFor,
} from './manifest';

const SHOT: GalleryShot = {
  card: 'kits-warmthunder-kira-light',
  device: 'desktop',
  locale: 'de',
  file: 'kits-warmthunder-kira-light.desktop.de.webp',
  width: 720,
  height: 450,
};

describe('gallery manifest', () => {
  it('names a shot by card, device and language', () => {
    expect(shotFileName('kits-macro-macro-dark', 'phone', 'en', 'png')).toBe(
      'kits-macro-macro-dark.phone.en.png'
    );
  });

  it('keeps usable shots and drops the rest', () => {
    const manifest = parseGalleryManifest({
      version: 1,
      generatedAt: '2026-12-08T10:00:00.000Z',
      shots: [
        SHOT,
        { ...SHOT, file: '../escape.webp' },
        { ...SHOT, file: 'https://elsewhere.test/a.webp' },
        { ...SHOT, file: 'shot.svg' },
        { ...SHOT, device: 'watch' },
        { ...SHOT, width: 0 },
        'nonsense',
      ],
    });
    expect(manifest.shots).toEqual([SHOT]);
    expect(manifest.generatedAt).toBe('2026-12-08T10:00:00.000Z');
  });

  it('reads anything else as empty', () => {
    expect(parseGalleryManifest(undefined)).toEqual(EMPTY_MANIFEST);
    expect(parseGalleryManifest({ version: 2, shots: [SHOT] })).toEqual(
      EMPTY_MANIFEST
    );
    expect(parseGalleryManifest({ version: 1 }).shots).toEqual([]);
  });

  it("prefers the viewer's language and falls back to another", () => {
    const english = { ...SHOT, locale: 'en', file: 'a.desktop.en.webp' };
    const manifest = { version: 1, shots: [english, SHOT] };
    expect(shotFor(manifest, SHOT.card, 'desktop', 'de')).toBe(SHOT);
    expect(shotFor(manifest, SHOT.card, 'desktop', 'en')).toBe(english);
    expect(shotFor(manifest, SHOT.card, 'desktop', 'fr')).toBe(english);
    expect(shotFor(manifest, SHOT.card, 'phone', 'de')).toBeUndefined();
    expect(shotFor(manifest, 'other', 'desktop', 'de')).toBeUndefined();
  });

  it('replaces shots of a new run and drops cards that are gone', () => {
    const old = { ...SHOT, width: 640 };
    const gone = { ...SHOT, card: 'removed-card', file: 'removed.webp' };
    const phone = { ...SHOT, device: 'phone' as const, file: 'p.webp' };
    const merged = mergeGalleryManifests(
      { version: 1, shots: [old, gone, phone] },
      [SHOT],
      new Set([SHOT.card]),
      'now'
    );
    expect(merged.generatedAt).toBe('now');
    expect(merged.shots).toEqual([SHOT, phone]);
  });
});
