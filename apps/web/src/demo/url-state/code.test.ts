import { afterEach, describe, expect, it, vi } from 'vitest';
import { readKit } from '../studio/engine/schema';
import type { BrandKit } from '../studio/engine/types';
import alpenblick from '../studio/presets/alpenblick.json';
import { compactKit, isBundledPreset, MAX_LOGO_BYTES } from './carry';
import {
  addressParam,
  buildPayload,
  decodeStateCode,
  encodeStateCode,
  encodeStateCodeSync,
  expandSearch,
  MAX_CARRIED_PANES,
  MAX_CARRIED_TABS,
  MAX_STATE_CODE_LENGTH,
  packUrl,
  packUrlSync,
  payloadPairs,
  readPayload,
  type StatePayload,
} from './code';

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

function customKit(): BrandKit {
  const preset = readKit(alpenblick);
  if (!preset) throw new Error('preset unreadable');
  return {
    ...preset,
    id: 'my-brand-1a2b3c4d',
    name: 'My brand',
    status: 'custom',
    source: { kind: 'manual' },
    updatedAt: '2026-12-18T10:00:00.000Z',
  };
}

const CUSTOM_THEME = {
  id: 'my-night',
  name: 'My night',
  version: 3,
  mode: 'dark',
  colorTokens: { 'surface-0': 'oklch(20% 0.01 250)' },
};

function fullPayload(): StatePayload {
  return {
    v: 1,
    p: { brand: 'my-brand-1a2b3c4d', theme: 'dark', 'desktop-tabs': null },
    kit: compactKit(customKit()) as unknown as Record<string, unknown>,
    themes: { dark: CUSTOM_THEME },
    sidebarCollapsed: true,
    tabs: {
      active: 1,
      list: [
        { url: '/app/mail', panes: 1 },
        { url: '/app/tasks', panes: 2 },
      ],
    },
  };
}

describe('state code', () => {
  it('round-trips a payload with a custom kit and a custom theme, compressed and plain', async () => {
    const payload = fullPayload();
    const packed = await encodeStateCode(payload);
    expect(packed[0]).toBe('z');
    expect(packed).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeStateCode(packed)).toEqual(payload);
    const plain = encodeStateCodeSync(payload);
    expect(plain[0]).toBe('j');
    expect(decodeStateCode(plain)).toEqual(payload);
    expect(packed.length).toBeLessThan(plain.length);
    // The carried kit is still a kit the studio can import.
    expect(readKit(decodeStateCode(packed)?.kit)?.name).toBe('My brand');
  });

  it('falls back to the plain form without CompressionStream', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    const code = await encodeStateCode({ v: 1, p: { focus: 'stage' } });
    expect(code[0]).toBe('j');
    expect(decodeStateCode(code)?.p).toEqual({ focus: 'stage' });
  });

  it('ignores a corrupt or unknown code without throwing', () => {
    for (const code of [
      '',
      'z',
      'z!!!',
      'zAAAA',
      'jbm90IGpzb24',
      'xeyJ2IjoxfQ',
      'jWzFd',
      null,
      undefined,
    ]) {
      expect(decodeStateCode(code)).toBeUndefined();
    }
    // A cut-off compressed code.
    const cut = encodeStateCodeSync(fullPayload()).slice(0, 40);
    expect(decodeStateCode(cut)).toBeUndefined();
  });

  it('reads a later version for what it knows and drops unknown fields and wrong types', () => {
    expect(
      readPayload({
        v: 2,
        p: { theme: 'dark', focus: 3, 'Bad Key': 'x' },
        sidebarCollapsed: 'yes',
        future: { anything: true },
        tabs: { active: 9, list: [{ url: '/a' }, { nope: 1 }] },
      })
    ).toEqual({
      v: 2,
      p: { theme: 'dark' },
      tabs: { active: 0, list: [{ url: '/a', panes: 1 }] },
    });
    expect(readPayload({ p: { theme: 'dark' } })).toBeUndefined();
  });

  it('builds no payload for the defaults', () => {
    expect(buildPayload([], {})).toBeUndefined();
    expect(buildPayload([['demo-tools', null]], {})).toBeUndefined();
  });

  it('maps state keys to short names and back, leaving the readable ones out', () => {
    const payload = buildPayload([
      ['demo-preset', 'sales'],
      ['demo-hide', 'crm,billing'],
      ['demo-desktop-tabs', null],
      ['demo-tools', null],
      ['workspace-shell', 'Kira'],
      ['demo-reset', null],
    ]);
    expect(payload?.p).toEqual({
      preset: 'sales',
      hide: 'crm,billing',
      'desktop-tabs': null,
    });
    expect(payloadPairs(payload!)).toEqual([
      ['demo-preset', 'sales'],
      ['demo-hide', 'crm,billing'],
      ['demo-desktop-tabs', null],
    ]);
  });

  it('reads a state key from the readable address first, else from the code', () => {
    const code = encodeStateCodeSync({ v: 1, p: { 'dark-theme': 'ember' } });
    history.replaceState(null, '', `/?s=${code}`);
    expect(addressParam('demo-dark-theme')).toBe('ember');
    history.replaceState(null, '', `/?s=${code}&demo-dark-theme=macro-dark`);
    expect(addressParam('demo-dark-theme')).toBe('macro-dark');
    expect(addressParam('demo-light-theme')).toBeNull();
  });
});

describe('packing a link', () => {
  it('packs readable state into the code, keeps actions, the tools and the route', async () => {
    const url = await packUrl(
      new URL(
        'https://example.test/demo/?demo-preset=sales&demo-brand=kira&demo-start=onboarding&demo-tools&workspace-shell=Kira#/mail'
      )
    );
    expect([...url.searchParams.keys()]).toEqual([
      's',
      'demo-start',
      'demo-tools',
      'workspace-shell',
    ]);
    expect(url.hash).toBe('#/mail');
    expect(decodeStateCode(url.searchParams.get('s'))?.p).toEqual({
      preset: 'sales',
      brand: 'kira',
    });
  });

  it('lets a readable key win over the code and adds a carried kit', () => {
    const code = encodeStateCodeSync({ v: 1, p: { theme: 'dark' } });
    const kit = compactKit(customKit()) as unknown as Record<string, unknown>;
    const url = packUrlSync(
      new URL(`https://example.test/?s=${code}&demo-theme=light&demo-mono=1`),
      { kit }
    );
    const payload = decodeStateCode(url.searchParams.get('s'));
    expect(payload?.p).toEqual({ theme: 'light', mono: '1' });
    expect(payload?.kit).toEqual(kit);
  });

  it('drops the coded kit when a readable brand replaces it', () => {
    const kit = compactKit(customKit()) as unknown as Record<string, unknown>;
    const code = encodeStateCodeSync({ v: 1, p: { brand: 'eigene' }, kit });
    const url = packUrlSync(
      new URL(`https://example.test/?s=${code}&demo-brand=macro`)
    );
    const payload = decodeStateCode(url.searchParams.get('s'));
    expect(payload?.p).toEqual({ brand: 'macro' });
    expect(payload?.kit).toBeUndefined();
  });

  it('leaves a plain link plain', () => {
    expect(packUrlSync(new URL('https://example.test/#/a')).href).toBe(
      'https://example.test/#/a'
    );
  });
});

describe('carried kits', () => {
  it('carries a custom or edited kit, not a bundled preset as bundled', () => {
    const preset = readKit(alpenblick)!;
    expect(isBundledPreset(preset)).toBe(true);
    expect(
      isBundledPreset({ ...preset, updatedAt: '2030-01-01T00:00:00Z' })
    ).toBe(false);
    expect(isBundledPreset(customKit())).toBe(false);
  });

  it('leaves out scales, extras, large logos and uploaded font files', () => {
    const kit = customKit();
    kit.extras = { raw: 'x'.repeat(1000) };
    kit.logos = {
      icon: { svg: '<svg/>' },
      wordmark: { svg: `<svg>${'x'.repeat(MAX_LOGO_BYTES)}</svg>` },
    };
    kit.typography.heading = {
      family: 'Own Sans',
      source: 'uploaded',
      fileIds: ['font-1'],
    };
    const compact = compactKit(kit);
    expect(compact.extras).toBeUndefined();
    expect(compact.colors.scales).toBeUndefined();
    expect(compact.logos).toEqual({ icon: { svg: '<svg/>' } });
    expect(compact.typography.heading).toEqual({
      family: 'Own Sans',
      source: 'system',
    });
    expect(readKit(compact)).toBeDefined();
  });

  it('keeps logos within one budget for all of them together', () => {
    const kit = customKit();
    const half = `<svg>${'x'.repeat(MAX_LOGO_BYTES / 2 - 20)}</svg>`;
    kit.logos = {
      icon: { svg: half },
      wordmark: { svg: half },
      mono: { svg: half },
    };
    const compact = compactKit(kit);
    expect(compact.logos.icon?.svg).toBe(half);
    expect(compact.logos.wordmark?.svg).toBe(half);
    expect(compact.logos.mono).toBeUndefined();
  });
});

describe('hostile codes', () => {
  it('refuses a code longer than any real state', () => {
    const long = encodeStateCodeSync({
      v: 1,
      p: { brand: 'x'.repeat(MAX_STATE_CODE_LENGTH) },
    });
    expect(long.length).toBeGreaterThan(MAX_STATE_CODE_LENGTH);
    expect(decodeStateCode(long)).toBeUndefined();
  });

  it('caps the tab list and the panes per tab', () => {
    const list = Array.from({ length: MAX_CARRIED_TABS + 5 }, (_, index) => ({
      url: `/app/t${index}`,
      panes: 1000,
    }));
    const tabs = decodeStateCode(
      encodeStateCodeSync({ v: 1, tabs: { active: 99, list } } as StatePayload)
    )?.tabs;
    expect(tabs?.list).toHaveLength(MAX_CARRIED_TABS);
    expect(tabs?.list.every((tab) => tab.panes === MAX_CARRIED_PANES)).toBe(
      true
    );
    expect(tabs?.active).toBe(MAX_CARRIED_TABS - 1);
  });
});

describe('expandSearch', () => {
  it('adds the code’s state beside readable keys, which win', () => {
    const code = encodeStateCodeSync({
      v: 1,
      p: { hide: 'crm,mail', brand: 'kira' },
    });
    const result = expandSearch(`?s=${code}&demo-brand=fintaro&demo-tools`);
    const params = new URLSearchParams(result.search);
    expect(params.get('s')).toBe(code);
    expect(params.getAll('demo-brand')).toEqual(['fintaro']);
    expect(params.get('demo-hide')).toBe('crm,mail');
    expect(params.has('demo-tools')).toBe(true);
    expect(result.unreadable).toBe(false);
  });

  it('keeps what only the code carries until a readable key replaces it', () => {
    const kit = compactKit(customKit()) as unknown as Record<string, unknown>;
    const themes = { light: { id: 'mine' }, dark: { id: 'ours' } };
    const code = encodeStateCodeSync({
      v: 1,
      p: { brand: 'eigene' },
      kit,
      themes,
    });
    // As a reload finds it: the coded keys written out readably, unchanged.
    const same = expandSearch(`?s=${code}&demo-brand=eigene`).payload;
    expect(same?.kit).toEqual(kit);
    expect(same?.themes).toEqual(themes);
    const typed = expandSearch(
      `?s=${code}&demo-brand=macro&demo-light-theme=macro-light`
    ).payload;
    expect(typed?.kit).toBeUndefined();
    expect(typed?.themes).toEqual({ dark: themes.dark });
  });

  it('drops an unreadable code and keeps the rest', () => {
    expect(expandSearch('?s=zbroken&demo-locale=de')).toEqual({
      search: '?demo-locale=de',
      payload: undefined,
      unreadable: true,
    });
  });

  it('leaves an address without a code as it is', () => {
    expect(expandSearch('?demo-hide=crm').search).toBe('?demo-hide=crm');
  });
});
