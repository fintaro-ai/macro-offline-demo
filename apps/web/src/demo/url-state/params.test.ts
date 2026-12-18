import { DEFAULT_DARK_THEME, DEFAULT_THEMES } from '@theme/constants';
import { afterEach, describe, expect, it } from 'vitest';
import { desktopTabsRequest } from '../desktop-tabs/request';
import { focusModeRequest } from '../focus/mode';
import { brandRequestId } from '../studio/engine/brand-request';
import { logoVariantRequest } from '../studio/engine/logo-request';
import { themeRequest } from '../studio/engine/theme-request';
import {
  applyTo,
  encode,
  formatPairs,
  isFramedDocument,
  OWNED_KEYS,
  serialize,
  shareableUrl,
  stripUrlState,
  switchParam,
  themeIdFromParam,
  themeSlug,
  type UrlState,
} from './params';

const THEME_IDS = DEFAULT_THEMES.map((theme) => theme.id);

/** The query a state writes, read back as `URLSearchParams`. */
function query(state: UrlState): URLSearchParams {
  return new URLSearchParams(formatPairs(serialize(state, {}, 'link')));
}

afterEach(() => history.replaceState(null, '', '/'));

describe('serialize', () => {
  it('writes nothing for a state equal to its defaults', () => {
    const original: UrlState = {
      choice: { preset: 'original', hide: [], show: [] },
      theme: 'system',
      lightTheme: 'Macro Light',
      darkTheme: DEFAULT_DARK_THEME,
      focus: 'classic',
    };
    expect(serialize(original, original, 'address')).toEqual([]);

    const branded: UrlState = {
      ...original,
      brand: 'kira',
      theme: 'light',
      logo: 'workspace',
    };
    expect(
      serialize(branded, { ...branded, brand: undefined }, 'address')
    ).toEqual([['demo-brand', 'kira']]);
  });

  it('omits light for a branded demo and writes system', () => {
    const defaults: UrlState = { theme: 'light' };
    expect(serialize({ theme: 'light' }, defaults, 'address')).toEqual([]);
    expect(serialize({ theme: 'system' }, defaults, 'address')).toEqual([
      ['demo-theme', 'system'],
    ]);
  });

  it('writes the fields in one fixed order, whatever order the state names them', () => {
    const state: UrlState = {
      workspaceShell: { on: true, name: 'Kira' },
      desktopTabs: true,
      logo: 'classic',
      ui: 'warmthunder',
      focus: 'stage',
      tools: true,
      mono: true,
      darkTheme: 'Macro Dark',
      lightTheme: 'Macro Light',
      theme: 'dark',
      locale: 'de',
      brand: 'kira',
      choice: { preset: 'sales', hide: ['crm'], show: [] },
    };
    const keys = serialize(state, {}, 'link').map(([key]) => key);
    expect(keys).toEqual(
      OWNED_KEYS.filter((key) => key !== 'demo-show' && key !== 's')
    );
  });

  it('writes a link field set to false as its off form', () => {
    expect(
      formatPairs(
        serialize(
          { tools: false, desktopTabs: false, workspaceShell: { on: false } },
          {},
          'link'
        )
      )
    ).toBe('demo-tools=off&demo-desktop-tabs=off&workspace-shell=off');
  });
});

describe('round trips through the readers the features use', () => {
  it('brand', () => {
    expect(brandRequestId(query({ brand: 'kira' }).get('demo-brand'))).toBe(
      'kira'
    );
  });

  it('colour mode', () => {
    for (const mode of ['light', 'dark', 'system'] as const) {
      expect(themeRequest(query({ theme: mode }).get('demo-theme'))).toBe(mode);
    }
  });

  it('every built-in theme, by its slug', () => {
    for (const id of THEME_IDS) {
      const params = query({ lightTheme: id, darkTheme: id });
      expect(params.get('demo-light-theme')).toBe(themeSlug(id));
      expect(themeIdFromParam(params.get('demo-light-theme'), THEME_IDS)).toBe(
        id
      );
      expect(themeIdFromParam(params.get('demo-dark-theme'), THEME_IDS)).toBe(
        id
      );
    }
    expect(themeIdFromParam('Macro Light', THEME_IDS)).toBe('Macro Light');
    expect(themeIdFromParam('no-such-theme', THEME_IDS)).toBeUndefined();
  });

  it('monochrome icons, demo tools and desktop tabs', () => {
    for (const on of [true, false]) {
      const params = query({ mono: on, tools: on, desktopTabs: on });
      expect(switchParam(params.get('demo-mono'))).toBe(on);
      expect(switchParam(params.get('demo-tools'))).toBe(on);
      expect(desktopTabsRequest(params.get('demo-desktop-tabs'))).toBe(on);
    }
    expect(switchParam('vielleicht')).toBeUndefined();
    expect(switchParam(null)).toBeUndefined();
  });

  it('focus mode and logo', () => {
    for (const mode of ['classic', 'reveal', 'focus', 'stage', 'quiet']) {
      expect(focusModeRequest(query({ focus: mode }).get('demo-focus'))).toBe(
        mode
      );
    }
    for (const variant of ['workspace', 'classic']) {
      expect(
        logoVariantRequest(query({ logo: variant }).get('demo-logo'))
      ).toBe(variant);
    }
  });

  it('language, UI kit and workspace theme', () => {
    const params = query({
      locale: 'fr',
      ui: 'warmthunder',
      workspaceShell: { on: true, name: 'Kira Security' },
    });
    expect(params.get('demo-locale')).toBe('fr');
    expect(params.get('demo-ui')).toBe('warmthunder');
    expect(params.get('workspace-shell')).toBe('Kira Security');
    expect(query({ workspaceShell: { on: true } }).get('workspace-shell')).toBe(
      ''
    );
  });

  it('keeps commas readable in a part list', () => {
    expect(
      formatPairs(
        encode.choice({ preset: 'original', hide: ['a', 'b'], show: [] })
      )
    ).toBe('demo-preset=original&demo-hide=a,b');
  });
});

describe('applyTo', () => {
  it('replaces the owned keys and keeps the hash and every other key as written', () => {
    const url = new URL(
      'https://example.test/demo/?demo-clean&demo-theme=dark&demo-gallery=a%20b#/mail?layout=x'
    );
    applyTo(url, [['demo-focus', 'stage']]);
    expect(url.search).toBe('?demo-clean&demo-gallery=a%20b&demo-focus=stage');
    expect(url.hash).toBe('#/mail?layout=x');
  });

  it('leaves a plain address plain', () => {
    const url = new URL('https://example.test/demo/?demo-theme=dark#/mail');
    applyTo(url, []);
    expect(url.href).toBe('https://example.test/demo/#/mail');
  });
});

describe('stripUrlState', () => {
  it('drops state and one-shot actions, keeps the rest', () => {
    const url = stripUrlState(
      new URL(
        'https://example.test/demo/?demo-brand=kira&demo-reset&demo-locale=de&wt-intro&demo-scheme=dark#/a'
      )
    );
    expect(url.search).toBe('?demo-scheme=dark');
    expect(url.hash).toBe('#/a');
  });
});

describe('shareableUrl', () => {
  it('keeps state and view, drops the tools, actions and frame keys', () => {
    const url = shareableUrl(
      new URL(
        'https://example.test/demo/?demo-brand=kira&demo-tools&demo-reset&demo-locale=de&demo-tour=x&demo-frame=phone&demo-clean&demo-theme=dark#/mail?layout=a'
      )
    );
    expect(url.search).toBe(
      '?demo-brand=kira&demo-locale=de&demo-clean&demo-theme=dark'
    );
    expect(url.hash).toBe('#/mail?layout=a');
  });

  it('leaves the plain page plain', () => {
    expect(
      shareableUrl(new URL('https://example.test/demo/?demo-tools#/home')).href
    ).toBe('https://example.test/demo/#/home');
  });
});

describe('isFramedDocument', () => {
  it('is true for an address with a frame key', () => {
    expect(isFramedDocument()).toBe(false);
    for (const key of [
      'demo-frame',
      'demo-sim',
      'demo-variant-frame',
      'demo-frame-onboarding',
    ]) {
      history.replaceState(null, '', `/?${key}=1`);
      expect(isFramedDocument()).toBe(true);
    }
  });
});
