/**
 * The switch in "Tailor the demo": a click stores the choice, shows it at
 * once and reloads the page with the demo controls reopened; a touch device
 * cannot switch it.
 */
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RELOAD_DELAY_MS } from '../settings/state';
import { DESKTOP_TABS_STORAGE_KEY } from './request';

/** The app's own tab persistence key (`components/app/tab-layout`). */
const APP_TABS_KEY = 'macro:desktop:tabs:someone';

const touch = vi.hoisted(() => ({ value: false }));

vi.mock('@core/mobile/isTouchDevice', () => ({
  isTouchDevice: () => touch.value,
}));

const reload = vi.fn();
let restoreReloader: () => void;

const checked = (toggle: HTMLElement) => toggle.getAttribute('aria-checked');

async function mount() {
  vi.resetModules();
  const { DesktopTabsRow } = await import('./control');
  const settings = await import('../settings/state');
  restoreReloader = settings.setDemoSettingsReloader(reload);
  return render(() => <DesktopTabsRow />);
}

beforeEach(() => {
  localStorage.clear();
  touch.value = false;
  reload.mockReset();
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  restoreReloader?.();
  vi.useRealTimers();
});

// Each test imports the settings module fresh; a cold import can outlast the default.
describe('the Desktop tabs switch', { timeout: 30_000 }, () => {
  it('switches the mode on with a click and reloads once', async () => {
    await mount();
    const toggle = screen.getByRole('switch');
    expect(checked(toggle)).toBe('false');

    fireEvent.click(toggle);

    expect(checked(toggle)).toBe('true');
    expect(localStorage.getItem(DESKTOP_TABS_STORAGE_KEY)).toBe('1');
    expect(
      document.querySelector('[data-demo-desktop-tabs-reloading]')
    ).not.toBeNull();

    vi.advanceTimersByTime(RELOAD_DELAY_MS);
    // The controls were open, so they open again after the reload.
    expect(reload).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("switches it off again, removing its own key and leaving the app's tabs", async () => {
    localStorage.setItem(DESKTOP_TABS_STORAGE_KEY, '1');
    localStorage.setItem(APP_TABS_KEY, '{"version":1}');
    await mount();
    const toggle = screen.getByRole('switch');
    expect(checked(toggle)).toBe('true');

    fireEvent.click(toggle);
    vi.advanceTimersByTime(RELOAD_DELAY_MS);

    expect(localStorage.getItem(DESKTOP_TABS_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(APP_TABS_KEY)).toBe('{"version":1}');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('cannot be switched on a touch device', async () => {
    touch.value = true;
    await mount();
    const toggle = screen.getByRole('switch');
    expect((toggle as HTMLInputElement).disabled).toBe(true);

    fireEvent.click(toggle);
    vi.advanceTimersByTime(RELOAD_DELAY_MS);

    expect(localStorage.getItem(DESKTOP_TABS_STORAGE_KEY)).toBeNull();
    expect(reload).not.toHaveBeenCalled();
  });
});
