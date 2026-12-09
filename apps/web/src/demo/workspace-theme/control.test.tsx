/**
 * The switch and name field in "Tailor the demo": a click stores the choice,
 * shows it at once and reloads the page with the demo controls reopened; a
 * name is applied when the field is left.
 */
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RELOAD_DELAY_MS } from '../settings/state';

const KEY = 'macro-demo:workspace-shell';
const reload = vi.fn();
let restoreReloader: () => void;

async function mount(stored?: string) {
  localStorage.clear();
  if (stored !== undefined) localStorage.setItem(KEY, stored);
  history.replaceState(null, '', '/');
  vi.stubEnv('VITE_DEMO_MODE', 'true');
  vi.resetModules();
  const { WorkspaceThemeNameRow, WorkspaceThemeRow } = await import(
    './control'
  );
  const settings = await import('../settings/state');
  restoreReloader = settings.setDemoSettingsReloader(reload);
  return render(() => (
    <>
      <WorkspaceThemeRow />
      <WorkspaceThemeNameRow />
    </>
  ));
}

beforeEach(() => {
  reload.mockReset();
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  restoreReloader?.();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

// Each test imports the settings module fresh; a cold import can outlast the default.
describe('the workspace theme switch', { timeout: 30_000 }, () => {
  it('switches the theme on with a click and reloads once', async () => {
    await mount();
    const toggle = screen.getByRole('switch');
    expect(toggle.getAttribute('aria-checked')).toBe('false');

    fireEvent.click(toggle);

    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(localStorage.getItem(KEY)).toBe('1');
    expect(
      document.querySelector('[data-demo-workspace-theme-reloading]')
    ).not.toBeNull();

    vi.advanceTimersByTime(RELOAD_DELAY_MS);
    expect(reload).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('switches it off again, removing its key', async () => {
    await mount('Fintaro');
    const toggle = screen.getByRole('switch');
    expect(toggle.getAttribute('aria-checked')).toBe('true');

    fireEvent.click(toggle);
    vi.advanceTimersByTime(RELOAD_DELAY_MS);

    expect(localStorage.getItem(KEY)).toBeNull();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('applies a name when the field is left, limited to 32 characters', async () => {
    await mount('1');
    const field = screen.getByLabelText<HTMLInputElement>(
      /Wordmark name|Name der Wortmarke/
    );
    expect(field.maxLength).toBe(32);
    expect(field.value).toBe('');

    fireEvent.change(field, { target: { value: ' Fintaro ' } });

    expect(localStorage.getItem(KEY)).toBe('Fintaro');
    expect(field.value).toBe('Fintaro');
    vi.advanceTimersByTime(RELOAD_DELAY_MS);
    expect(reload).toHaveBeenCalledExactlyOnceWith(true);
  });
});
