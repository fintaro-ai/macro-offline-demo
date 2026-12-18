import { afterEach, describe, expect, it } from 'vitest';
import {
  applyBrandedThemeDefault,
  BRAND_LIGHT_DEFAULT_KEY,
  THEME_MODE_KEY,
} from './brand-defaults';
import { applyThemeBootParam, themeRequest } from './theme-request';

function visit(search: string): void {
  history.replaceState(null, '', `/demo/${search}#/onboarding`);
}

afterEach(() => {
  localStorage.clear();
  visit('');
});

describe('themeRequest', () => {
  it('reads the modes in English and German', () => {
    expect(themeRequest('light')).toBe('light');
    expect(themeRequest(' Hell ')).toBe('light');
    expect(themeRequest('DARK')).toBe('dark');
    expect(themeRequest('dunkel')).toBe('dark');
    expect(themeRequest('system')).toBe('system');
    expect(themeRequest('auto')).toBe('system');
  });

  it('reads nothing else', () => {
    expect(themeRequest('')).toBeUndefined();
    expect(themeRequest(null)).toBeUndefined();
    expect(themeRequest('sepia')).toBeUndefined();
  });
});

describe('applyThemeBootParam', () => {
  it('stores the mode as the theme feature does and keeps the parameter', () => {
    visit('?demo-tools&demo-theme=dark');
    applyThemeBootParam();

    expect(localStorage.getItem(THEME_MODE_KEY)).toBe(JSON.stringify('dark'));
    expect([...new URLSearchParams(location.search).keys()]).toEqual([
      'demo-tools',
      'demo-theme',
    ]);
    expect(location.hash).toBe('#/onboarding');
  });

  it('wins over the light a branded boot would choose', () => {
    visit('?demo-theme=dark');
    applyThemeBootParam();
    applyBrandedThemeDefault(true);

    expect(localStorage.getItem(THEME_MODE_KEY)).toBe(JSON.stringify('dark'));
    expect(localStorage.getItem(BRAND_LIGHT_DEFAULT_KEY)).toBeNull();
  });

  it('is kept by an Original Macro boot as the visitor’s own choice', () => {
    localStorage.setItem(BRAND_LIGHT_DEFAULT_KEY, '1');
    visit('?demo-theme=light');
    applyThemeBootParam();
    applyBrandedThemeDefault(false);

    expect(localStorage.getItem(THEME_MODE_KEY)).toBe(JSON.stringify('light'));
  });

  it('ignores a value it cannot read and keeps the mode chosen before', () => {
    localStorage.setItem(THEME_MODE_KEY, JSON.stringify('light'));
    visit('?demo-theme=sepia');
    applyThemeBootParam();

    expect(location.search).toBe('?demo-theme=sepia');
    expect(localStorage.getItem(THEME_MODE_KEY)).toBe(JSON.stringify('light'));
  });

  it('leaves a link without it alone', () => {
    visit('?demo-tools');
    applyThemeBootParam();

    expect(location.search).toBe('?demo-tools');
    expect(localStorage.getItem(THEME_MODE_KEY)).toBeNull();
  });
});
