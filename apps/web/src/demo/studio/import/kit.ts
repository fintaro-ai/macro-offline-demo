import type { BrandKitDraft } from '../engine/derive';
import type { BrandKit, BrandLogo, FontRef } from '../engine/types';
import {
  type BundledFontId,
  bundledFont,
  bundledFontRef,
  findBundledFont,
  normalizeFontName,
} from '../fonts';
import type { BundledFont } from '../fonts/types';
import type { GenericFamily } from './font-names';
import type { IconLink, LogoCandidate, PageInfo } from './page';
import type { Palette } from './palette';
import type { FontUsage, StyleFacts } from './styles';

/** A logo or icon file, already inlined. */
export type InlinedAsset = {
  svg?: string;
  dataUrl?: string;
  width?: number;
  height?: number;
  aspect?: number;
  /** Every paint colour is light: a variant for dark backgrounds. */
  light?: boolean;
  /** For a light `currentColor` logo: the same drawing in a dark colour. */
  darkVariant?: InlinedAsset;
};

export type FontSlot = 'heading' | 'body' | 'mono';

/**
 * What the importer decided and why, for the studio to show next to the
 * result. Structured, not prose: the studio renders each kind with `t()`.
 */
export type ImportNote =
  | { kind: 'fontSubstituted'; slot: FontSlot; found: string; used: string }
  | { kind: 'fontSystem'; slot: FontSlot; used: string }
  | { kind: 'fontDefault'; slot: FontSlot; used: string }
  | { kind: 'logoText'; text: string }
  | { kind: 'logoFound'; slot: keyof BrandKit['logos']; from: string }
  | { kind: 'primaryFrom'; source: Palette['primarySource'] }
  | { kind: 'assetFailed'; url: string }
  | { kind: 'stylesheetFailed'; url: string };

export type BuildKitInput = {
  page: PageInfo;
  styles: StyleFacts;
  palette: Palette;
  /** Inlined files by logo candidate key or icon URL. */
  assets: ReadonlyMap<string, InlinedAsset>;
  /** Icons from the web manifest, already resolved. */
  manifestIcons: readonly IconLink[];
  manifestName?: string;
  notes: ImportNote[];
  now: Date;
  id?: string;
};

// Common commercial and system faces → the bundled family closest in feel.
// Keys are `normalizeFontName` output.
const LOOKALIKES: Readonly<Record<string, BundledFontId>> = {
  systemui: 'inter',
  helvetica: 'inter',
  helveticaneue: 'inter',
  arial: 'inter',
  neuehaasgrotesk: 'inter',
  neuehaasunica: 'inter',
  neuemontreal: 'inter',
  suisseintl: 'inter',
  sohne: 'inter',
  aktivgrotesk: 'inter',
  graphik: 'inter',
  sfpro: 'inter',
  sfprotext: 'inter',
  sfprodisplay: 'inter',
  segoeui: 'inter',
  geist: 'inter',
  circular: 'dm-sans',
  circularstd: 'dm-sans',
  cerapro: 'dm-sans',
  euclidcircular: 'dm-sans',
  euclidcirculara: 'dm-sans',
  gilroy: 'plus-jakarta-sans',
  ttcommons: 'plus-jakarta-sans',
  ttnorms: 'plus-jakarta-sans',
  ttnormspro: 'plus-jakarta-sans',
  hedvigletterssans: 'plus-jakarta-sans',
  productsans: 'figtree',
  googlesans: 'figtree',
  avenir: 'figtree',
  avenirnext: 'figtree',
  proximanova: 'figtree',
  futura: 'outfit',
  futurapt: 'outfit',
  sofiapro: 'outfit',
  brandongrotesque: 'outfit',
  gotham: 'montserrat',
  generalsans: 'manrope',
  satoshi: 'manrope',
  aspekta: 'manrope',
  aeonik: 'manrope',
  clashgrotesk: 'space-grotesk',
  clashdisplay: 'space-grotesk',
  neuemachina: 'space-grotesk',
  cabinetgrotesk: 'bricolage-grotesque',
  georgia: 'merriweather',
  times: 'libre-baskerville',
  timesnewroman: 'libre-baskerville',
  tiempos: 'newsreader',
  tiempostext: 'newsreader',
  tiemposheadline: 'newsreader',
  freighttext: 'newsreader',
  sourceserif: 'newsreader',
  sourceserif4: 'newsreader',
  garamond: 'lora',
  ebgaramond: 'lora',
  adobegaramond: 'lora',
  cormorant: 'lora',
  recoleta: 'lora',
  canela: 'playfair-display',
  gtsuper: 'playfair-display',
  saol: 'playfair-display',
  domaine: 'playfair-display',
  freightdisplay: 'playfair-display',
  ivypresto: 'playfair-display',
  uimonospace: 'roboto-mono',
  sfmono: 'jetbrains-mono',
  firacode: 'jetbrains-mono',
  firamono: 'jetbrains-mono',
  sourcecodepro: 'jetbrains-mono',
  spacemono: 'jetbrains-mono',
  geistmono: 'jetbrains-mono',
  cascadiacode: 'jetbrains-mono',
  ubuntumono: 'jetbrains-mono',
};

// The app's own faces, used when the site gives nothing to go on.
const DEFAULT_FONT: Readonly<Record<FontSlot, BundledFontId>> = {
  heading: 'inter',
  body: 'inter',
  mono: 'roboto-mono',
};

const GENERIC_DEFAULT: Readonly<Record<GenericFamily, BundledFontId>> = {
  'sans-serif': 'inter',
  serif: 'newsreader',
  monospace: 'roboto-mono',
};

function looksMonospace(
  family: string,
  generic: GenericFamily | undefined
): boolean {
  const bundled = findBundledFont(family);
  if (bundled) return bundled.category === 'monospace';
  return (
    generic === 'monospace' || /mono|code|courier|consol|menlo/i.test(family)
  );
}

/** How much a usage in one role counts for another slot. */
function roleFactor(role: FontUsage['role'], slot: FontSlot): number {
  if (role === slot) return 1;
  if (role === 'unknown') return 0.3;
  return 0.1;
}

type RankedFamily = {
  family: string;
  /** The name the site wrote, when an alias (`display`) stood for it. */
  written: string;
  score: number;
  generic?: GenericFamily;
};

/**
 * Ranks the families a site uses for one slot. Usages of one family merge
 * (`Inter` and `Inter Variable`), faces declared under a role name resolve
 * through their file (`display` → Roboto Slab), and a system stack counts
 * half, since it is what a site gets when it picks nothing.
 */
function rankFamilies(
  fonts: readonly FontUsage[],
  slot: FontSlot,
  fontFaceFiles: Readonly<Record<string, string>>
): RankedFamily[] {
  const ranked = new Map<string, RankedFamily>();
  for (const usage of fonts) {
    const fromFile = fontFaceFiles[usage.family];
    const family =
      fromFile && findBundledFont(fromFile) ? fromFile : usage.family;
    if (looksMonospace(family, usage.generic) !== (slot === 'mono')) continue;

    const system = family === 'system-ui' || family === 'ui-monospace';
    const score =
      usage.weight * roleFactor(usage.role, slot) * (system ? 0.5 : 1);
    const identity = findBundledFont(family)?.id ?? normalizeFontName(family);
    const entry = ranked.get(identity);
    if (entry) {
      entry.score += score;
      entry.generic ??= usage.generic;
      continue;
    }
    ranked.set(identity, {
      family,
      written: usage.family,
      score,
      generic: usage.generic,
    });
  }
  return [...ranked.values()].sort((a, b) => b.score - a.score);
}

function fontFor(
  styles: StyleFacts,
  slot: FontSlot,
  notes: ImportNote[]
): { ref: FontRef; font: BundledFont; found?: string } {
  const [best] = rankFamilies(styles.fonts, slot, styles.fontFaceFiles);
  if (!best) {
    const font = bundledFont(DEFAULT_FONT[slot]);
    notes.push({ kind: 'fontDefault', slot, used: font.family });
    return { ref: bundledFontRef(font), font };
  }

  const bundled = findBundledFont(best.family);
  if (bundled)
    return { ref: bundledFontRef(bundled), font: bundled, found: best.written };

  const lookalike = LOOKALIKES[normalizeFontName(best.family)];
  const genericFallback = best.generic
    ? GENERIC_DEFAULT[best.generic]
    : undefined;
  const font = bundledFont(lookalike ?? genericFallback ?? DEFAULT_FONT[slot]);
  if (best.family === 'system-ui' || best.family === 'ui-monospace') {
    notes.push({ kind: 'fontSystem', slot, used: font.family });
  } else {
    notes.push({
      kind: 'fontSubstituted',
      slot,
      found: best.family,
      used: font.family,
    });
  }
  return { ref: bundledFontRef(font), font, found: best.written };
}

function logoFromAsset(asset: InlinedAsset): BrandLogo {
  return {
    svg: asset.svg,
    dataUrl: asset.svg ? undefined : asset.dataUrl,
    width: asset.width,
    height: asset.height,
  };
}

type LogoShape = 'wide' | 'mark';

function shapeOf(
  candidate: LogoCandidate,
  asset: InlinedAsset
): LogoShape | undefined {
  const aspect = asset.aspect ?? candidate.aspect;
  if (aspect === undefined) return undefined;
  if (aspect >= 1.6) return 'wide';
  if (aspect >= 0.6) return 'mark';
  return undefined;
}

/** The best icon link for a slot: SVG first, then the largest raster. */
function bestIcon(
  icons: readonly IconLink[],
  minimum: number,
  assets: ReadonlyMap<string, InlinedAsset>
): IconLink | undefined {
  return [...icons]
    .filter(
      (icon) =>
        icon.rel !== 'mask-icon' &&
        assets.has(icon.url) &&
        icon.largest >= minimum
    )
    .sort((a, b) => {
      const aSvg = Boolean(assets.get(a.url)?.svg);
      const bSvg = Boolean(assets.get(b.url)?.svg);
      if (aSvg !== bSvg) return aSvg ? -1 : 1;
      return b.largest - a.largest;
    })[0];
}

/** Puts the page's logo pictures into the wordmark, inverted and icon slots. */
function assignPageLogos(input: BuildKitInput, logos: BrandKit['logos']): void {
  const { page, assets, notes } = input;
  for (const candidate of page.logos) {
    const asset = assets.get(candidate.key);
    if (!asset) continue;

    const shape =
      shapeOf(candidate, asset) ?? (logos.wordmark ? undefined : 'wide');
    const source = candidate.url ?? 'inline-svg';
    // A light logo's dark twin serves light surfaces like any dark logo.
    const dark = asset.light ? asset.darkVariant : asset;

    if (shape === 'wide' && asset.light && !logos.inverted) {
      logos.inverted = logoFromAsset(asset);
      notes.push({ kind: 'logoFound', slot: 'inverted', from: source });
    }
    if (shape === 'wide' && dark && !logos.wordmark) {
      logos.wordmark = logoFromAsset(dark);
      notes.push({ kind: 'logoFound', slot: 'wordmark', from: source });
    } else if (shape === 'mark' && dark && !logos.icon) {
      logos.icon = logoFromAsset(dark);
      notes.push({ kind: 'logoFound', slot: 'icon', from: source });
    }
  }
}

/** Fills the favicon and app icon slots from the page's and manifest's icons. */
function assignIcons(input: BuildKitInput, logos: BrandKit['logos']): void {
  const { page, assets, notes } = input;
  const icons = [...page.icons, ...input.manifestIcons];
  const favicon = bestIcon(icons, 0, assets);
  const appIcon192 = bestIcon(icons, 150, assets);
  const appIcon512 = bestIcon(icons, 400, assets);
  const iconAsset = (icon: IconLink | undefined) =>
    icon ? assets.get(icon.url) : undefined;

  const faviconAsset = iconAsset(favicon);
  if (faviconAsset) logos.favicon = logoFromAsset(faviconAsset);
  const app192 = iconAsset(appIcon192);
  if (app192) logos.appIcon192 = logoFromAsset(app192);
  const app512 = iconAsset(appIcon512);
  if (app512) logos.appIcon512 = logoFromAsset(app512);

  // No logo mark on the page: the app icon (or favicon) stands in for it.
  const fallbackIcon = appIcon192 ?? favicon;
  const fallbackAsset = iconAsset(fallbackIcon);
  if (!logos.icon && fallbackIcon && fallbackAsset) {
    logos.icon = logoFromAsset(fallbackAsset);
    notes.push({ kind: 'logoFound', slot: 'icon', from: fallbackIcon.url });
  }
}

function pickLogos(
  input: BuildKitInput,
  appName: string,
  heading: BundledFont
): BrandKit['logos'] {
  const logos: BrandKit['logos'] = {};
  assignPageLogos(input, logos);
  assignIcons(input, logos);

  // Without a logo file the name, set in the heading font, is the wordmark.
  if (!logos.wordmark) {
    logos.wordmark = {
      wordmark: {
        text: appName,
        fontFamily: heading.cssFamily,
        weight: 700,
        case: 'as-is',
      },
    };
    input.notes.push({ kind: 'logoText', text: appName });
  }
  return logos;
}

const TITLE_SEPARATORS = /\s+[|\u2013\u2014\u00b7:\u2022-]\s+/;

function titleSegments(title: string | undefined): string[] {
  return (title ?? '')
    .split(TITLE_SEPARATORS)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** The site's own name: og:site_name, application-name, manifest, the title's brand part, the host. */
function appNameOf(page: PageInfo, manifestName: string | undefined): string {
  const direct = page.siteName ?? page.applicationName ?? manifestName;
  if (direct) return direct.trim();

  const segments = titleSegments(page.title);
  const byBrand = segments.find((segment) =>
    page.brandWords.some((word) => segment.toLowerCase().includes(word))
  );
  if (byBrand) return byBrand;

  const host = page.brandWords[0];
  if (host) return host.charAt(0).toUpperCase() + host.slice(1);
  return segments[0] ?? 'Brand';
}

/** A short line that says what the brand does: the hero headline, else the title or description. */
function claimOf(page: PageInfo, appName: string): string | undefined {
  const lowerName = appName.toLowerCase();
  const headline = page.headline?.trim();
  const headlineWords = headline ? headline.split(/\s+/).length : 0;
  if (headline && headlineWords >= 3 && headline.length <= 90) return headline;

  const fromTitle = titleSegments(page.title).find(
    (segment) =>
      !segment.toLowerCase().includes(lowerName) && segment.length >= 8
  );
  const text = fromTitle ?? page.description;
  if (!text) return undefined;
  if (text.length <= 90) return text;

  const cut = text.slice(0, 90);
  return `${cut.slice(0, cut.lastIndexOf(' '))}\u2026`;
}

function claimOfLanguage(
  text: string | undefined,
  lang: 'de' | 'en'
): BrandKit['claim'] {
  if (!text) return undefined;
  return lang === 'de' ? { de: text } : { en: text };
}

function slugOf(text: string): string {
  return (
    text
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'brand'
  );
}

// Weight of pill-shaped button rules above which a site counts as using pills.
const PILL_CONTROLS_MINIMUM = 5;

/** The site's card and control radius, kept to the range the app's controls work with. */
function radiusOf(styles: StyleFacts): number {
  // The weighted median of control and card radii: sites mix many values,
  // and the median is the one that reads as "their" rounding.
  const usable = styles.radii
    .filter((entry) => entry.px >= 2 && entry.px <= 24)
    .sort((a, b) => a.px - b.px);
  if (usable.length === 0) return 8;

  const total = usable.reduce((sum, entry) => sum + entry.weight, 0);
  let seen = 0;
  for (const entry of usable) {
    seen += entry.weight;
    if (seen >= total / 2) return Math.round(entry.px);
  }
  return Math.round(usable[usable.length - 1].px);
}

function shadowOf(styles: StyleFacts): BrandKit['shape']['shadow'] {
  if (styles.shadowWeight < 2) return 'none';
  if (styles.shadowWeight < 20) return 'soft';
  return 'default';
}

/** Turns the page, its styles and the chosen palette into a kit draft. */
export function buildBrandKitDraft(input: BuildKitInput): BrandKitDraft {
  const { page, styles, palette, notes, now } = input;
  const appName = appNameOf(page, input.manifestName);

  const heading = fontFor(styles, 'heading', notes);
  const body = fontFor(styles, 'body', notes);
  const mono = fontFor(styles, 'mono', notes);
  notes.push({ kind: 'primaryFrom', source: palette.primarySource });

  const claimText = claimOf(page, appName);
  const lang = page.lang === 'de' ? 'de' : 'en';
  const timestamp = now.toISOString();
  const headingWeight = styles.headingWeights[0]?.value;

  return {
    schema: 'macro-demo-brandkit/1',
    id: input.id ?? slugOf(appName),
    name: appName,
    appName,
    claim: claimOfLanguage(claimText, lang),
    status: 'imported',
    source: { kind: 'website', url: page.url, importedAt: timestamp },
    logos: pickLogos(input, appName, heading.font),
    colors: palette.colors,
    typography: {
      heading: heading.ref,
      body: body.ref,
      mono: mono.ref,
      baseSize: 14,
      headingWeight:
        headingWeight && headingWeight >= 300 ? headingWeight : 600,
      bodyWeight: 400,
    },
    shape: {
      radius: radiusOf(styles),
      density: 'default',
      borderWidth: 1,
      shadow: shadowOf(styles),
      // Pill buttons are the app's default; a site with cornered buttons
      // keeps its corners.
      controls:
        styles.pillControls >= PILL_CONTROLS_MINIMUM ? 'pill' : 'rounded',
    },
    extras: {
      importer: {
        version: 1,
        title: page.title,
        lang: page.lang,
        themeColors: page.themeColors.map((entry) => entry.hex),
        surfaces: {
          background: palette.background,
          text: palette.text,
          darkBackground: palette.darkBackground,
          darkText: palette.darkText,
        },
        swatches: palette.swatches,
        fonts: styles.fonts.slice(0, 8).map((usage) => ({
          family: usage.family,
          role: usage.role,
          weight: Math.round(usage.weight * 10) / 10,
          bundled: findBundledFont(usage.family)?.id,
        })),
        detectedFonts: {
          heading: heading.found,
          body: body.found,
          mono: mono.found,
        },
        radii: styles.radii.slice(0, 6).map((entry) => entry.px),
        pillControls: styles.pillControls > 0,
        hasDarkStyles: styles.hasDarkStyles,
        logoCandidates: page.logos.slice(0, 6).map((candidate) => ({
          kind: candidate.kind,
          url: candidate.url,
          score: Math.round(candidate.score * 10) / 10,
          reasons: candidate.reasons,
        })),
        notes,
      },
    },
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}
