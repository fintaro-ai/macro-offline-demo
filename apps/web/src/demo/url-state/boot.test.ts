import { afterEach, describe, expect, it } from 'vitest';
import { currentViewLink } from '../settings/link';
import {
  BOOT_SNAPSHOT_KEY,
  readBootSnapshot,
} from '../studio/engine/persistence';
import { readKit } from '../studio/engine/schema';
import type { BrandKit } from '../studio/engine/types';
import alpenblick from '../studio/presets/alpenblick.json';
import {
  applyCarriedState,
  bootedStatePayload,
  expandInto,
  expandStateCode,
  stateCodeWasUnreadable,
} from './boot';
import {
  applyCarriedTabs,
  CARRIED_KIT_KEY,
  compactKit,
  SIDEBAR_COLLAPSED_KEY,
  takeCarriedKit,
} from './carry';
import {
  decodeStateCode,
  encodeStateCodeSync,
  type StatePayload,
} from './code';

afterEach(() => {
  localStorage.clear();
  history.replaceState(null, '', '/');
});

function customKit(): BrandKit {
  const preset = readKit(alpenblick)!;
  return compactKit({
    ...preset,
    id: 'my-brand-1a2b3c4d',
    name: 'My brand',
    status: 'custom',
    updatedAt: '2026-12-18T10:00:00.000Z',
  });
}

const THEME = {
  id: 'my-night',
  name: 'My night',
  version: 3,
  mode: 'dark',
  colorTokens: { 'surface-0': 'oklch(20% 0.01 250)' },
};

describe('expanding a state code on load', () => {
  it('writes the code readable beside the address’s own keys, which win', () => {
    const code = encodeStateCodeSync({
      v: 1,
      p: { theme: 'dark', focus: 'stage', 'desktop-tabs': null },
    });
    const url = new URL(
      `https://example.test/?demo-theme=light&demo-mono=1&s=${code}&demo-tools#/tasks`
    );
    const { payload, unreadable } = expandInto(url);
    expect(unreadable).toBe(false);
    expect(payload?.p?.theme).toBe('dark');
    expect(url.searchParams.getAll('demo-theme')).toEqual(['light']);
    expect(url.searchParams.get('demo-mono')).toBe('1');
    expect(url.searchParams.get('demo-focus')).toBe('stage');
    expect(url.searchParams.has('demo-desktop-tabs')).toBe(true);
    expect(url.searchParams.has('demo-tools')).toBe(true);
    expect(url.searchParams.get('s')).toBe(code);
    expect(url.hash).toBe('#/tasks');
  });

  it('is idempotent: expanding twice changes nothing more', () => {
    const code = encodeStateCodeSync({ v: 1, p: { brand: 'kira' } });
    const url = new URL(`https://example.test/?s=${code}#/a`);
    expandInto(url);
    const once = url.href;
    expandInto(url);
    expect(url.href).toBe(once);
  });

  it('drops an unreadable code, keeps the rest, and reports it', () => {
    history.replaceState(null, '', '/?demo-theme=dark&s=zNOPE!!#/a');
    expandStateCode();
    expect(location.search).toBe('?demo-theme=dark');
    expect(location.hash).toBe('#/a');
    expect(stateCodeWasUnreadable()).toBe(true);
    expect(bootedStatePayload()).toBeUndefined();
  });

  it('expands the address in place', () => {
    const code = encodeStateCodeSync({ v: 1, p: { locale: 'en' } });
    history.replaceState({ split: 1 }, '', `/?s=${code}#/mail`);
    expandStateCode();
    expect(new URLSearchParams(location.search).get('demo-locale')).toBe('en');
    expect(history.state).toEqual({ split: 1 });
    expect(stateCodeWasUnreadable()).toBe(false);
  });
});

describe('applying what only the code carries', () => {
  it('boots a carried kit and holds it for the studio to import, once', () => {
    const kit = customKit();
    const payload: StatePayload = {
      v: 1,
      kit: kit as unknown as Record<string, unknown>,
    };
    applyCarriedState(payload);
    const snapshot = readBootSnapshot();
    expect(snapshot?.kind === 'kit' && snapshot.kit.id).toBe(kit.id);
    expect(readKit(takeCarriedKit())?.name).toBe('My brand');
    expect(localStorage.getItem(CARRIED_KIT_KEY)).toBeNull();

    // The next load with the same code finds the kit applied: nothing to import.
    const before = localStorage.getItem(BOOT_SNAPSHOT_KEY);
    applyCarriedState(payload);
    expect(localStorage.getItem(CARRIED_KIT_KEY)).toBeNull();
    expect(localStorage.getItem(BOOT_SNAPSHOT_KEY)).toBe(before);
  });

  it('ignores a carried kit that is not a kit', () => {
    applyCarriedState({ v: 1, kit: { name: 'not a kit' } });
    expect(readBootSnapshot()).toBeUndefined();
    expect(localStorage.getItem(CARRIED_KIT_KEY)).toBeNull();
  });

  it('adds a carried theme and picks it, replacing an older copy', () => {
    localStorage.setItem(
      'macro-user-themes',
      JSON.stringify([{ ...THEME, name: 'old' }, { id: 'other' }])
    );
    applyCarriedState({ v: 1, themes: { dark: THEME } });
    const themes = JSON.parse(localStorage.getItem('macro-user-themes')!);
    expect(themes).toEqual([{ id: 'other' }, THEME]);
    expect(JSON.parse(localStorage.getItem('macro-dark-mode-theme')!)).toBe(
      'my-night'
    );
  });

  it('refuses a theme whose values could load or inject anything', () => {
    for (const value of [
      'url(https://example.test/track.png)',
      'red; } body { display: none',
      'oklch(1 0 0) !important',
    ]) {
      applyCarriedState({
        v: 1,
        themes: { dark: { ...THEME, colorTokens: { 'surface-0': value } } },
      });
    }
    applyCarriedState({
      v: 1,
      themes: { dark: { ...THEME, colorTokens: { 'Bad Key': 'red' } } },
    });
    expect(localStorage.getItem('macro-user-themes')).toBeNull();
    expect(localStorage.getItem('macro-dark-mode-theme')).toBeNull();
  });

  it('never takes a kit theme or a theme of the other mode', () => {
    applyCarriedState({
      v: 1,
      themes: {
        light: THEME,
        dark: { ...THEME, id: 'brand:kira:dark' },
      },
    });
    expect(localStorage.getItem('macro-user-themes')).toBeNull();
  });

  it('sets the sidebar and hands desktop tabs to the signed-in person', () => {
    applyCarriedState({
      v: 1,
      sidebarCollapsed: true,
      tabs: {
        active: 1,
        list: [
          { url: '/app/mail', panes: 1 },
          { url: '/app/tasks', panes: 2 },
        ],
      },
    });
    expect(localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe('true');
    applyCarriedTabs('user-1');
    expect(
      JSON.parse(localStorage.getItem('macro:desktop:tabs:user-1')!)
    ).toEqual({
      version: 1,
      active: 1,
      tabs: [
        { url: '/app/mail', paneCount: 1 },
        { url: '/app/tasks', paneCount: 2 },
      ],
    });
    // Held once.
    localStorage.removeItem('macro:desktop:tabs:user-1');
    applyCarriedTabs('user-1');
    expect(localStorage.getItem('macro:desktop:tabs:user-1')).toBeNull();
  });
});

describe('„Aktuelle Ansicht teilen“', () => {
  it('shares the code, without the tools, one-shot actions or frame keys', () => {
    const code = encodeStateCodeSync({ v: 1, p: { brand: 'kira' } });
    const link = new URL(
      currentViewLink(
        `https://example.test/demo/?s=${code}&demo-tools&demo-reset&demo-frame=phone#/tasks`
      )
    );
    expect([...link.searchParams.keys()]).toEqual(['s']);
    expect(decodeStateCode(link.searchParams.get('s'))?.p).toEqual({
      brand: 'kira',
    });
    expect(link.hash).toBe('#/tasks');
  });

  it('packs readable state the address still names', () => {
    const link = new URL(
      currentViewLink('https://example.test/?demo-theme=dark&demo-tools#/a')
    );
    expect(link.searchParams.has('demo-theme')).toBe(false);
    expect(decodeStateCode(link.searchParams.get('s'))?.p).toEqual({
      theme: 'dark',
    });
  });
});
