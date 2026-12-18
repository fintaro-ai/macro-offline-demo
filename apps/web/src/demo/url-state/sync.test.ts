import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UrlState } from './params';

const [liveState, setLiveState] = createSignal<UrlState>({});

vi.mock('./snapshot', () => ({
  readLiveUrlState: () => ({
    state: liveState(),
    defaults: { theme: 'system' },
  }),
}));

const { flushUrlState, notifyUrlState, stopUrlState } = await import(
  './notify'
);
const { addressFor, startUrlStateSync } = await import('./sync');

const tick = () => new Promise<void>((resolve) => queueMicrotask(resolve));

let stop: (() => void) | undefined;

beforeEach(() => {
  history.replaceState(
    { split: 7 },
    '',
    '/demo/?demo-clean&demo-gallery#/mail?layout=a'
  );
  setLiveState({});
});
afterEach(() => {
  stop?.();
  stop = undefined;
  vi.restoreAllMocks();
  history.replaceState(null, '', '/');
});

describe('addressFor', () => {
  it('writes only what differs from the defaults and keeps the rest', () => {
    expect(
      addressFor('https://example.test/demo/?demo-clean#/mail', {
        state: { theme: 'dark', focus: 'stage' },
        defaults: { theme: 'system', focus: 'classic' },
      })
    ).toBe(
      'https://example.test/demo/?demo-clean&demo-theme=dark&demo-focus=stage#/mail'
    );
  });
});

describe('startUrlStateSync', () => {
  it('writes the live state with replaceState, keeping the hash, history state and foreign keys', async () => {
    const replace = vi.spyOn(history, 'replaceState');
    const push = vi.spyOn(history, 'pushState');
    stop = startUrlStateSync();
    setLiveState({ theme: 'dark' });
    await tick();

    expect(location.search).toBe('?demo-clean&demo-gallery&demo-theme=dark');
    expect(location.hash).toBe('#/mail?layout=a');
    expect(history.state).toEqual({ split: 7 });
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace.mock.calls[0]?.[0]).toEqual({ split: 7 });
    expect(push).not.toHaveBeenCalled();
  });

  it('writes nothing while nothing changed', async () => {
    const replace = vi.spyOn(history, 'replaceState');
    stop = startUrlStateSync();
    await tick();
    notifyUrlState();
    await tick();
    expect(replace).not.toHaveBeenCalled();
  });

  it('takes the defaults back out of the address', async () => {
    history.replaceState(null, '', '/?demo-theme=dark#/a');
    stop = startUrlStateSync();
    await tick();
    expect(location.search).toBe('');
    expect(location.hash).toBe('#/a');
  });

  it('writes the live state again over an entry Back restored', async () => {
    stop = startUrlStateSync();
    setLiveState({ focus: 'quiet' });
    await tick();
    history.replaceState(null, '', '/?demo-focus=stage#/older');
    window.dispatchEvent(new PopStateEvent('popstate'));
    await tick();
    expect(location.search).toBe('?demo-focus=quiet');
    expect(location.hash).toBe('#/older');
  });

  it('stops for good on stopUrlState, so a pending write does not land', async () => {
    expect(stopUrlState()).toBe(false);
    stop = startUrlStateSync();
    setLiveState({ theme: 'dark' });
    expect(stopUrlState()).toBe(true);
    await tick();
    expect(location.search).toBe('?demo-clean&demo-gallery');
    expect(flushUrlState()).toBe(false);
    expect(stopUrlState()).toBe(false);
  });

  it('flushes at once, and reports when no sync runs', () => {
    expect(flushUrlState()).toBe(false);
    stop = startUrlStateSync();
    setLiveState({ theme: 'light' });
    expect(flushUrlState()).toBe(true);
    expect(location.search).toContain('demo-theme=light');
  });

  it('never writes in a frame', async () => {
    history.replaceState(null, '', '/?demo-frame=desktop#/a');
    const replace = vi.spyOn(history, 'replaceState');
    stop = startUrlStateSync();
    setLiveState({ theme: 'dark' });
    await tick();
    expect(flushUrlState()).toBe(false);
    expect(replace).not.toHaveBeenCalled();
    expect(location.search).toBe('?demo-frame=desktop');
  });
});
