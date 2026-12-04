import { afterEach, describe, expect, it } from 'vitest';
import { loadPreset } from '../presets';
import { ORIGINAL_THEME_IDS } from './app-theme';
import { bootBrand } from './boot';
import { writeBootSnapshot } from './persistence';

const storedTheme = (key: string): unknown =>
  JSON.parse(localStorage.getItem(key) ?? 'null');

afterEach(() => {
  localStorage.clear();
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
});
