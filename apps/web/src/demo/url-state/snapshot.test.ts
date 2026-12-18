import { DEFAULT_DARK_THEME, DEFAULT_LIGHT_THEME } from '@theme/constants';
import {
  setDarkModeTheme,
  setLightModeTheme,
  setThemeMode,
} from '@theme/signals/themeSignals';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { writeDemoMeta } from '../store/meta';
import { applyBrandBootParam } from '../studio/engine/brand-request';
import { formatPairs, serialize } from './params';
import { readLiveUrlState } from './snapshot';

/** The query the address would carry for what the page shows now. */
function address(): string {
  const { state, defaults } = readLiveUrlState();
  return formatPairs(serialize(state, defaults, 'address'));
}

beforeEach(() => {
  localStorage.clear();
  history.replaceState(null, '', '/');
  setThemeMode('system');
});
afterEach(() => {
  localStorage.clear();
  history.replaceState(null, '', '/');
  setThemeMode('system');
  setLightModeTheme(DEFAULT_LIGHT_THEME);
  setDarkModeTheme(DEFAULT_DARK_THEME);
  delete document.documentElement.dataset.brandKit;
});

describe('readLiveUrlState', () => {
  it('never adds the remembered demo tools to an address that does not name them', () => {
    localStorage.setItem('macro-demo-tools', '1');
    expect(address()).toBe('');
    history.replaceState(null, '', '/?demo-tools');
    expect(address()).toBe('demo-tools');
  });

  it('names nothing for the plain Original Macro page', () => {
    expect(address()).toBe('');
  });

  it('names nothing more than the kit for a branded page in its light default', () => {
    history.replaceState(null, '', '/?demo-brand=kira');
    applyBrandBootParam();
    setThemeMode('light');
    expect(address()).toBe('demo-brand=kira');
  });

  it('writes system for a branded page, which opens light by default', () => {
    history.replaceState(null, '', '/?demo-brand=kira');
    applyBrandBootParam();
    setThemeMode('system');
    expect(address()).toBe('demo-brand=kira&demo-theme=system');
  });

  it("writes Macro's theme picked by hand in a painted kit, not the kit's own", () => {
    history.replaceState(null, '', '/?demo-brand=kira');
    applyBrandBootParam();
    setThemeMode('light');
    document.documentElement.dataset.brandKit = 'kira';
    setLightModeTheme('brand:kira:light');
    setDarkModeTheme('brand:kira:dark');
    expect(address()).toBe('demo-brand=kira');
    setDarkModeTheme(DEFAULT_DARK_THEME);
    expect(address()).toBe('demo-brand=kira&demo-dark-theme=macro-dark');
  });

  it("keeps Macro's themes as defaults while a kit waits for the studio", () => {
    history.replaceState(null, '', '/?demo-brand=kira');
    applyBrandBootParam();
    setThemeMode('light');
    expect(address()).toBe('demo-brand=kira');
  });

  it('writes a colour mode Original Macro does not open with', () => {
    setThemeMode('dark');
    expect(address()).toBe('demo-theme=dark');
  });

  it('carries a chosen language, and none that follows the browser', () => {
    writeDemoMeta({ locale: 'de', language: 'de' });
    expect(address()).toBe('demo-locale=de');
    writeDemoMeta({ locale: 'de' });
    expect(address()).toBe('');
  });
});
