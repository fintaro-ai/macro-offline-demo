import { describe, expect, it } from 'vitest';
import { completeKit } from './derive';
import {
  fontFamilyValue,
  fontPreviewStyleSheet,
  kitModeVars,
  kitStyleSheet,
} from './kit-style';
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

describe('font previews over Original Macro', () => {
  const lora = { family: 'Lora', source: 'bundled' as const };

  it('set only the previewed role', () => {
    const body = fontPreviewStyleSheet('body', lora);
    expect(body).toContain('--font-sans: ');
    expect(body).toContain('--brand-font-body: ');
    expect(body).not.toContain('--brand-font-heading');
    expect(body).not.toContain('--font-mono');
    expect(body).not.toContain('--brand-radius');

    const mono = fontPreviewStyleSheet('mono', {
      family: 'JetBrains Mono',
      source: 'bundled',
    });
    expect(mono).toContain('--font-mono: ');
    expect(mono).not.toContain('--font-sans');
  });

  it('give headings the heading family', () => {
    const heading = fontPreviewStyleSheet('heading', lora);
    expect(heading).toContain('--brand-font-heading: ');
    expect(heading).toContain(
      ':is(h1, h2, h3) {\n  font-family: var(--brand-font-heading);'
    );
    expect(heading).not.toContain('--font-sans');
  });

  it('name a catalog family by its registered name', () => {
    expect(
      fontPreviewStyleSheet('body', {
        family: 'Gentium Book Plus',
        source: 'uploaded',
        fileIds: [],
        fallback: 'serif',
      })
    ).toContain('--font-sans: "Gentium Book Plus", serif;');
  });
});

describe('font values from an edited or linked kit', () => {
  it('keep a family inside its CSS string', () => {
    const value = fontFamilyValue({
      family: 'Evil"; } body { display: none } x {\n',
      source: 'system',
      fallback: 'serif',
    });
    expect(value).toBe('"Evil; } body { display: none } x {", serif');
  });

  it('replace a fallback that is more than family names', () => {
    for (const fallback of [
      'serif; } body { background: url(https://example.test/t.png) }',
      'serif</style><script>alert(1)</script>',
    ]) {
      const value = fontFamilyValue({
        family: 'Own',
        source: 'system',
        fallback,
      });
      expect(value).not.toContain('url(');
      expect(value).not.toContain('<');
      expect(value).not.toContain(';');
    }
    expect(
      fontFamilyValue({
        family: 'Own',
        source: 'system',
        fallback: 'ui-serif, Georgia, "Times New Roman", serif',
      })
    ).toBe('"Own", ui-serif, Georgia, "Times New Roman", serif');
  });
});
