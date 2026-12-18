import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { writeDemoMeta } from '../../store/meta';
import {
  applyBrandedLanguageDefault,
  applyBrandedThemeDefault,
  BRAND_LIGHT_DEFAULT_KEY,
  bootOpensBranded,
  pickedKitAppearance,
  pickedKitLanguageOfferDue,
  THEME_MODE_KEY,
} from './brand-defaults';
import { completeKit } from './derive';
import { ORIGINAL_KIT_ID } from './original';
import { writeBootSnapshot } from './persistence';

const KIT = completeKit({
  schema: 'macro-demo-brandkit/1',
  id: 'demo-kit',
  name: 'Demo kit',
  appName: 'Nordwerk',
  status: 'custom',
  logos: {},
  colors: { primary: '#2f3e46', accent: '#b5835a' },
  typography: {
    heading: { family: 'Inter Variable', source: 'bundled' },
    body: { family: 'Inter Variable', source: 'bundled' },
    mono: { family: 'JetBrains Mono', source: 'bundled' },
  },
  shape: { radius: 6, density: 'default' },
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
});

const START = location.href;

function visit(search: string): void {
  history.replaceState(null, '', `/${search}`);
}

const storedMode = () => localStorage.getItem(THEME_MODE_KEY);
const locale = () => new URL(location.href).searchParams.get('demo-locale');

beforeEach(() => localStorage.clear());
afterEach(() => {
  localStorage.clear();
  history.replaceState(null, '', START);
});

describe('bootOpensBranded', () => {
  it('follows the link’s kit, then the kit boot applies', () => {
    visit('?demo-brand=kira');
    expect(bootOpensBranded()).toBe(true);
    visit('?demo-brand=macro');
    writeBootSnapshot({ kind: 'kit', kit: KIT });
    expect(bootOpensBranded()).toBe(false);
    visit('');
    expect(bootOpensBranded()).toBe(true);
    writeBootSnapshot({ kind: 'original', kitId: ORIGINAL_KIT_ID });
    expect(bootOpensBranded()).toBe(false);
  });

  it('treats a reset without a kit as Original Macro', () => {
    writeBootSnapshot({ kind: 'kit', kit: KIT });
    visit('?demo-reset');
    expect(bootOpensBranded()).toBe(false);
    visit('?demo-reset&demo-brand=fintaro-workspace');
    expect(bootOpensBranded()).toBe(true);
  });

  it('treats the boot after a reset from the running demo as Original Macro', () => {
    writeBootSnapshot({ kind: 'kit', kit: KIT });
    visit('');
    writeDemoMeta({
      locale: 'en',
      pendingWipe: { scope: 'all', databases: [], keepWorlds: false },
    });
    expect(bootOpensBranded()).toBe(false);
    // A restart keeps the worlds, and with them the kit.
    writeDemoMeta({
      locale: 'en',
      pendingWipe: { scope: 'all', databases: [], keepWorlds: true },
    });
    expect(bootOpensBranded()).toBe(true);
  });
});

describe('applyBrandedLanguageDefault', () => {
  it('asks for German when the visitor never chose a language', () => {
    writeDemoMeta({ locale: 'en' });
    visit('?demo-brand=kira#/app');
    applyBrandedLanguageDefault(true);
    expect(locale()).toBe('de');
    expect(location.hash).toBe('#/app');
  });

  it('keeps a language the visitor or the link chose', () => {
    writeDemoMeta({ locale: 'en', language: 'en' });
    visit('?demo-brand=kira');
    applyBrandedLanguageDefault(true);
    expect(locale()).toBeNull();

    writeDemoMeta({ locale: 'en' });
    visit('?demo-brand=kira&demo-locale=en');
    applyBrandedLanguageDefault(true);
    expect(locale()).toBe('en');
  });

  it('changes nothing for Original Macro or a German world', () => {
    writeDemoMeta({ locale: 'en' });
    visit('');
    applyBrandedLanguageDefault(false);
    expect(locale()).toBeNull();

    writeDemoMeta({ locale: 'de' });
    applyBrandedLanguageDefault(true);
    expect(locale()).toBeNull();
  });
});

describe('pickedKitLanguageOfferDue', () => {
  it('offers German only for a branded kit, no chosen language, outside the German world', () => {
    writeDemoMeta({ locale: 'en' });
    expect(pickedKitLanguageOfferDue(false)).toBe(true);
    expect(pickedKitLanguageOfferDue(true)).toBe(false);
    writeDemoMeta({ locale: 'en', language: 'en' });
    expect(pickedKitLanguageOfferDue(false)).toBe(false);
    writeDemoMeta({ locale: 'de' });
    expect(pickedKitLanguageOfferDue(false)).toBe(false);
  });
});

describe('applyBrandedThemeDefault', () => {
  it('starts a branded demo light unless a mode was chosen', () => {
    applyBrandedThemeDefault(true);
    expect(storedMode()).toBe('"light"');

    localStorage.clear();
    localStorage.setItem(THEME_MODE_KEY, '"dark"');
    applyBrandedThemeDefault(true);
    expect(storedMode()).toBe('"dark"');
    expect(localStorage.getItem(BRAND_LIGHT_DEFAULT_KEY)).toBeNull();
  });

  it('gives Original Macro back the system’s scheme it had', () => {
    applyBrandedThemeDefault(true);
    applyBrandedThemeDefault(false);
    expect(storedMode()).toBeNull();
    expect(localStorage.getItem(BRAND_LIGHT_DEFAULT_KEY)).toBeNull();
  });

  it('keeps a mode the visitor changed after the demo chose light', () => {
    applyBrandedThemeDefault(true);
    localStorage.setItem(THEME_MODE_KEY, '"dark"');
    applyBrandedThemeDefault(false);
    expect(storedMode()).toBe('"dark"');
  });
});

describe('pickedKitAppearance', () => {
  it('shows a picked kit light, and Original Macro as the system again', () => {
    expect(pickedKitAppearance(false)).toBe('light');
    localStorage.setItem(THEME_MODE_KEY, '"light"');
    expect(pickedKitAppearance(true)).toBe('system');
    expect(localStorage.getItem(BRAND_LIGHT_DEFAULT_KEY)).toBeNull();
  });

  it('leaves a mode the visitor chose', () => {
    localStorage.setItem(THEME_MODE_KEY, '"dark"');
    expect(pickedKitAppearance(false)).toBeUndefined();
    expect(pickedKitAppearance(true)).toBeUndefined();
  });
});
