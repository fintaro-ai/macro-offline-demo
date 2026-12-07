import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bundledFontFaceCss } from './font-faces';
import {
  ALL_BUNDLED_FONTS,
  BUNDLED_FONTS,
  findBundledFont,
  getBundledFont,
} from './index';
import { LIBRARY_FONTS } from './library';
import { LIBRARY_FAMILIES } from './library-list';
import type { BundledFont } from './types';

const FONTS_DIR = resolve(__dirname);

function dirOf(font: BundledFont): string {
  return font.tier === 'library'
    ? resolve(FONTS_DIR, 'library', font.id)
    : resolve(FONTS_DIR, font.id);
}

describe('bundled fonts', () => {
  it('ships every listed woff2 and licence', () => {
    for (const font of ALL_BUNDLED_FONTS) {
      expect(existsSync(resolve(dirOf(font), font.license.file)), font.id).toBe(
        true
      );
      for (const file of font.files) {
        const bytes = readFileSync(resolve(dirOf(font), file.file));
        expect(bytes.subarray(0, 4).toString('latin1'), file.file).toBe('wOF2');
      }
    }
  });

  it('ships a large open-source library in every category, latin at least', () => {
    expect(LIBRARY_FONTS.length).toBeGreaterThanOrEqual(150);
    for (const category of Object.keys(LIBRARY_FAMILIES)) {
      expect(
        LIBRARY_FONTS.filter((font) => font.category === category).length,
        category
      ).toBeGreaterThan(10);
    }
    const ids = new Set(BUNDLED_FONTS.map((font) => font.id));
    for (const font of LIBRARY_FONTS) {
      expect(ids.has(font.id), font.id).toBe(false);
      ids.add(font.id);
      expect(['OFL-1.1', 'Apache-2.0']).toContain(font.license.spdx);
      expect(font.source, font.id).toMatch(/^@fontsource(-variable)?\/.+@\d/);
      expect(
        font.files.some((file) => file.subset === 'latin'),
        font.id
      ).toBe(true);
    }
  });

  it('finds library families by id and name', () => {
    expect(getBundledFont('eb-garamond')?.tier).toBe('library');
    expect(findBundledFont('EB Garamond')?.id).toBe('eb-garamond');
    expect(findBundledFont('Inter')?.tier).toBeUndefined();
  });

  it('covers latin and latin-ext for every family it ships files for', () => {
    for (const font of BUNDLED_FONTS.filter(
      (entry) => entry.provider === 'studio'
    )) {
      // Library families ship latin only unless built with --latin-ext.
      const subsets = new Set(font.files.map((file) => file.subset));
      expect([...subsets].sort(), font.id).toEqual(['latin', 'latin-ext']);
    }
  });

  it('finds a family under the names sites use for it', () => {
    expect(findBundledFont('Inter Variable')?.id).toBe('inter');
    expect(findBundledFont('"Plus Jakarta Sans"')?.id).toBe(
      'plus-jakarta-sans'
    );
    expect(findBundledFont('__Plus_Jakarta_Sans_1a2b3c')?.id).toBe(
      'plus-jakarta-sans'
    );
    expect(findBundledFont('Source Sans Pro')?.id).toBe('source-sans-3');
    expect(findBundledFont('roboto slab')?.id).toBe('roboto-slab');
    expect(findBundledFont('Comic Sans MS')).toBeUndefined();
  });

  it('registers studio files as @font-face rules and leaves app faces alone', () => {
    const jakarta = getBundledFont('plus-jakarta-sans');
    const inter = getBundledFont('inter');
    if (!jakarta || !inter) throw new Error('registry lacks its defaults');

    const css = bundledFontFaceCss(jakarta);
    expect(css.match(/@font-face/g)).toHaveLength(jakarta.files.length);
    expect(css).toContain('font-family: "Plus Jakarta Sans"');
    expect(css).toContain('unicode-range: U+0000-00FF');
    expect(css).toMatch(/src: url\("[^"]+\.woff2[^"]*"\) format\("woff2"\)/);
    expect(bundledFontFaceCss(inter)).toBe('');
  });
});
