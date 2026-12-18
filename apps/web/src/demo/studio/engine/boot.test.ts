import { afterEach, describe, expect, it } from 'vitest';
import { loadPreset } from '../presets';
import { ORIGINAL_THEME_IDS } from './app-theme';
import { bootBrand, isOutdatedPreset } from './boot';
import { writeBootSnapshot } from './persistence';

const storedTheme = (key: string): unknown =>
  JSON.parse(localStorage.getItem(key) ?? 'null');

afterEach(() => {
  localStorage.clear();
  history.replaceState(null, '', '/');
  document.getElementById('brand-kit-style')?.remove();
  delete document.documentElement.dataset.brandKit;
});

describe('bootBrand', () => {
  it('keeps Original Macro when nobody picked a kit', () => {
    bootBrand();
    expect(document.documentElement.dataset.brandKit).toBeUndefined();
    expect(document.getElementById('brand-kit-style')).toBeNull();
    expect(storedTheme('macro-light-mode-theme')).toBe(
      ORIGINAL_THEME_IDS.light
    );
    expect(storedTheme('macro-dark-mode-theme')).toBe(ORIGINAL_THEME_IDS.dark);
  });

  it('applies the kit picked in the Branding Studio', async () => {
    const kit = await loadPreset('kira-editorial');
    if (!kit) throw new Error('The bundled preset Kira A is missing.');
    writeBootSnapshot({ kind: 'kit', kit });
    bootBrand();
    expect(document.documentElement.dataset.brandKit).toBe('kira-editorial');
    expect(document.getElementById('brand-kit-style')).not.toBeNull();
  });

  it("gives Macro's default way to the kit unless the address names it", async () => {
    const kit = await loadPreset('kira-editorial');
    if (!kit) throw new Error('The bundled preset Kira A is missing.');
    writeBootSnapshot({ kind: 'kit', kit });
    localStorage.setItem(
      'macro-dark-mode-theme',
      JSON.stringify(ORIGINAL_THEME_IDS.dark)
    );
    bootBrand();
    expect(storedTheme('macro-dark-mode-theme')).toBe(
      'brand:kira-editorial:dark'
    );

    localStorage.setItem(
      'macro-dark-mode-theme',
      JSON.stringify(ORIGINAL_THEME_IDS.dark)
    );
    history.replaceState(null, '', '/?demo-dark-theme=macro-dark');
    bootBrand();
    expect(storedTheme('macro-dark-mode-theme')).toBe(ORIGINAL_THEME_IDS.dark);
  });

  it('does not paint a snapshot of an older revision of a preset', async () => {
    const kit = await loadPreset('kira');
    if (!kit)
      throw new Error('The bundled preset Kira Secure Suite is missing.');
    // As a visitor picked it before the kit changed: old name and colours.
    writeBootSnapshot({
      kind: 'kit',
      kit: {
        ...kit,
        appName: 'KIRA CoWork',
        updatedAt: '2026-12-06T00:00:00.000Z',
      },
    });
    expect(isOutdatedPreset({ id: 'kira', updatedAt: kit.updatedAt })).toBe(
      false
    );
    bootBrand();
    expect(document.documentElement.dataset.brandKit).toBeUndefined();
    expect(storedTheme('macro-dark-mode-theme')).toBe(ORIGINAL_THEME_IDS.dark);
  });

  it('keeps an edited preset and custom kits', () => {
    const edited = { id: 'kira', updatedAt: '2026-12-08T10:00:00.000Z' };
    expect(isOutdatedPreset(edited)).toBe(false);
    expect(isOutdatedPreset({ id: 'kit-7f3a', updatedAt: '2020-01-01' })).toBe(
      false
    );
  });
});
