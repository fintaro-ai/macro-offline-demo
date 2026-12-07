import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyPendingWipe } from '../../lifecycle';
import { writeDemoMeta } from '../../store/meta';
import { frameAddress } from '../frame';
import { completeKit } from './derive';
import { frameKit, readDrafts, STUDIO_DRAFTS_KEY, writeDrafts } from './draft';
import {
  BOOT_SNAPSHOT_KEY,
  readBootSnapshot,
  writeBootSnapshot,
} from './persistence';

const KIT = completeKit({
  schema: 'macro-demo-brandkit/1',
  id: 'demo-kit',
  name: 'Demo kit',
  appName: 'Nordwerk',
  status: 'custom',
  logos: {},
  colors: { primary: '#2f3e46', accent: '#b5835a' },
  typography: {
    heading: { family: 'Inter Variable', source: 'bundled' },
    body: { family: 'Inter Variable', source: 'bundled' },
    mono: { family: 'JetBrains Mono', source: 'bundled' },
  },
  shape: { radius: 6, density: 'default' },
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
});
const DRAFT = { ...KIT, appName: 'Nordwerk Neu', colors: { ...KIT.colors } };

const START = location.href;

/** Makes this document a studio frame with the given query. */
function frame(search: string): void {
  vi.spyOn(window, 'parent', 'get').mockReturnValue({} as Window);
  history.replaceState(null, '', `/${search}`);
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  history.replaceState(null, '', START);
});

describe('drafts', () => {
  it('round-trips drafts and drops unreadable or mismatched entries', () => {
    writeDrafts({ [KIT.id]: DRAFT });
    expect(readDrafts()[KIT.id]?.appName).toBe('Nordwerk Neu');

    localStorage.setItem(
      STUDIO_DRAFTS_KEY,
      JSON.stringify({ other: DRAFT, broken: { id: 'broken' } })
    );
    expect(readDrafts()).toEqual({});

    writeDrafts({});
    expect(localStorage.getItem(STUDIO_DRAFTS_KEY)).toBeNull();
  });

  it('names a frame kit only inside a frame', () => {
    history.replaceState(null, '', '/?demo-frame-kit=draft');
    expect(frameKit()).toBeUndefined();
    frame('?demo-frame-kit=saved');
    expect(frameKit()).toBe('saved');
    frame('?demo-frame-kit=other');
    expect(frameKit()).toBeUndefined();
  });
});

describe('drafts and the boot wipe', () => {
  it.each([
    ['a reset clears them', false, true],
    ['a language switch keeps them', true, false],
  ])('%s', (_label, keepWorlds, cleared) => {
    vi.stubGlobal('indexedDB', { deleteDatabase: vi.fn() });
    writeDrafts({ [KIT.id]: DRAFT });
    writeDemoMeta({
      locale: 'de',
      pendingWipe: { scope: 'all', databases: [], keepWorlds },
    });

    applyPendingWipe();
    vi.unstubAllGlobals();

    expect(readDrafts()[KIT.id] === undefined).toBe(cleared);
  });
});

describe('boot snapshot in studio frames', () => {
  it('shows the applied kit’s draft in a draft frame, the saved kit otherwise', () => {
    writeBootSnapshot({ kind: 'kit', kit: KIT });
    writeDrafts({ [KIT.id]: DRAFT });

    expect(readBootSnapshot()).toEqual({ kind: 'kit', kit: KIT });
    frame('?demo-frame=phone&demo-frame-kit=draft');
    expect(readBootSnapshot()).toEqual({ kind: 'kit', kit: DRAFT });
    frame('?demo-frame=phone&demo-frame-kit=saved');
    expect(readBootSnapshot()).toEqual({ kind: 'kit', kit: KIT });
  });

  it('never writes the boot snapshot from a frame', () => {
    writeBootSnapshot({ kind: 'kit', kit: KIT });
    const stored = localStorage.getItem(BOOT_SNAPSHOT_KEY);
    frame('?demo-frame=desktop&demo-frame-kit=draft');
    writeBootSnapshot({ kind: 'original', kitId: 'macro' });
    expect(localStorage.getItem(BOOT_SNAPSHOT_KEY)).toBe(stored);
  });
});

describe('frameAddress', () => {
  it('carries device, kit version and scheme, and drops the page’s hash', () => {
    history.replaceState(null, '', '/?demo-scheme=dark#/settings');
    const url = new URL(
      frameAddress('desktop', '/app', { scheme: 'light', kit: 'saved' })
    );
    expect(url.searchParams.get('demo-frame')).toBe('desktop');
    expect(url.searchParams.get('demo-frame-kit')).toBe('saved');
    expect(url.searchParams.get('demo-scheme')).toBe('light');
    expect(url.hash).toBe('#/app');

    const plain = new URL(frameAddress('phone', '/onboarding'));
    expect(plain.searchParams.get('demo-frame-kit')).toBe('draft');
    expect(plain.searchParams.has('demo-scheme')).toBe(false);
    expect(plain.searchParams.get('demo-frame-onboarding')).toBe('1');
  });
});
