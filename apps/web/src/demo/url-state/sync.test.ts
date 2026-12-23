import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shareableUrl, type UrlState } from './params';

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
const { decodeStateCode, STATE_CODE_KEY } = await import('./code');

/** Lets the asynchronous compression and the write after it finish. */
const settle = async () => {
  for (let round = 0; round < 5; round += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
};

/** The state the address's code carries, as readable pairs. */
function carried(): Record<string, string | null> | undefined {
  return decodeStateCode(
    new URLSearchParams(location.search).get(STATE_CODE_KEY)
  )?.p;
}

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
  it('packs what differs from the defaults into one code and keeps the rest', () => {
    const next = new URL(
      addressFor('https://example.test/demo/?demo-clean#/mail', {
        state: { theme: 'dark', focus: 'stage' },
        defaults: { theme: 'system', focus: 'classic' },
      })
    );
    expect(next.hash).toBe('#/mail');
    expect([...next.searchParams.keys()]).toEqual(['demo-clean', 's']);
    expect(decodeStateCode(next.searchParams.get('s'))?.p).toEqual({
      theme: 'dark',
      focus: 'stage',
    });
  });

  it('writes no code for the defaults, so the plain URL stays plain', () => {
    expect(
      addressFor('https://example.test/demo/#/mail', {
        state: { theme: 'system', focus: 'classic' },
        defaults: { theme: 'system', focus: 'classic' },
        extras: {},
      })
    ).toBe('https://example.test/demo/#/mail');
  });

  it('replaces the readable state keys and keeps the tools and the workspace shell readable', () => {
    const next = new URL(
      addressFor(
        'https://example.test/demo/?demo-theme=dark&demo-brand=kira&demo-tools#/a',
        {
          state: {
            theme: 'dark',
            tools: true,
            workspaceShell: { on: true, name: 'Kira' },
          },
          defaults: { theme: 'system' },
        }
      )
    );
    expect(next.searchParams.has('demo-theme')).toBe(false);
    expect(next.searchParams.has('demo-brand')).toBe(false);
    expect(next.searchParams.has('demo-tools')).toBe(true);
    expect(next.searchParams.get('workspace-shell')).toBe('Kira');
    expect(decodeStateCode(next.searchParams.get('s'))?.p).toEqual({
      theme: 'dark',
    });
  });

  it('carries the extras even when every readable value is a default', () => {
    const next = new URL(
      addressFor('https://example.test/demo/#/a', {
        state: {},
        defaults: {},
        extras: { sidebarCollapsed: true },
      })
    );
    expect(decodeStateCode(next.searchParams.get('s'))).toEqual({
      v: 1,
      sidebarCollapsed: true,
    });
  });
});

describe('an open tutorial', () => {
  const TOUR = 'demo-tour=probe&demo-tour-mode=lernen&demo-tour-act=auswahl';

  it('stays readable, and no code carries it', () => {
    const next = new URL(
      addressFor('https://example.test/demo/?demo-tour=probe#/mail', {
        state: { theme: 'dark', lesson: 'probe' },
        defaults: {},
      })
    );
    expect(next.search.endsWith(`&${TOUR}`)).toBe(true);
    expect(decodeStateCode(next.searchParams.get('s'))?.p).toEqual({
      theme: 'dark',
    });
  });

  it('leaves the address once it is left, and is not in a link to share', () => {
    const address = `https://example.test/demo/?demo-clean&${TOUR}#/mail`;
    const plain = 'https://example.test/demo/?demo-clean#/mail';
    expect(addressFor(address, { state: {}, defaults: {} })).toBe(plain);
    expect(shareableUrl(new URL(address)).href).toBe(plain);
  });

  it('does not come back with an older entry of the history', async () => {
    stop = startUrlStateSync();
    setLiveState({ lesson: 'probe' });
    await settle();
    expect(location.search).toBe(`?demo-clean&demo-gallery&${TOUR}`);
    const older = location.href;

    setLiveState({});
    await settle();
    expect(location.search).toBe('?demo-clean&demo-gallery');

    history.replaceState(history.state, '', older);
    window.dispatchEvent(new PopStateEvent('popstate'));
    await settle();
    expect(location.search).toBe('?demo-clean&demo-gallery');
  });
});

describe('startUrlStateSync', () => {
  it('writes the live state as a compressed code with replaceState, keeping the hash, history state and foreign keys', async () => {
    const replace = vi.spyOn(history, 'replaceState');
    const push = vi.spyOn(history, 'pushState');
    stop = startUrlStateSync();
    setLiveState({ theme: 'dark', focus: 'stage', locale: 'de', mono: true });
    await settle();

    const params = new URLSearchParams(location.search);
    expect([...params.keys()]).toEqual(['demo-clean', 'demo-gallery', 's']);
    expect(params.get('s')?.startsWith('z')).toBe(true);
    expect(carried()).toEqual({
      locale: 'de',
      theme: 'dark',
      mono: '1',
      focus: 'stage',
    });
    expect(location.hash).toBe('#/mail?layout=a');
    expect(history.state).toEqual({ split: 7 });
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace.mock.calls[0]?.[0]).toEqual({ split: 7 });
    expect(push).not.toHaveBeenCalled();
  });

  it('writes nothing while nothing changed', async () => {
    const replace = vi.spyOn(history, 'replaceState');
    stop = startUrlStateSync();
    await settle();
    notifyUrlState();
    await settle();
    expect(replace).not.toHaveBeenCalled();
  });

  it('keeps a code that already says the same (a link, a reload)', async () => {
    stop = startUrlStateSync();
    setLiveState({ theme: 'dark', focus: 'quiet' });
    await settle();
    const first = location.href;
    stop();
    const replace = vi.spyOn(history, 'replaceState');
    stop = startUrlStateSync();
    await settle();
    expect(location.href).toBe(first);
    expect(replace).not.toHaveBeenCalled();
  });

  it('takes the defaults and the readable keys back out of the address', async () => {
    history.replaceState(null, '', '/?demo-theme=dark#/a');
    stop = startUrlStateSync();
    await settle();
    expect(location.search).toBe('');
    expect(location.hash).toBe('#/a');
  });

  it('writes the live state again over an entry Back restored', async () => {
    stop = startUrlStateSync();
    setLiveState({ focus: 'quiet' });
    await settle();
    history.replaceState(null, '', '/?demo-focus=stage#/older');
    window.dispatchEvent(new PopStateEvent('popstate'));
    await settle();
    expect(new URLSearchParams(location.search).has('demo-focus')).toBe(false);
    expect(carried()).toEqual({ focus: 'quiet' });
    expect(location.hash).toBe('#/older');
  });

  it('reports the hash change the browser leaves out between two queries', async () => {
    stop = startUrlStateSync();
    setLiveState({ theme: 'dark' });
    await settle();
    const changed = vi.fn();
    window.addEventListener('hashchange', changed);

    history.replaceState({ split: 6 }, '', '/demo/?s=older#/home');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(changed).not.toHaveBeenCalled();
    await settle();
    expect(changed).toHaveBeenCalledTimes(1);

    // The same query: the browser reports this one itself.
    history.replaceState({ split: 7 }, '', `${location.search}#/mail`);
    window.dispatchEvent(new PopStateEvent('popstate'));
    await settle();
    expect(changed).toHaveBeenCalledTimes(1);
    window.removeEventListener('hashchange', changed);
  });

  it('leaves a hash change alone that the browser reports across queries', async () => {
    stop = startUrlStateSync();
    setLiveState({ theme: 'dark' });
    await settle();
    const changed = vi.fn();
    window.addEventListener('hashchange', changed);

    history.replaceState({ split: 6 }, '', '/demo/?s=older#/home');
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await settle();
    expect(changed).toHaveBeenCalledTimes(1);
    window.removeEventListener('hashchange', changed);
  });

  it('stops for good on stopUrlState, so a pending write does not land', async () => {
    expect(stopUrlState()).toBe(false);
    stop = startUrlStateSync();
    setLiveState({ theme: 'dark' });
    expect(stopUrlState()).toBe(true);
    await settle();
    expect(location.search).toBe('?demo-clean&demo-gallery');
    expect(flushUrlState()).toBe(false);
    expect(stopUrlState()).toBe(false);
  });

  it('flushes at once, uncompressed when the code is new, and reports when no sync runs', () => {
    expect(flushUrlState()).toBe(false);
    stop = startUrlStateSync();
    setLiveState({ theme: 'light' });
    expect(flushUrlState()).toBe(true);
    expect(new URLSearchParams(location.search).get('s')?.[0]).toBe('j');
    expect(carried()).toEqual({ theme: 'light' });
  });

  it('never writes in a frame', async () => {
    history.replaceState(null, '', '/?demo-frame=desktop#/a');
    const replace = vi.spyOn(history, 'replaceState');
    stop = startUrlStateSync();
    setLiveState({ theme: 'dark' });
    await settle();
    expect(flushUrlState()).toBe(false);
    expect(replace).not.toHaveBeenCalled();
    expect(location.search).toBe('?demo-frame=desktop');
  });
});
