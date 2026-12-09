import { interfaceLanguage, setInterfaceLanguage } from '@app/lib/i18n';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyPendingWipe,
  setInterfaceLanguageHint,
  syncLoginHint,
} from './lifecycle';
import { writeDemoMeta } from './store/meta';
import { DEMO_TOOLS_STORAGE_KEY } from './tools';
import { adoptStoredInterfaceLanguage } from './variants/page-language';

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('indexedDB', { deleteDatabase: vi.fn() });
});
afterEach(() => vi.unstubAllGlobals());

describe('the login hint', () => {
  it('raises the storage event the identity gate waits for when signing in', () => {
    const heard: StorageEvent[] = [];
    const listener = (event: Event) => heard.push(event as StorageEvent);
    window.addEventListener('storage', listener);

    syncLoginHint(true);

    window.removeEventListener('storage', listener);
    expect(localStorage.getItem('macro:login')).toBe('true');
    expect(heard).toHaveLength(1);
    expect(heard[0].key).toBe('macro:login');
  });

  it('removes the hint without raising that event when signed out', () => {
    localStorage.setItem('macro:login', 'true');
    const heard: StorageEvent[] = [];
    const listener = (event: Event) => heard.push(event as StorageEvent);
    window.addEventListener('storage', listener);

    syncLoginHint(false);

    window.removeEventListener('storage', listener);
    expect(localStorage.getItem('macro:login')).toBeNull();
    expect(heard).toHaveLength(0);
  });
});

describe('the boot wipe', () => {
  it.each([true, false])(
    'keeps ?demo-tools remembered (keepWorlds: %s)',
    (keepWorlds) => {
      localStorage.setItem(DEMO_TOOLS_STORAGE_KEY, '1');
      localStorage.setItem('interface-language-v1', 'de');
      writeDemoMeta({
        locale: 'en',
        pendingWipe: { scope: 'all', databases: [], keepWorlds },
      });

      applyPendingWipe();

      expect(localStorage.getItem(DEMO_TOOLS_STORAGE_KEY)).toBe('1');
      expect(localStorage.getItem('interface-language-v1')).toBeNull();
      expect(localStorage.getItem('macro-demo:meta')).not.toBeNull();
    }
  );
});

describe('the boot language', () => {
  it('paints a first German link in German although i18n read storage before the wipe', () => {
    // `lib/i18n/i18n.ts` is imported above, so it has read storage already,
    // as in a production build where shared startup chunks run first.
    setInterfaceLanguage('en');
    localStorage.clear();

    setInterfaceLanguageHint('de', false);
    adoptStoredInterfaceLanguage();

    expect(interfaceLanguage()).toBe('de');
  });

  it('keeps English on a link that asks for it after a German visit', () => {
    setInterfaceLanguage('de');
    localStorage.clear();

    setInterfaceLanguageHint('en', false);
    adoptStoredInterfaceLanguage();

    expect(interfaceLanguage()).toBe('en');
  });
});
