import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const i18n = vi.hoisted(() => {
  let current = 'en';
  return {
    current: () => current,
    reset: () => {
      current = 'en';
    },
    setInterfaceLanguage: vi.fn((next: string) => {
      current = next;
    }),
  };
});

vi.mock('@app/lib/i18n', () => ({
  interfaceLanguage: () => i18n.current(),
  isLanguage: (value: unknown) => value === 'en' || value === 'de',
  setInterfaceLanguage: i18n.setInterfaceLanguage,
}));

import { INTERFACE_LANGUAGE_KEY } from '../lifecycle';
import {
  adoptStoredInterfaceLanguage,
  followStoredInterfaceLanguage,
  storedInterfaceLanguage,
} from './page-language';

beforeEach(() => {
  i18n.reset();
  i18n.setInterfaceLanguage.mockClear();
});

afterEach(() => {
  localStorage.clear();
});

describe('page language', () => {
  it('reads only a language Macro offers', () => {
    expect(storedInterfaceLanguage()).toBeUndefined();
    localStorage.setItem(INTERFACE_LANGUAGE_KEY, 'xx');
    expect(storedInterfaceLanguage()).toBeUndefined();
    localStorage.setItem(INTERFACE_LANGUAGE_KEY, 'de');
    expect(storedInterfaceLanguage()).toBe('de');
  });

  it('switches to the stored language the installer wrote after i18n loaded', () => {
    localStorage.setItem(INTERFACE_LANGUAGE_KEY, 'de');
    expect(adoptStoredInterfaceLanguage()).toBe(true);
    expect(i18n.setInterfaceLanguage).toHaveBeenCalledWith('de');
    expect(adoptStoredInterfaceLanguage()).toBe(false);
    expect(i18n.setInterfaceLanguage).toHaveBeenCalledTimes(1);
  });

  it('keeps the language without a stored one', () => {
    expect(adoptStoredInterfaceLanguage()).toBe(false);
    expect(i18n.setInterfaceLanguage).not.toHaveBeenCalled();
  });

  it('follows what a frame stores until stopped', () => {
    const stop = followStoredInterfaceLanguage();
    localStorage.setItem(INTERFACE_LANGUAGE_KEY, 'de');
    window.dispatchEvent(
      new StorageEvent('storage', { key: INTERFACE_LANGUAGE_KEY })
    );
    expect(i18n.current()).toBe('de');
    window.dispatchEvent(new StorageEvent('storage', { key: 'other' }));
    expect(i18n.setInterfaceLanguage).toHaveBeenCalledTimes(1);
    stop();
    localStorage.setItem(INTERFACE_LANGUAGE_KEY, 'en');
    window.dispatchEvent(
      new StorageEvent('storage', { key: INTERFACE_LANGUAGE_KEY })
    );
    expect(i18n.current()).toBe('de');
  });
});
