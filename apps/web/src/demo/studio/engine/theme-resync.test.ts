import {
  DEFAULT_DARK_THEME,
  DEFAULT_LIGHT_THEME,
  DEFAULT_THEMES,
} from '@theme/constants';
import {
  darkModeTheme,
  lightModeTheme,
  setDarkModeTheme,
  setThemeMode,
  themeMode,
  userThemes,
} from '@theme/signals/themeSignals';
import { resolveActiveThemeId } from '@theme/utils/themeUtils';
import { afterEach, describe, expect, it } from 'vitest';
import { THEME_MODE_KEY } from './brand-defaults';
import { applyThemeBootParam } from './theme-request';
import { resyncThemeSignals } from './theme-resync';

const KIT_DARK = {
  ...DEFAULT_THEMES.find((theme) => theme.mode === 'dark'),
  id: 'brand:kit:dark',
  name: 'Kit · Dark',
};

afterEach(() => {
  localStorage.clear();
  resyncThemeSignals();
  history.replaceState(null, '', '/demo/');
});

describe('resyncThemeSignals', () => {
  it('applies a link mode written after the theme module read storage', () => {
    // The theme module is imported above, so it read storage first, as in a
    // production build where shared startup chunks run before the installer.
    expect(themeMode()).toBe('system');
    history.replaceState(null, '', '/demo/?demo-theme=dark');
    applyThemeBootParam();
    localStorage.setItem('macro-user-themes', JSON.stringify([KIT_DARK]));
    localStorage.setItem(
      'macro-dark-mode-theme',
      JSON.stringify('brand:kit:dark')
    );

    resyncThemeSignals();

    expect(themeMode()).toBe('dark');
    expect(darkModeTheme()).toBe('brand:kit:dark');
    expect(userThemes().map((theme) => theme.id)).toEqual(['brand:kit:dark']);
    expect(resolveActiveThemeId()).toBe('brand:kit:dark');
  });

  it('puts wiped keys back to their defaults without writing them', () => {
    setThemeMode('dark');
    setDarkModeTheme('brand:kit:dark');
    localStorage.clear();

    resyncThemeSignals();

    expect(themeMode()).toBe('system');
    expect(darkModeTheme()).toBe(DEFAULT_DARK_THEME);
    expect(lightModeTheme()).toBe(DEFAULT_LIGHT_THEME);
    expect(localStorage.getItem(THEME_MODE_KEY)).toBeNull();
    expect(localStorage.getItem('macro-dark-mode-theme')).toBeNull();
    expect(localStorage.getItem('macro-user-themes')).toBeNull();
  });
});
