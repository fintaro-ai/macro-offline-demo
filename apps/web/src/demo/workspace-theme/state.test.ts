/**
 * The demo controls' switch: stored under the shell's own key and shown at
 * once, applied by one reload that a switch back before it cancels; the link's
 * parameter leaves the address so it cannot undo the switch.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RELOAD_DELAY_MS } from '../settings/state';

const KEY = 'macro-demo:workspace-shell';
const reload = vi.fn();
let restoreReloader: () => void;

/** A fresh module: the page's boot choice is read at its first import. */
async function load(options: { stored?: string; url?: string } = {}) {
  localStorage.clear();
  if (options.stored !== undefined) localStorage.setItem(KEY, options.stored);
  history.replaceState(null, '', options.url ?? '/');
  vi.stubEnv('VITE_DEMO_MODE', 'true');
  vi.resetModules();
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
  vi.unstubAllEnvs();
  history.replaceState(null, '', '/');
});

describe('setDemoWorkspaceTheme', () => {
  it('stores the choice, shows it at once and reloads once, with the controls reopened', async () => {
    const state = await load();
    expect(state.demoWorkspaceThemeRequested()).toBe(false);

    state.setDemoWorkspaceTheme(true, true);

    expect(localStorage.getItem(KEY)).toBe('1');
    expect(state.demoWorkspaceThemeRequested()).toBe(true);
    expect(state.demoWorkspaceThemeReloading()).toBe(true);
    expect(reload).not.toHaveBeenCalled();

    vi.advanceTimersByTime(RELOAD_DELAY_MS);
    expect(reload).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('does not reload for a switch back before the reload', async () => {
    const state = await load();

    state.setDemoWorkspaceTheme(true, false);
    vi.advanceTimersByTime(RELOAD_DELAY_MS / 2);
    state.setDemoWorkspaceTheme(false, false);
    vi.advanceTimersByTime(RELOAD_DELAY_MS * 2);

    expect(state.demoWorkspaceThemeReloading()).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(reload).not.toHaveBeenCalled();
  });

  it('switches off a theme the link turned on, taking the parameter out of the address', async () => {
    const state = await load({ url: '/app/?workspace-shell=Fintaro#/mail' });
    expect(state.demoWorkspaceThemeRequested()).toBe(true);
    expect(state.demoWorkspaceThemeName()).toBe('Fintaro');

    state.setDemoWorkspaceTheme(false, false);
    vi.advanceTimersByTime(RELOAD_DELAY_MS);

    expect(location.search).toBe('');
    expect(location.hash).toBe('#/mail');
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(reload).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('leaves a workspace page behind when it switches off', async () => {
    const state = await load({
      stored: '1',
      url: '/app/#/workspace/dashboard',
    });

    state.setDemoWorkspaceTheme(false, false);

    expect(location.hash).toBe('');
  });

  it('does nothing for a switch to the theme the page already has', async () => {
    const state = await load({ stored: '1' });

    state.setDemoWorkspaceTheme(true, true);
    vi.advanceTimersByTime(RELOAD_DELAY_MS * 2);

    expect(reload).not.toHaveBeenCalled();
  });
});

describe('setDemoWorkspaceThemeName', () => {
  it('stores a name while the theme is on and reloads once', async () => {
    const state = await load({ stored: '1' });

    state.setDemoWorkspaceThemeName('  Fintaro ', true);

    expect(state.demoWorkspaceThemeName()).toBe('Fintaro');
    expect(localStorage.getItem(KEY)).toBe('Fintaro');
    vi.advanceTimersByTime(RELOAD_DELAY_MS);
    expect(reload).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('cuts a name to 32 characters, and treats the on and off words as no name', async () => {
    const state = await load({ stored: 'Fintaro' });

    state.setDemoWorkspaceThemeName('y'.repeat(50), true);
    expect(localStorage.getItem(KEY)).toBe('y'.repeat(32));

    state.setDemoWorkspaceThemeName('off', true);
    expect(state.demoWorkspaceThemeName()).toBe('');
    expect(localStorage.getItem(KEY)).toBe('1');
  });

  it('keeps the name for the switch while the theme is off, with no reload', async () => {
    const state = await load();

    state.setDemoWorkspaceThemeName('Kira', true);
    vi.advanceTimersByTime(RELOAD_DELAY_MS * 2);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(reload).not.toHaveBeenCalled();

    state.setDemoWorkspaceTheme(true, false);
    expect(localStorage.getItem(KEY)).toBe('Kira');
  });

  it('does not reload for the name the page already has', async () => {
    const state = await load({ stored: 'Fintaro' });

    state.setDemoWorkspaceThemeName('Fintaro', true);
    vi.advanceTimersByTime(RELOAD_DELAY_MS * 2);

    expect(reload).not.toHaveBeenCalled();
  });
});

describe('picking a brand by hand', () => {
  it('leaves the theme for Original Macro, and keeps it for another brand', async () => {
    const state = await load({ stored: 'Kira', url: '/app/#/home' });

    state.leaveDemoWorkspaceThemeFor('kira', false);
    expect(state.demoWorkspaceThemeRequested()).toBe(true);
    expect(state.demoWorkspaceThemeCovers('macro-original')).toBe(true);

    state.leaveDemoWorkspaceThemeFor('macro-original', false);
    vi.advanceTimersByTime(RELOAD_DELAY_MS);
    expect(state.demoWorkspaceThemeCovers('macro-original')).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(reload).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('stores the pick without a reload for a caller that starts the demo', async () => {
    const state = await load({ stored: '1', url: '/app/' });

    expect(state.storeDemoWorkspaceThemeOffFor('kira')).toBe(false);
    expect(state.storeDemoWorkspaceThemeOffFor('macro-original')).toBe(true);
    vi.advanceTimersByTime(RELOAD_DELAY_MS * 2);

    expect(localStorage.getItem(KEY)).toBeNull();
    expect(reload).not.toHaveBeenCalled();
  });
});
