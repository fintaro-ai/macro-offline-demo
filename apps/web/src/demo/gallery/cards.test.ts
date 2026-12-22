import { describe, expect, it } from 'vitest';
import { DEMO_FOCUS_PARAM, focusModeRequest } from '../focus/mode';
import { DEMO_LOCALE_PARAM, DEMO_START_PARAM } from '../lifecycle';
import {
  brandRequestId,
  DEMO_BRAND_PARAM,
} from '../studio/engine/brand-request';
import {
  DEMO_LOGO_PARAM,
  logoVariantRequest,
} from '../studio/engine/logo-request';
import { themeRequest } from '../studio/engine/theme-request';
import { isVariant, VARIANTS } from '../variants/registry';
import { DEMO_UI_PARAM, uiRequest } from '../variants/ui-request';
import {
  ALL_FILTER,
  filterCards,
  GALLERY_BRANDS,
  GALLERY_CARDS,
  GALLERY_THEMES,
  GALLERY_UIS,
  type GalleryCard,
  galleryLink,
  shownDevices,
} from './cards';

const HREF = 'https://example.test/demo/?demo-gallery#/demo-gallery';

function card(id: string): GalleryCard {
  const found = GALLERY_CARDS.find((entry) => entry.id === id);
  if (!found) throw new Error(`no card ${id}`);
  return found;
}

function params(link: string): URLSearchParams {
  return new URL(link).searchParams;
}

describe('gallery cards', () => {
  it('lists every interface, brand and colour mode once', () => {
    const kits = GALLERY_CARDS.filter((entry) => entry.section === 'kits');
    expect(kits).toHaveLength(
      GALLERY_UIS.length * GALLERY_BRANDS.length * GALLERY_THEMES.length
    );
    for (const ui of GALLERY_UIS) {
      for (const brand of GALLERY_BRANDS) {
        for (const theme of GALLERY_THEMES) {
          expect(
            kits.filter(
              (entry) =>
                entry.ui === ui &&
                entry.brand === brand &&
                entry.theme === theme
            )
          ).toHaveLength(1);
        }
      }
    }
  });

  it('lists every registered variant and Macro itself', () => {
    expect(GALLERY_UIS).toEqual([
      ...VARIANTS.map((variant) => variant.id),
      'macro',
    ]);
    expect(GALLERY_UIS).toContain('warmthunder');
    expect(GALLERY_UIS).toContain('warmthunder-tabs');
  });

  it('has the classic logo for each brand, and every focus mode with the onboarding', () => {
    expect(
      GALLERY_CARDS.filter((entry) => entry.section === 'logo').map(
        (entry) => `${entry.brand}-${entry.theme}-${entry.logo}`
      )
    ).toEqual([
      'kira-light-classic',
      'kira-dark-classic',
      'fintaro-light-classic',
      'fintaro-dark-classic',
    ]);
    const starts = GALLERY_CARDS.filter((entry) => entry.section === 'start');
    expect(new Set(starts.map((entry) => entry.focus))).toEqual(
      new Set(['classic', 'reveal', 'focus', 'stage', 'quiet'])
    );
    expect(starts.every((entry) => entry.start === 'onboarding')).toBe(true);
  });

  it('gives every card a unique id that is safe as a file name', () => {
    const ids = GALLERY_CARDS.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
  });

  it('opens the Warmthunder window desktop under Kira in dark, in German', () => {
    expect(galleryLink(HREF, card('kits-warmthunder-kira-dark'), 'de')).toBe(
      'https://example.test/demo/?demo-preset=original&demo-clean&demo-brand=kira&demo-start=signed-in&demo-locale=de&demo-theme=dark&demo-focus=classic&demo-ui=warmthunder&workspace-shell=off'
    );
  });

  it('names the defaults, so a choice an earlier card stored never leaks in', () => {
    const plain = params(
      galleryLink(HREF, card('kits-macro-macro-light'), 'en')
    );
    expect(plain.get(DEMO_UI_PARAM)).toBe('macro');
    expect(plain.get(DEMO_BRAND_PARAM)).toBe('macro');
    expect(plain.get(DEMO_FOCUS_PARAM)).toBe('classic');
    expect(plain.get(DEMO_START_PARAM)).toBe('signed-in');
    expect(plain.get(DEMO_LOCALE_PARAM)).toBe('en');
    // A card shows Macro's interface, whatever theme the viewer stored.
    expect(plain.get('workspace-shell')).toBe('off');
    // Original Macro has no kit logo to place.
    expect(plain.has(DEMO_LOGO_PARAM)).toBe(false);

    const branded = params(
      galleryLink(HREF, card('kits-macro-fintaro-light'), 'en')
    );
    expect(branded.get(DEMO_BRAND_PARAM)).toBe('fintaro-workspace');
    expect(branded.get(DEMO_LOGO_PARAM)).toBe('workspace');

    const classic = params(
      galleryLink(HREF, card('logo-classic-kira-dark'), 'de')
    );
    expect(classic.get(DEMO_LOGO_PARAM)).toBe('classic');

    const reveal = params(
      galleryLink(HREF, card('start-onboarding-reveal-kira-light'), 'de')
    );
    expect(reveal.get(DEMO_START_PARAM)).toBe('onboarding');
    expect(reveal.get(DEMO_FOCUS_PARAM)).toBe('reveal');
  });

  it('builds links the demo understands, from its own folder, with no route', () => {
    for (const entry of GALLERY_CARDS) {
      const link = galleryLink(HREF, entry, 'de');
      const url = new URL(link);
      expect(`${url.origin}${url.pathname}`).toBe('https://example.test/demo/');
      expect(url.hash).toBe('');
      expect(url.searchParams.has('demo-gallery')).toBe(false);
      expect(url.searchParams.has('demo-tools')).toBe(false);
      const ui = uiRequest(url.searchParams.get(DEMO_UI_PARAM));
      expect(ui?.kind).toBe(entry.ui === 'macro' ? 'macro' : 'variant');
      if (entry.ui !== 'macro') expect(isVariant(entry.ui)).toBe(true);
      expect(brandRequestId(url.searchParams.get(DEMO_BRAND_PARAM))).toBe(
        { macro: 'macro-original', kira: 'kira', fintaro: 'fintaro-workspace' }[
          entry.brand
        ]
      );
      expect(themeRequest(url.searchParams.get('demo-theme'))).toBe(
        entry.theme
      );
      expect(focusModeRequest(url.searchParams.get(DEMO_FOCUS_PARAM))).toBe(
        entry.focus
      );
      expect(url.searchParams.get(DEMO_START_PARAM)).toBe(entry.start);
      const logo = url.searchParams.get(DEMO_LOGO_PARAM);
      expect(logo === null ? undefined : logoVariantRequest(logo)).toBe(
        entry.logo
      );
    }
  });

  it('filters by interface, brand and colour mode; the device picks the shots', () => {
    expect(filterCards(GALLERY_CARDS, ALL_FILTER)).toHaveLength(
      GALLERY_CARDS.length
    );
    const tabsKira = filterCards(GALLERY_CARDS, {
      ...ALL_FILTER,
      ui: 'warmthunder-tabs',
      brand: 'kira',
    });
    expect(tabsKira.map((entry) => entry.id)).toEqual([
      'kits-warmthunder-tabs-kira-light',
      'kits-warmthunder-tabs-kira-dark',
    ]);
    const dark = filterCards(GALLERY_CARDS, { ...ALL_FILTER, theme: 'dark' });
    expect(dark.every((entry) => entry.theme === 'dark')).toBe(true);
    expect(
      filterCards(GALLERY_CARDS, { ...ALL_FILTER, device: 'phone' })
    ).toHaveLength(GALLERY_CARDS.length);
    expect(shownDevices(ALL_FILTER)).toEqual(['desktop', 'phone']);
    expect(shownDevices({ ...ALL_FILTER, device: 'phone' })).toEqual(['phone']);
  });
});
