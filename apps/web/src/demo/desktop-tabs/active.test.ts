/**
 * `demoDesktopTabsActive`: the mode runs only on a top-level page on a
 * pointer device, and is decided once per page.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DESKTOP_TABS_STORAGE_KEY } from './request';

const touch = vi.hoisted(() => ({ value: false }));

vi.mock('@app/demo/mode', () => ({ DEMO_MODE: true }));
vi.mock('@core/mobile/isTouchDevice', () => ({
  isTouchDevice: () => touch.value,
}));

/** A fresh module: the mode is read at the page's first question. */
async function load() {
  vi.resetModules();
  return import('./active');
}

beforeEach(() => {
  localStorage.clear();
  touch.value = false;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('demoDesktopTabsActive', () => {
  it('is off until the mode was asked for', async () => {
    const { demoDesktopTabsActive } = await load();
    expect(demoDesktopTabsActive()).toBe(false);
  });

  it('is on for a page that was loaded with the mode', async () => {
    localStorage.setItem(DESKTOP_TABS_STORAGE_KEY, '1');
    const { demoDesktopTabsActive } = await load();
    expect(demoDesktopTabsActive()).toBe(true);
  });

  it('keeps the page the mode it was loaded with while a switch waits for its reload', async () => {
    const { demoDesktopTabsActive } = await load();
    expect(demoDesktopTabsActive()).toBe(false);

    localStorage.setItem(DESKTOP_TABS_STORAGE_KEY, '1');
    expect(demoDesktopTabsActive()).toBe(false);
  });

  it('is off on a touch device, which has no Cmd/Ctrl-click and no title area', async () => {
    localStorage.setItem(DESKTOP_TABS_STORAGE_KEY, '1');
    touch.value = true;
    const { demoDesktopTabsActive, demoDesktopTabsBooted } = await load();
    expect(demoDesktopTabsActive()).toBe(false);
    // The choice itself is kept for the next desktop visit.
    expect(demoDesktopTabsBooted()).toBe(true);
  });

  it('is off in a frame, which shows the app as the page around it decides', async () => {
    localStorage.setItem(DESKTOP_TABS_STORAGE_KEY, '1');
    vi.spyOn(window, 'parent', 'get').mockReturnValue({} as Window);
    const { demoDesktopTabsActive } = await load();
    expect(demoDesktopTabsActive()).toBe(false);
  });
});
