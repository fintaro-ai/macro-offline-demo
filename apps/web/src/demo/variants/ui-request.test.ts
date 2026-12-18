import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOCAL_STORAGE_WORLD_PREFIX } from '../store/persistence';
import { variantAllowed } from './access';
import {
  applyUiBootParam,
  DEMO_UI_STORAGE_KEY,
  DEMO_UI_THEME_KEY,
  requestedUiKit,
  takeUiKitTheme,
  uiRequest,
} from './ui-request';

function visit(search: string, hash = '#/home'): void {
  history.replaceState(null, '', `/demo/${search}${hash}`);
}

afterEach(() => {
  localStorage.clear();
  visit('');
});

describe('uiRequest', () => {
  it('reads a known variant, in any case', () => {
    expect(uiRequest('warmthunder')).toEqual({
      kind: 'variant',
      id: 'warmthunder',
    });
    expect(uiRequest(' Warmthunder ')).toEqual({
      kind: 'variant',
      id: 'warmthunder',
    });
  });

  it('reads the words that go back to Macro', () => {
    for (const word of ['macro', 'original', 'off', 'none', '0']) {
      expect(uiRequest(word)).toEqual({ kind: 'macro' });
    }
  });

  it('reads nothing else', () => {
    expect(uiRequest('')).toBeUndefined();
    expect(uiRequest(null)).toBeUndefined();
    expect(uiRequest('some-other-kit')).toBeUndefined();
  });
});

describe('applyUiBootParam', () => {
  it('opens the variant route on a page without one, remembers it and keeps the parameter', () => {
    for (const hash of ['', '#', '#/']) {
      localStorage.clear();
      visit('?demo-ui=warmthunder&demo-locale=de', hash);
      applyUiBootParam();

      expect(location.search).toBe('?demo-ui=warmthunder&demo-locale=de');
      expect(location.hash).toBe('#/variants/warmthunder');
      expect(requestedUiKit()).toBe('warmthunder');
    }
  });

  it('keeps the route a reload or a copied address shows', () => {
    visit('?demo-ui=warmthunder', '#/variants/warmthunder?wt-tab=calendar');
    applyUiBootParam();
    expect(location.hash).toBe('#/variants/warmthunder?wt-tab=calendar');

    visit('?demo-ui=warmthunder', '#/mail');
    applyUiBootParam();
    expect(location.search).toBe('?demo-ui=warmthunder');
    expect(location.hash).toBe('#/mail');
    expect(requestedUiKit()).toBe('warmthunder');
  });

  it('applies the same address again without writing anything', () => {
    visit('?demo-ui=warmthunder&demo-theme=dark', '');
    applyUiBootParam();
    expect(takeUiKitTheme()).toBe('dark');
    const replace = vi.spyOn(history, 'replaceState');
    try {
      applyUiBootParam();
      expect(replace).not.toHaveBeenCalled();
    } finally {
      replace.mockRestore();
    }
    expect(localStorage.getItem(DEMO_UI_STORAGE_KEY)).toBe('warmthunder');
  });

  it('keeps it under the world prefix, so a demo reset forgets it', () => {
    expect(DEMO_UI_STORAGE_KEY.startsWith(LOCAL_STORAGE_WORLD_PREFIX)).toBe(
      true
    );
  });

  it('forgets the variant for ?demo-ui=macro, drops the parameter and leaves the route', () => {
    localStorage.setItem(DEMO_UI_STORAGE_KEY, 'warmthunder');
    localStorage.setItem(DEMO_UI_THEME_KEY, 'dark');
    visit('?demo-ui=macro', '#/mail');
    applyUiBootParam();

    expect(location.search).toBe('');
    expect(location.hash).toBe('#/mail');
    expect(localStorage.getItem(DEMO_UI_STORAGE_KEY)).toBeNull();
    expect(takeUiKitTheme()).toBeUndefined();
  });

  it('drops an unknown value and changes nothing else', () => {
    visit('?demo-ui=elsewhere', '#/mail');
    applyUiBootParam();

    expect(location.search).toBe('');
    expect(location.hash).toBe('#/mail');
    expect(requestedUiKit()).toBeUndefined();
  });

  it('does nothing without the parameter', () => {
    visit('?demo-tools', '#/mail');
    applyUiBootParam();

    expect(location.search).toBe('?demo-tools');
    expect(location.hash).toBe('#/mail');
  });

  it("hands a new kit link's colour mode to the kit, once, and leaves the parameter", () => {
    visit('?demo-ui=warmthunder&demo-theme=dark', '');
    applyUiBootParam();

    // The app's own colour mode reads it next (`theme-request.ts`).
    expect(location.search).toBe('?demo-ui=warmthunder&demo-theme=dark');
    expect(localStorage.getItem(DEMO_UI_THEME_KEY)).toBe('dark');
    expect(takeUiKitTheme()).toBe('dark');
    expect(takeUiKitTheme()).toBeUndefined();
    expect(localStorage.getItem(DEMO_UI_THEME_KEY)).toBeNull();
  });

  it('takes the colour mode only when the link names another kit than the remembered one', () => {
    visit('?demo-ui=warmthunder&demo-theme=dark', '');
    applyUiBootParam();
    expect(takeUiKitTheme()).toBe('dark');

    // A reload of the same address: the kit keeps the theme set since.
    visit('?demo-ui=warmthunder&demo-theme=dark', '#/variants/warmthunder');
    applyUiBootParam();
    expect(takeUiKitTheme()).toBeUndefined();

    // Another kit: its link's colour mode counts once more.
    visit('?demo-ui=lotse&demo-theme=light', '#/variants/warmthunder');
    applyUiBootParam();
    expect(requestedUiKit()).toBe('lotse');
    expect(takeUiKitTheme()).toBe('light');
  });

  it('forgets an earlier colour mode on a new kit link without one, or a Macro link', () => {
    localStorage.setItem(DEMO_UI_THEME_KEY, 'dark');
    visit('?demo-ui=warmthunder', '#/mail');
    applyUiBootParam();
    expect(localStorage.getItem(DEMO_UI_THEME_KEY)).toBeNull();

    localStorage.setItem(DEMO_UI_THEME_KEY, 'dark');
    visit('?demo-ui=macro&demo-theme=light', '#/mail');
    applyUiBootParam();
    expect(takeUiKitTheme()).toBeUndefined();
  });

  it('keeps the colour mode under the world prefix too', () => {
    expect(DEMO_UI_THEME_KEY.startsWith(LOCAL_STORAGE_WORLD_PREFIX)).toBe(true);
  });
});

describe('variantAllowed', () => {
  const base = {
    demoMode: true,
    tools: false,
    partShown: true,
    requested: undefined,
  };

  it('opens no variant on the plain demo', () => {
    expect(variantAllowed({ ...base, variant: 'warmthunder' })).toBe(false);
    expect(variantAllowed(base)).toBe(false);
  });

  it('opens every variant with the demo tools', () => {
    expect(
      variantAllowed({ ...base, tools: true, variant: 'warmthunder' })
    ).toBe(true);
    expect(variantAllowed({ ...base, tools: true })).toBe(true);
  });

  it('opens the variant a ?demo-ui link asked for, without tools', () => {
    expect(
      variantAllowed({
        ...base,
        requested: 'warmthunder',
        variant: 'warmthunder',
      })
    ).toBe(true);
    // ... but does not offer the variants list as a demo tool.
    expect(variantAllowed({ ...base, requested: 'warmthunder' })).toBe(false);
    expect(
      variantAllowed({ ...base, requested: 'warmthunder', variant: 'other' })
    ).toBe(false);
  });

  it('opens nothing outside a demo build or with the part hidden', () => {
    const asked = {
      ...base,
      tools: true,
      requested: 'warmthunder',
      variant: 'warmthunder',
    };
    expect(variantAllowed({ ...asked, demoMode: false })).toBe(false);
    expect(variantAllowed({ ...asked, partShown: false })).toBe(false);
  });
});
