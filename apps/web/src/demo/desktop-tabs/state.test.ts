/**
 * The demo controls' switch: stored and shown at once, applied by one reload
 * that a switch back before it cancels.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RELOAD_DELAY_MS } from '../settings/state';
import { DESKTOP_TABS_STORAGE_KEY, readDesktopTabsRequested } from './request';

vi.mock('@core/mobile/isTouchDevice', () => ({ isTouchDevice: () => false }));

const reload = vi.fn();
let restoreReloader: () => void;

/** A fresh module: the page's boot mode is read at its first question. */
async function load(stored: boolean) {
  localStorage.clear();
  if (stored) localStorage.setItem(DESKTOP_TABS_STORAGE_KEY, '1');
  vi.resetModules();
  // As the installer does at boot: the page's mode is pinned first.
  (await import('./request')).applyDesktopTabsBootParam();
  const state = await import('./state');
  const settings = await import('../settings/state');
  restoreReloader = settings.setDemoSettingsReloader(reload);
  return state;
}

beforeEach(() => {
  vi.useFakeTimers();
  reload.mockReset();
});

afterEach(() => {
  restoreReloader?.();
  vi.useRealTimers();
});

describe('setDemoDesktopTabs', () => {
  it('stores the choice, shows it at once and reloads once, with the controls reopened', async () => {
    const {
      demoDesktopTabsRequested,
      demoDesktopTabsReloading,
      setDemoDesktopTabs,
    } = await load(false);
    expect(demoDesktopTabsRequested()).toBe(false);

    setDemoDesktopTabs(true, true);

    expect(readDesktopTabsRequested()).toBe(true);
    expect(demoDesktopTabsRequested()).toBe(true);
    expect(demoDesktopTabsReloading()).toBe(true);
    expect(reload).not.toHaveBeenCalled();

    vi.advanceTimersByTime(RELOAD_DELAY_MS);
    expect(reload).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('does not reload for a switch back before the reload', async () => {
    const { demoDesktopTabsReloading, setDemoDesktopTabs } = await load(false);

    setDemoDesktopTabs(true, false);
    vi.advanceTimersByTime(RELOAD_DELAY_MS / 2);
    setDemoDesktopTabs(false, false);
    vi.advanceTimersByTime(RELOAD_DELAY_MS * 2);

    expect(demoDesktopTabsReloading()).toBe(false);
    expect(readDesktopTabsRequested()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads out of the mode, removing its key and leaving the app's tabs", async () => {
    const { setDemoDesktopTabs } = await load(true);
    localStorage.setItem('macro:desktop:tabs:someone', '{"version":1}');

    setDemoDesktopTabs(false, false);
    vi.advanceTimersByTime(RELOAD_DELAY_MS);

    expect(localStorage.getItem(DESKTOP_TABS_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem('macro:desktop:tabs:someone')).toBe(
      '{"version":1}'
    );
    expect(reload).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('does nothing for a switch to the mode the page already has', async () => {
    const { setDemoDesktopTabs } = await load(true);

    setDemoDesktopTabs(true, true);
    vi.advanceTimersByTime(RELOAD_DELAY_MS * 2);

    expect(reload).not.toHaveBeenCalled();
  });
});
