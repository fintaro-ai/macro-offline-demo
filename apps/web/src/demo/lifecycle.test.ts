import { interfaceLanguage, setInterfaceLanguage } from '@app/lib/i18n';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openLesson, setOpenLesson } from './agent/runtime/tour-link';
import {
  applyBootParams,
  applyPendingWipe,
  resetDemo,
  restartDemo,
  setInterfaceLanguageHint,
  switchDemoLocale,
  syncLoginHint,
} from './lifecycle';
import { setDemoStore } from './store/current';
import { readDemoMeta, writeDemoMeta } from './store/meta';
import type { DemoStore } from './store/store';
import { DEMO_TOOLS_STORAGE_KEY } from './tools';
import { setUrlStateFlusher, setUrlStateStopper } from './url-state/notify';
import { adoptStoredInterfaceLanguage } from './variants/page-language';

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('indexedDB', { deleteDatabase: vi.fn() });
});
afterEach(() => {
  vi.unstubAllGlobals();
  setUrlStateFlusher(undefined);
  setUrlStateStopper(undefined);
  history.replaceState(null, '', '/');
});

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

describe('a kept ?demo-locale', () => {
  it('changes nothing when it names the stored locale and language', () => {
    writeDemoMeta({ locale: 'de', language: 'de' });
    history.replaceState(null, '', '/?demo-locale=de#/mail');

    applyBootParams();

    expect(readDemoMeta().pendingWipe).toBeUndefined();
    expect(location.search).toBe('?demo-locale=de');
    expect(location.hash).toBe('#/mail');
  });

  it('moves into another locale as a switch does: caches go, worlds stay', () => {
    writeDemoMeta({ locale: 'en' });
    history.replaceState(null, '', '/?demo-locale=de');

    applyBootParams();

    const meta = readDemoMeta();
    expect(meta.locale).toBe('de');
    expect(meta.language).toBe('de');
    expect(meta.pendingWipe).toMatchObject({
      scope: 'caches',
      keepWorlds: true,
    });
    expect(location.search).toBe('?demo-locale=de');
  });

  it('goes with a start, which wipes all and drops its own parameters', () => {
    writeDemoMeta({ locale: 'en' });
    history.replaceState(
      null,
      '',
      '/?demo-start=onboarding&demo-locale=de&demo-focus=stage#/a'
    );

    applyBootParams();

    const meta = readDemoMeta();
    expect(meta.pendingWipe).toMatchObject({ scope: 'all', keepWorlds: true });
    expect(meta.pendingStart).toBe('onboarding');
    expect(location.search).toBe('?demo-focus=stage');
    expect(location.hash).toBe('#/a');
  });

  it('goes with a reset, which wipes the worlds too', () => {
    history.replaceState(null, '', '/?demo-reset&demo-locale=en');

    applyBootParams();

    expect(readDemoMeta().pendingWipe).toMatchObject({
      scope: 'all',
      keepWorlds: false,
    });
    expect(location.search).toBe('');
  });
});

describe('reloads and the address', () => {
  const fakeStore = (locale: 'de' | 'en') =>
    ({
      locale,
      session: undefined,
      flush: () => Promise.resolve(),
    }) as unknown as DemoStore;

  it('switching locale names the new language before the reload', async () => {
    writeDemoMeta({ locale: 'en', language: 'en' });
    setDemoStore(fakeStore('en'));
    history.replaceState(null, '', '/?demo-locale=en#/mail');
    const flushed: (string | null | undefined)[] = [];
    setUrlStateFlusher(() => {
      const language = readDemoMeta().language;
      flushed.push(language);
      const url = new URL(location.href);
      url.searchParams.set('demo-locale', String(language));
      history.replaceState(history.state, '', url.href);
    });

    await switchDemoLocale('de');

    expect(flushed).toEqual(['de']);
    expect(location.search).toBe('?demo-locale=de');
    expect(location.hash).toBe('#/mail');
  });

  it('a reset stops the sync and leaves the plain address with its hash', async () => {
    setDemoStore(fakeStore('de'));
    history.replaceState(
      null,
      '',
      '/?demo-brand=kira&demo-locale=de&demo-focus=stage&demo-clean#/agents'
    );
    const flush = vi.fn();
    const stop = vi.fn(() => {
      setUrlStateFlusher(undefined);
      setUrlStateStopper(undefined);
    });
    setUrlStateFlusher(flush);
    setUrlStateStopper(stop);

    await resetDemo('de');

    expect(stop).toHaveBeenCalledOnce();
    expect(flush).not.toHaveBeenCalled();
    expect(location.search).toBe('?demo-clean');
    expect(location.hash).toBe('#/agents');
    expect(readDemoMeta().language).toBe('de');
  });

  it('a restart keeps the live state in the address', async () => {
    setDemoStore(fakeStore('de'));
    history.replaceState(null, '', '/?demo-brand=kira#/agents');
    const flush = vi.fn();
    const stop = vi.fn();
    setUrlStateFlusher(flush);
    setUrlStateStopper(stop);

    await restartDemo('signed-out');

    expect(flush).toHaveBeenCalledOnce();
    expect(stop).not.toHaveBeenCalled();
    expect(location.search).toBe('?demo-brand=kira');
  });

  it('a restart leaves an open tutorial before it writes the address', async () => {
    setDemoStore(fakeStore('de'));
    setOpenLesson('kira-tag');
    let written: string | undefined = 'unwritten';
    setUrlStateFlusher(() => {
      written = openLesson();
    });

    await restartDemo('signed-out');

    expect(written).toBeUndefined();
  });

  it('a reset without a running sync drops the locale from the address', async () => {
    setDemoStore(fakeStore('de'));
    history.replaceState(null, '', '/?demo-locale=de&demo-clean#/mail');

    await resetDemo();

    expect(readDemoMeta().language).toBeUndefined();
    expect([...new URLSearchParams(location.search).keys()]).toEqual([
      'demo-clean',
    ]);
  });
});
