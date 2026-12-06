import { describe, expect, it } from 'vitest';
import { completeKit } from './derive';
import { kitModeVars, kitStyleSheet } from './kit-style';
import type { BrandKit } from './types';

function kit(primaryButton: BrandKit['shape']['primaryButton']): BrandKit {
  return completeKit({
    schema: 'macro-demo-brandkit/1',
    id: 'button-test',
    name: 'Button test',
    appName: 'Button test',
    status: 'custom',
    logos: {},
    colors: { primary: '#272f3c', accent: '#ffae00' },
    typography: {
      heading: { family: 'Inter Variable', source: 'bundled' },
      body: { family: 'Inter Variable', source: 'bundled' },
      mono: { family: 'Roboto Mono', source: 'bundled' },
    },
    shape: { radius: 8, density: 'default', primaryButton },
    createdAt: '2026-12-06T00:00:00.000Z',
    updatedAt: '2026-12-06T00:00:00.000Z',
  });
}

describe('primary buttons', () => {
  it('keep the app neutral buttons by default', () => {
    expect(kitModeVars(kit(undefined), 'light')).not.toHaveProperty(
      '--button-primary-bg'
    );
  });

  it('fill with the lead colour for brand buttons', () => {
    const brand = kit('brand');
    const vars = kitModeVars(brand, 'light');
    expect(vars['--button-primary-bg']).toBe(brand.themes.light.primary);
    expect(vars['--button-primary-ink']).toBe(brand.themes.light.onPrimary);
  });

  it('fill with the accent and its ink for accent buttons', () => {
    const accent = kit('accent');
    for (const mode of ['light', 'dark'] as const) {
      const theme = accent.themes[mode];
      const vars = kitModeVars(accent, mode);
      expect(vars['--button-primary-bg']).toBe(theme.accent);
      expect(vars['--button-primary-ink']).toBe(theme.onAccent);
    }
    expect(kitStyleSheet(accent)).toContain(
      `background-color: ${accent.themes.light.accent};\n  color: ${accent.themes.light.onAccent};`
    );
  });
});
