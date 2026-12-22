import { afterEach, describe, expect, it } from 'vitest';
import {
  applyChoiceParams,
  choiceParams,
  computeBootChoice,
  DEMO_SETTINGS_STORAGE_KEY,
  type DemoChoice,
  kitDefaultHidden,
  ORIGINAL_CHOICE,
  readChoiceParams,
  writeChoice,
} from '../settings/choice';
import { demoLink, linkState } from '../settings/link';
import { sameHidden } from '../settings/presets';
import { frameAddress } from '../studio/frame';
import { START_PARAMS } from '../ui/state';
import {
  encode,
  formatPairs,
  ONE_SHOT_KEYS,
  OWNED_KEYS,
  serialize,
} from './params';

const HREF = 'https://example.test/demo/?demo-tools#/mail/123';

afterEach(() => {
  localStorage.clear();
  history.replaceState(null, '', '/');
});

describe('the parts choice in the address', () => {
  it('leaves out the choice a kit opens with', () => {
    const kit = { id: 'kira', demo: { preset: 'sales', hide: ['billing'] } };
    const hidden = kitDefaultHidden(kit);
    expect(hidden.length).toBeGreaterThan(0);
    expect(kitDefaultHidden(undefined)).toEqual([]);
    expect(kitDefaultHidden({ id: 'plain' })).toEqual([]);
    // The address skips a choice whose parts equal the kit's (`snapshot.ts`).
    const kitChoice: DemoChoice = { hidden, origin: 'kit', kit: 'kira' };
    expect(sameHidden(kitChoice.hidden, hidden)).toBe(true);
  });

  it('leaves out a manual choice that equals the default', () => {
    const manual: DemoChoice = { hidden: [], origin: 'manual' };
    expect(sameHidden(manual.hidden, kitDefaultHidden(undefined))).toBe(true);
    expect(choiceParams(manual)).toEqual({
      preset: 'original',
      hide: [],
      show: [],
    });
  });

  it('round-trips a choice through the link readers', () => {
    const choice: DemoChoice = {
      hidden: ['billing', 'download-app'],
      origin: 'manual',
    };
    const query = formatPairs(encode.choice(choiceParams(choice)));
    const params = readChoiceParams(`?${query}`);
    expect(params).toBeDefined();
    const back = applyChoiceParams(ORIGINAL_CHOICE, params!, []);
    expect(sameHidden(back.hidden, choice.hidden)).toBe(true);
  });

  it('keeps who made the stored choice when the address names the same parts', () => {
    const stored: DemoChoice = {
      hidden: ['billing'],
      origin: 'kit',
      kit: 'kira',
    };
    writeChoice(stored);
    const query = formatPairs(encode.choice(choiceParams(stored)));
    const boot = computeBootChoice(`?${query}`);
    expect(boot.origin).toBe('kit');
    expect(boot.kit).toBe('kira');
    expect(localStorage.getItem(DEMO_SETTINGS_STORAGE_KEY)).not.toBeNull();
  });
});

describe('frameAddress', () => {
  it('carries no state and no one-shot action of the page', () => {
    const all = [...OWNED_KEYS, ...ONE_SHOT_KEYS]
      .map((key) => `${key}=x`)
      .join('&');
    history.replaceState(null, '', `/?${all}&demo-scheme=dark#/mail`);
    const url = new URL(frameAddress('desktop', '/app'));
    for (const key of [...OWNED_KEYS, ...ONE_SHOT_KEYS]) {
      expect(url.searchParams.has(key)).toBe(false);
    }
    expect(url.searchParams.get('demo-frame')).toBe('desktop');
  });
});

describe('START_PARAMS', () => {
  it('covers every state key but the demo tools, and every one-shot action', () => {
    for (const key of OWNED_KEYS) {
      expect(START_PARAMS.includes(key)).toBe(key !== 'demo-tools');
    }
    for (const key of ONE_SHOT_KEYS) expect(START_PARAMS).toContain(key);
  });
});

describe('demoLink and the address share their encoders', () => {
  it('writes the same pairs for the same state', () => {
    const options = {
      brand: 'kira',
      language: 'de',
      theme: 'dark' as const,
      lightTheme: 'Macro Light',
      darkTheme: 'Macro Dark',
      mono: true,
      focus: 'stage' as const,
      logo: 'classic' as const,
      desktopTabs: true,
      workspaceShell: { on: true, name: 'Kira' },
    };
    const link = new URL(demoLink(HREF, ORIGINAL_CHOICE, options));
    const expected = serialize(linkState(options), {}, 'link');
    const fromLink = [...link.searchParams.entries()].filter(([key]) =>
      (OWNED_KEYS as readonly string[]).includes(key)
    );
    const owned = fromLink.filter(([key]) => key !== 'demo-preset');
    expect(owned).toEqual(
      expected.map(([key, value]) => [key, value ?? ''] as const)
    );
  });
});

describe('a link to the approvals page', () => {
  // The page is on for every demo build, so its link needs no demo tools.
  it('does not add the demo tools to a link made from a plain address', () => {
    const plain = 'https://example.test/demo/?#/settings/synclogin-approvals';
    const link = new URL(demoLink(plain, ORIGINAL_CHOICE, {}));
    expect(link.searchParams.has('demo-tools')).toBe(false);
  });
});
