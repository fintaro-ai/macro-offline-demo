import { describe, expect, it } from 'vitest';
import { toOklch } from './color';
import { cvdFilterValues, simulateCvd } from './cvd';
import {
  harmony,
  semanticColors,
  shades,
  tintedNeutral,
  tints,
} from './palette';

function hueDistance(a: number, b: number): number {
  const delta = Math.abs(a - b) % 360;
  return delta > 180 ? 360 - delta : delta;
}

describe('harmony', () => {
  const base = '#4360b4';
  const baseHue = toOklch(base).h;

  it('rotates the OKLCH hue for each relationship', () => {
    const [same, complement] = harmony(base, 'complementary');
    expect(same).toBe(base);
    expect(
      hueDistance(toOklch(complement ?? '').h, baseHue + 180)
    ).toBeLessThan(2);

    const analogous = harmony(base, 'analogous')
      .slice(1)
      .map((color) => toOklch(color).h);
    expect(analogous.map((hue) => hueDistance(hue, baseHue))).toEqual([
      expect.closeTo(30, 0),
      expect.closeTo(30, 0),
    ]);

    expect(harmony(base, 'triadic')).toHaveLength(3);
    expect(harmony(base, 'split-complementary')).toHaveLength(3);
    expect(harmony(base, 'tetradic')).toHaveLength(4);
  });

  it('keeps lightness', () => {
    for (const color of harmony(base, 'triadic')) {
      expect(toOklch(color).l).toBeCloseTo(toOklch(base).l, 2);
    }
  });
});

describe('tints and shades', () => {
  it('move steadily toward white and black', () => {
    const base = toOklch('#c2410c').l;
    const lighter = tints('#c2410c', 4).map((color) => toOklch(color).l);
    const darker = shades('#c2410c', 4).map((color) => toOklch(color).l);
    expect(lighter).toHaveLength(4);
    expect([base, ...lighter]).toEqual(
      [...[base, ...lighter]].sort((a, b) => a - b)
    );
    expect([base, ...darker]).toEqual(
      [...[base, ...darker]].sort((a, b) => b - a)
    );
  });
});

describe('semanticColors', () => {
  it('keeps recognisable status hues and lifts them for dark themes', () => {
    const light = semanticColors('#192a6e');
    const dark = semanticColors('#192a6e', 'dark');
    expect(hueDistance(toOklch(light.success).h, 150)).toBeLessThan(6);
    expect(hueDistance(toOklch(light.warning).h, 70)).toBeLessThan(6);
    expect(hueDistance(toOklch(light.danger).h, 25)).toBeLessThan(6);
    expect(toOklch(dark.danger).l).toBeGreaterThan(toOklch(light.danger).l);
  });
});

describe('tintedNeutral', () => {
  it('is a grey carrying the brand hue', () => {
    const neutral = toOklch(tintedNeutral('#e6007e'));
    expect(neutral.c).toBeLessThanOrEqual(0.02);
    expect(neutral.c).toBeGreaterThan(0);
    expect(hueDistance(neutral.h, toOklch('#e6007e').h)).toBeLessThan(3);
  });
});

describe('colour vision simulation', () => {
  it('keeps white and black and greys out colour without cones', () => {
    for (const kind of [
      'protanopia',
      'deuteranopia',
      'tritanopia',
      'achromatopsia',
    ] as const) {
      expect(simulateCvd('#ffffff', kind)).toBe('#ffffff');
      expect(simulateCvd('#000000', kind)).toBe('#000000');
    }
    expect(toOklch(simulateCvd('#e6007e', 'achromatopsia')).c).toBe(0);
  });

  it('confuses red and green for protanopia and deuteranopia', () => {
    const distance = (a: string, b: string) =>
      Math.abs(toOklch(a).h - toOklch(b).h);
    expect(
      distance(
        simulateCvd('#d62728', 'deuteranopia'),
        simulateCvd('#2ca02c', 'deuteranopia')
      )
    ).toBeLessThan(distance('#d62728', '#2ca02c'));
  });

  it('writes a 4×5 colour matrix for the SVG filter', () => {
    expect(cvdFilterValues('protanopia').split(' ')).toHaveLength(20);
    expect(
      cvdFilterValues('achromatopsia').startsWith('0.2126 0.7152 0.0722 0 0')
    ).toBe(true);
  });
});
