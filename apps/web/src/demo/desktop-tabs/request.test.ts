/**
 * `?demo-desktop-tabs[=off]`: read once after the boot wipe, remembered in
 * localStorage, removed from the address, and brought back to plain by a
 * full reset.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyPendingWipe } from '../lifecycle';
import { writeDemoMeta } from '../store/meta';
import {
  applyDesktopTabsBootParam,
  DESKTOP_TABS_STORAGE_KEY,
  desktopTabsRequest,
  readDesktopTabsRequested,
  writeDesktopTabsRequested,
} from './request';

/** The app's own tab persistence (`components/app/tab-layout/tab-persistence.ts`). */
const APP_TABS_KEY = 'macro:desktop:tabs:someone';
const APP_TABS =
  '{"version":1,"active":0,"tabs":[{"paneCount":1,"url":"/mail"}]}';

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

describe('a link value', () => {
  it('turns the mode on for the bare parameter and on words', () => {
    expect(desktopTabsRequest('')).toBe(true);
    expect(desktopTabsRequest('on')).toBe(true);
    expect(desktopTabsRequest('1')).toBe(true);
    expect(desktopTabsRequest('true')).toBe(true);
  });

  it('turns it off for off words', () => {
    expect(desktopTabsRequest('off')).toBe(false);
    expect(desktopTabsRequest('0')).toBe(false);
    expect(desktopTabsRequest('false')).toBe(false);
    expect(desktopTabsRequest(' OFF ')).toBe(false);
  });

  it('asks for nothing when there is no value or it is unknown', () => {
    expect(desktopTabsRequest(null)).toBeUndefined();
    expect(desktopTabsRequest(undefined)).toBeUndefined();
    expect(desktopTabsRequest('maybe')).toBeUndefined();
  });
});

describe('the stored choice', () => {
  it('is off until it is written, and removes only its own key when off', () => {
    expect(readDesktopTabsRequested()).toBe(false);

    // The app's own tab persistence is not this switch's to remove.
    localStorage.setItem(APP_TABS_KEY, APP_TABS);

    writeDesktopTabsRequested(true);
    expect(readDesktopTabsRequested()).toBe(true);
    expect(localStorage.getItem(DESKTOP_TABS_STORAGE_KEY)).toBe('1');

    writeDesktopTabsRequested(false);
    expect(readDesktopTabsRequested()).toBe(false);
    expect(localStorage.getItem(DESKTOP_TABS_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(APP_TABS_KEY)).toBe(APP_TABS);
  });
});

describe('the boot parameter', () => {
  it('stores the choice and keeps the parameter and the rest', () => {
    history.replaceState(null, '', '/app/?demo-tools&demo-desktop-tabs#/mail');

    applyDesktopTabsBootParam();

    expect(readDesktopTabsRequested()).toBe(true);
    expect(location.search).toContain('demo-desktop-tabs');
    expect(location.search).toContain('demo-tools');
    expect(location.hash).toBe('#/mail');
  });

  it('turns the mode off again with =off', () => {
    writeDesktopTabsRequested(true);
    history.replaceState(null, '', '/app/?demo-desktop-tabs=off');

    applyDesktopTabsBootParam();

    expect(readDesktopTabsRequested()).toBe(false);
    expect(location.search).toBe('?demo-desktop-tabs=off');
  });

  it('changes nothing for an unknown value and leaves the address alone', () => {
    writeDesktopTabsRequested(true);
    history.replaceState(null, '', '/app/?demo-desktop-tabs=maybe');

    applyDesktopTabsBootParam();

    expect(readDesktopTabsRequested()).toBe(true);
    expect(location.search).toBe('?demo-desktop-tabs=maybe');
  });

  it('leaves a page without the parameter alone', () => {
    writeDesktopTabsRequested(true);
    history.replaceState(null, '', '/app/?demo-tools#/home');

    applyDesktopTabsBootParam();

    expect(readDesktopTabsRequested()).toBe(true);
    expect(location.search).toBe('?demo-tools');
  });
});

describe('the boot wipe', () => {
  beforeEach(() => {
    vi.stubGlobal('indexedDB', { deleteDatabase: vi.fn() });
  });

  it('keeps the mode through a start or a language switch', () => {
    writeDesktopTabsRequested(true);
    writeDemoMeta({
      locale: 'en',
      pendingWipe: { scope: 'all', databases: [], keepWorlds: true },
    });

    applyPendingWipe();

    expect(readDesktopTabsRequested()).toBe(true);
  });

  it('brings the plain app back with a full reset', () => {
    writeDesktopTabsRequested(true);
    writeDemoMeta({
      locale: 'en',
      pendingWipe: { scope: 'all', databases: [], keepWorlds: false },
    });

    applyPendingWipe();

    expect(readDesktopTabsRequested()).toBe(false);
  });
});
