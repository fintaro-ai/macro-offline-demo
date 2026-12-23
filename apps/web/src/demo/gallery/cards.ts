/**
 * The gallery's cards (`?demo-gallery`, `gallery-page.tsx`): every
 * combination of UI kit variant, brand, colour mode, logo header and start
 * the demo offers, each with the exact link that opens it. Plain data plus
 * `demoLink`, so the screenshot script (`scripts/gallery-shots.ts`) lists the
 * same cards the page shows.
 *
 * A card's link names every choice explicitly, also the defaults
 * (`demo-ui=macro`, `demo-brand=macro`, `demo-focus=classic`,
 * `demo-logo=workspace`, `demo-start=signed-in`, `workspace-shell=off`): the
 * demo remembers those choices for the viewer, so a link that left one out
 * would open whatever an earlier card or link stored.
 */
import type { TranslationKey } from '@app/lib/i18n';
import type { DemoFocusMode } from '../focus/mode';
import { ORIGINAL_CHOICE } from '../settings/choice';
import { type DemoLinkOptions, demoLink } from '../settings/link';
import type { DemoLogoVariant } from '../studio/engine/logo-request';
import { VARIANTS } from '../variants/registry';

/**
 * The interface: a UI kit variant's id (`variants/registry.ts`, so a new
 * variant gets its cards without a change here) or `macro`, Macro's own.
 */
export type GalleryUi = string;
export type GalleryBrand = 'macro' | 'kira' | 'fintaro';
export type GalleryTheme = 'light' | 'dark';
export type GalleryDevice = 'desktop' | 'phone';
/** The page's groups: the kits, the logo header, onboarding and focus. */
export type GallerySection = 'kits' | 'logo' | 'start';
export type GalleryStart = 'signed-in' | 'onboarding';

export type GalleryCard = {
  /** Stable: screenshot files and the manifest are named by it. */
  id: string;
  section: GallerySection;
  ui: GalleryUi;
  brand: GalleryBrand;
  theme: GalleryTheme;
  /** Only where a kit's logo sits in Macro's sidebar (Macro's interface, a kit). */
  logo?: DemoLogoVariant;
  start: GalleryStart;
  focus: DemoFocusMode;
};

/** Macro's own interface, beside the UI kit variants. */
export const MACRO_UI = 'macro';

export const GALLERY_UIS: readonly GalleryUi[] = [
  ...VARIANTS.map((variant) => variant.id),
  MACRO_UI,
];
export const GALLERY_BRANDS: readonly GalleryBrand[] = [
  'macro',
  'kira',
  'fintaro',
];
export const GALLERY_THEMES: readonly GalleryTheme[] = ['light', 'dark'];
export const GALLERY_DEVICES: readonly GalleryDevice[] = ['desktop', 'phone'];
export const GALLERY_SECTIONS: readonly GallerySection[] = [
  'kits',
  'logo',
  'start',
];

/** The Branding Studio kit id a brand's link carries (`?demo-brand=`). */
export const GALLERY_BRAND_IDS: Record<GalleryBrand, string> = {
  macro: 'macro',
  kira: 'kira',
  fintaro: 'fintaro-workspace',
};

/** The focus modes shown with the onboarding, `classic` first. */
const START_FOCUS: readonly DemoFocusMode[] = [
  'classic',
  'reveal',
  'focus',
  'stage',
  'quiet',
];

type Label = { label: TranslationKey; hint: TranslationKey };

/** What an interface is called and how it is described. */
export function uiLabel(ui: GalleryUi): Label {
  const variant = VARIANTS.find((entry) => entry.id === ui);
  return variant
    ? { label: variant.nameKey, hint: variant.hintKey }
    : { label: 'demoGallery.uiMacro', hint: 'demoGallery.uiMacroHint' };
}

export const BRAND_LABELS: Record<GalleryBrand, TranslationKey> = {
  macro: 'demoGallery.brandMacro',
  kira: 'demoGallery.brandKira',
  fintaro: 'demoGallery.brandFintaro',
};

export const THEME_LABELS: Record<GalleryTheme, TranslationKey> = {
  light: 'demoGallery.themeLight',
  dark: 'demoGallery.themeDark',
};

export const DEVICE_LABELS: Record<GalleryDevice, TranslationKey> = {
  desktop: 'demoGallery.deviceDesktop',
  phone: 'demoGallery.devicePhone',
};

export const SECTION_LABELS: Record<GallerySection, Label> = {
  kits: {
    label: 'demoGallery.sectionKits',
    hint: 'demoGallery.sectionKitsHint',
  },
  logo: {
    label: 'demoGallery.sectionLogo',
    hint: 'demoGallery.sectionLogoHint',
  },
  start: {
    label: 'demoGallery.sectionStart',
    hint: 'demoGallery.sectionStartHint',
  },
};

export const LOGO_LABELS: Record<DemoLogoVariant, Label> = {
  workspace: {
    label: 'demoGallery.logoWorkspace',
    hint: 'demoGallery.logoWorkspaceHint',
  },
  classic: {
    label: 'demoGallery.logoClassic',
    hint: 'demoGallery.logoClassicHint',
  },
};

/** The onboarding with each focus mode; `classic` is the onboarding alone. */
export const START_LABELS: Record<DemoFocusMode, Label> = {
  classic: {
    label: 'demoGallery.startOnboarding',
    hint: 'demoGallery.startOnboardingHint',
  },
  reveal: { label: 'demoFocus.modeReveal', hint: 'demoFocus.modeRevealHint' },
  focus: { label: 'demoFocus.modeFocus', hint: 'demoFocus.modeFocusHint' },
  stage: { label: 'demoFocus.modeStage', hint: 'demoFocus.modeStageHint' },
  quiet: { label: 'demoFocus.modeQuiet', hint: 'demoFocus.modeQuietHint' },
};

/** A kit's logo header only shows in Macro's sidebar with a kit applied. */
function placesLogo(ui: GalleryUi, brand: GalleryBrand): boolean {
  return ui === MACRO_UI && brand !== 'macro';
}

function buildCards(): GalleryCard[] {
  const cards: GalleryCard[] = [];
  for (const ui of GALLERY_UIS) {
    for (const brand of GALLERY_BRANDS) {
      for (const theme of GALLERY_THEMES) {
        cards.push({
          id: `kits-${ui}-${brand}-${theme}`,
          section: 'kits',
          ui,
          brand,
          theme,
          logo: placesLogo(ui, brand) ? 'workspace' : undefined,
          start: 'signed-in',
          focus: 'classic',
        });
      }
    }
  }
  // The workspace header is every branded Macro card above; here the other.
  for (const brand of GALLERY_BRANDS) {
    if (!placesLogo(MACRO_UI, brand)) continue;
    for (const theme of GALLERY_THEMES) {
      cards.push({
        id: `logo-classic-${brand}-${theme}`,
        section: 'logo',
        ui: MACRO_UI,
        brand,
        theme,
        logo: 'classic',
        start: 'signed-in',
        focus: 'classic',
      });
    }
  }
  for (const focus of START_FOCUS) {
    for (const brand of GALLERY_BRANDS) {
      for (const theme of GALLERY_THEMES) {
        cards.push({
          id: `start-onboarding-${focus}-${brand}-${theme}`,
          section: 'start',
          ui: MACRO_UI,
          brand,
          theme,
          logo: placesLogo(MACRO_UI, brand) ? 'workspace' : undefined,
          start: 'onboarding',
          focus,
        });
      }
    }
  }
  return cards;
}

export const GALLERY_CARDS: readonly GalleryCard[] = buildCards();

/** The page a card's link opens on: this page's address without query or hash. */
export function galleryBase(href: string): string {
  const url = new URL(href);
  url.search = '';
  url.hash = '';
  return url.href;
}

/** What a card's link asks the demo for (`settings/link.ts`). */
export function galleryLinkOptions(
  card: GalleryCard,
  language: string
): DemoLinkOptions {
  return {
    ui: card.ui,
    brand: GALLERY_BRAND_IDS[card.brand],
    theme: card.theme,
    language,
    start: card.start,
    focus: card.focus,
    logo: card.logo,
    workspaceShell: { on: false },
  };
}

/**
 * The link that opens exactly `card`, in `language` (`?demo-locale`), from
 * the demo at `href`. The original parts choice keeps the link the same
 * whatever the viewer switched off.
 */
export function galleryLink(
  href: string,
  card: GalleryCard,
  language: string
): string {
  return demoLink(
    galleryBase(href),
    ORIGINAL_CHOICE,
    galleryLinkOptions(card, language)
  );
}

export type GalleryFilter = {
  ui: GalleryUi | 'all';
  brand: GalleryBrand | 'all';
  theme: GalleryTheme | 'all';
  device: GalleryDevice | 'all';
};

export const ALL_FILTER: GalleryFilter = {
  ui: 'all',
  brand: 'all',
  theme: 'all',
  device: 'all',
};

/** The cards a filter keeps; the device filter only picks the screenshots. */
export function filterCards(
  cards: readonly GalleryCard[],
  filter: GalleryFilter
): GalleryCard[] {
  return cards.filter(
    (card) =>
      (filter.ui === 'all' || card.ui === filter.ui) &&
      (filter.brand === 'all' || card.brand === filter.brand) &&
      (filter.theme === 'all' || card.theme === filter.theme)
  );
}

/** The devices a filter shows screenshots for. */
export function shownDevices(filter: GalleryFilter): readonly GalleryDevice[] {
  return filter.device === 'all' ? GALLERY_DEVICES : [filter.device];
}

/** What a card is called and says: its interface, logo or onboarding, and brand. */
export function cardText(card: GalleryCard): {
  title: TranslationKey;
  hint: TranslationKey;
} {
  if (card.section === 'logo' && card.logo) {
    return {
      title: LOGO_LABELS[card.logo].label,
      hint: LOGO_LABELS[card.logo].hint,
    };
  }
  if (card.section === 'start') {
    return {
      title: START_LABELS[card.focus].label,
      hint: START_LABELS[card.focus].hint,
    };
  }
  const ui = uiLabel(card.ui);
  return { title: ui.label, hint: ui.hint };
}

/** Whether a card opens a UI kit variant, which draws its own live frame. */
export function opensKit(card: GalleryCard): boolean {
  return card.ui !== MACRO_UI;
}
