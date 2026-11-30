import Color from 'colorjs.io';
import { describe, expect, it } from 'vitest';
import { toOklch } from './color';
import {
  apcaContrast,
  checkContrast,
  contrastRatio,
  fixContrast,
  formatRatio,
} from './contrast';

describe('contrastRatio (WCAG 2.2)', () => {
  it('measures the known pairs', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBe(21);
    expect(contrastRatio('#ffffff', '#000000')).toBe(21);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.478, 3);
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.542, 3);
    expect(contrastRatio('#3a6ea5', '#3a6ea5')).toBe(1);
  });

  it('paints a translucent foreground over its background first', () => {
    expect(contrastRatio('#00000080', '#ffffff')).toBeCloseTo(
      contrastRatio('#7f7f7f', '#ffffff'),
      2
    );
  });

  it('accepts any CSS colour', () => {
    expect(contrastRatio('black', 'rgb(255 255 255)')).toBe(21);
    expect(contrastRatio('oklch(0 0 0)', 'hsl(0 0% 100%)')).toBe(21);
  });
});

describe('apcaContrast (APCA-W3 0.1.9)', () => {
  // The test values published with apca-w3 (text, background, Lc).
  const REFERENCE: [string, string, number][] = [
    ['#888', '#fff', 63.056469930209424],
    ['#fff', '#888', -68.54146436644962],
    ['#000', '#aaa', 58.146262578561334],
    ['#aaa', '#000', -56.24113336839742],
    ['#123', '#def', 91.66830811481631],
    ['#def', '#123', -93.06770049484275],
    ['#123', '#444', 8.32326136957393],
    ['#444', '#123', -7.526878460278154],
  ];

  it.each(REFERENCE)('Lc of %s on %s is %d', (text, background, lc) => {
    expect(apcaContrast(text, background)).toBeCloseTo(lc, 9);
  });

  it('matches colorjs.io for black and white', () => {
    expect(apcaContrast('#000', '#fff')).toBeCloseTo(106.04067321268862, 9);
    expect(apcaContrast('#fff', '#000')).toBeCloseTo(-107.88473318309848, 9);
    expect(apcaContrast('#5a5a5a', '#f4f4f4')).toBeCloseTo(
      Color.contrastAPCA('#f4f4f4', '#5a5a5a'),
      9
    );
  });

  it('is zero below the noise gate', () => {
    expect(apcaContrast('#777777', '#787878')).toBe(0);
  });
});

describe('checkContrast', () => {
  it('flags each WCAG level', () => {
    const result = checkContrast('#777777', '#ffffff');
    expect(result).toMatchObject({
      aaNormal: false,
      aaLarge: true,
      aaaNormal: false,
      aaaLarge: false,
      uiComponent: true,
    });
    expect(checkContrast('#595959', '#ffffff').aaaNormal).toBe(true);
  });

  it('reports a ratio the way checkers round it', () => {
    expect(formatRatio(4.4999)).toBe('4.49:1');
    expect(formatRatio(21)).toBe('21.00:1');
  });
});

describe('fixContrast', () => {
  it('moves lightness until the target is met and keeps the hue', () => {
    const fixed = fixContrast('#99ceeb', '#ffffff', { ratio: 4.5 });
    expect(fixed.met).toBe(true);
    expect(fixed.changed).toBe(true);
    expect(contrastRatio(fixed.color, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(fixed.color, '#ffffff')).toBeLessThan(4.6);
    expect(toOklch(fixed.color).h).toBeCloseTo(toOklch('#99ceeb').h, 0);
  });

  it('lightens on dark backgrounds', () => {
    const fixed = fixContrast('#192a6e', '#101114', { ratio: 3 });
    expect(fixed.met).toBe(true);
    expect(toOklch(fixed.color).l).toBeGreaterThan(toOklch('#192a6e').l);
    expect(contrastRatio(fixed.color, '#101114')).toBeGreaterThanOrEqual(3);
  });

  it('meets the target against every background', () => {
    const backgrounds = ['#f4f6f9', '#ffffff', '#e9edf3'];
    const fixed = fixContrast('#8a8f98', backgrounds, { ratio: 4.5 });
    for (const background of backgrounds) {
      expect(contrastRatio(fixed.color, background)).toBeGreaterThanOrEqual(
        4.5
      );
    }
  });

  it('solves an APCA target too', () => {
    const fixed = fixContrast('#7a8aa0', '#ffffff', { apca: 75 });
    expect(
      Math.abs(apcaContrast(fixed.color, '#ffffff'))
    ).toBeGreaterThanOrEqual(75);
  });

  it('leaves a passing colour alone', () => {
    expect(fixContrast('#1a1a1a', '#ffffff', { ratio: 7 })).toMatchObject({
      color: '#1a1a1a',
      changed: false,
      met: true,
    });
  });

  it('returns the stronger end when the target cannot be reached', () => {
    const fixed = fixContrast('#777777', '#777777', { ratio: 7 });
    expect(fixed.met).toBe(false);
    expect(fixed.color).toBe('#000000');
  });
});
