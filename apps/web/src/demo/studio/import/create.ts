// "Create brand": one call that turns whatever a person has of a brand (a
// website, its page source, a logo file, brand colours, a font) into a
// complete kit, then checks that the brand is recognised at a glance and
// readable, and fixes what fails. The studio's Create brand panel and tests
// call it; it never fetches on its own (see `ResourceFetcher`).
//
// Recognition: the logo is visible top left (the sidebar shows the wordmark,
// the inverted file in dark mode), the brand colour leads (primary buttons,
// links, focus), the brand's font sets headings and the text wordmark.
// Contrast: every text pair reaches 4.5:1 and every UI colour 3:1, in light
// and dark (`CONTRAST_PAIRS`). Each change the check made is reported.

import { toOklch } from '../engine/color';
import { contrastRatio, WCAG } from '../engine/contrast';
import { type BrandKitDraft, completeKit } from '../engine/derive';
import { CONTRAST_PAIRS, contrastMatrix, fixAllPairs } from '../engine/matrix';
import type {
  BrandKit,
  BrandLogo,
  ColorHex,
  ThemeColors,
  ThemeMode,
} from '../engine/types';
import {
  type BundledFontId,
  bundledFont,
  bundledFontRef,
  getBundledFont,
} from '../fonts';
import type { ImportNote } from './kit';
import {
  type BrandImport,
  type BrandImportError,
  importBrandFromHtml,
  importBrandFromUrl,
  normalizeSiteUrl,
  type ResourceFetcher,
} from './site';
import { svgAspect, svgColors, svgUsesCurrentColor } from './svg';

export type BrandColorInput = 'primary' | 'secondary' | 'accent';

/** A logo file someone brought (already sanitized). */
export type BrandLogoInput = {
  logo: BrandLogo;
  /** The brand's own file for dark surfaces; used as it is. */
  inverted?: BrandLogo;
  /**
   * One-colour copies of a raster drawing, which need a canvas, so the
   * caller makes them: white for dark surfaces, black for light ones. Each
   * is used only when the drawing itself cannot be seen there; an SVG logo
   * gets its copies here.
   */
  white?: BrandLogo;
  dark?: BrandLogo;
  /** A square version (favicon, app icon), when the caller made one. */
  icon?: BrandLogo;
  /** The drawing's main colours by area; computed here for SVG when absent. */
  colors?: readonly ColorHex[];
  /** Width / height; read from the SVG when absent. */
  aspect?: number;
};

export type BrandSources = {
  /** The brand's name; else the website's, else its host. */
  name?: string;
  /** The website. Loaded through `fetcher`, or the base for pasted `html`. */
  url?: string;
  /** The website's page source, pasted (offline). */
  html?: string;
  /** Loads the website and its files; the offline studio passes none for pasted source. */
  fetcher?: ResourceFetcher;
  logo?: BrandLogoInput;
  colors?: Partial<Record<BrandColorInput, ColorHex>>;
  /** The brand's font for headings and text; else the website's. */
  font?: BundledFontId;
  id?: string;
  now?: Date;
};

export type CheckStatus = 'pass' | 'fixed' | 'warn';

/** Where the brand colour came from. */
export type PrimarySource = 'input' | 'logo' | 'website' | 'default';

/** Where the headings' font came from. */
export type FontSource = 'input' | 'website' | 'substitute' | 'default';

/** One recognisability or contrast check, structured for `t()`. */
export type BrandCheck =
  | {
      id: 'logo';
      status: CheckStatus;
      /** The weaker of the logo's contrast on the light and the dark sidebar. */
      ratio: number;
      file: boolean;
    }
  | {
      id: 'primary';
      status: CheckStatus;
      source: PrimarySource;
      color: ColorHex;
    }
  | { id: 'font'; status: CheckStatus; source: FontSource; family: string }
  | {
      id: 'contrastText' | 'contrastUi';
      status: CheckStatus;
      /** The weakest pair after the fixes. */
      ratio: number;
      target: number;
      failing: number;
    };

/** One thing the checks changed. */
export type BrandFix =
  | { kind: 'invertedLogo' }
  | { kind: 'darkLogo' }
  | { kind: 'primaryButton' }
  | { kind: 'wordmarkFont'; family: string }
  | {
      kind: 'contrast';
      mode: ThemeMode;
      token: keyof ThemeColors;
      from: ColorHex;
      to: ColorHex;
      before: number;
      after: number;
      target: number;
    };

export type BrandReport = {
  checks: BrandCheck[];
  fixes: BrandFix[];
  /** Set when the website was given but could not be read. */
  websiteError?: BrandImportError;
};

export type CreatedBrand = {
  kit: BrandKit;
  report: BrandReport;
  /** What the website import decided (fonts substituted, logo found …). */
  notes: ImportNote[];
};

// A brand colour that leads should stay itself: hue within this many degrees
// (chromatic colours) and lightness within this OKLCH distance.
const HUE_TOLERANCE = 20;
const LIGHTNESS_TOLERANCE = 0.2;
const CHROMATIC = 0.04;
const DEFAULT_PRIMARY: ColorHex = '#2f5bd3';
const DEFAULT_FONT: BundledFontId = 'inter';
const MONO_FONT: BundledFontId = 'roboto-mono';
// A logo shape at least this wide is a wordmark; narrower ones are marks.
const WORDMARK_ASPECT = 1.6;
// OKLCH lightness above which an uncoloured paint counts as white.
const KNOCKOUT_LIGHTNESS = 0.9;
const WHITE: ColorHex = '#ffffff';
const BLACK: ColorHex = '#000000';

// ---------------------------------------------------------------------------
// SVG recolouring

const PAINT_ATTRIBUTE = /\b(fill|stroke|stop-color|color)=(["'])(.*?)\2/gi;
const PAINT_PROPERTY = /\b(fill|stroke|stop-color|color)\s*:\s*([^;"'}]+)/gi;
const MASK = /<mask\b[\s\S]*?<\/mask>/gi;

function keepsPaint(value: string): boolean {
  return /^(none|transparent|inherit)$/i.test(value.trim());
}

function recolorSegment(markup: string, color: string): string {
  return markup
    .replace(PAINT_ATTRIBUTE, (whole, name, quote, value: string) =>
      keepsPaint(value) ? whole : `${name}=${quote}${color}${quote}`
    )
    .replace(PAINT_PROPERTY, (whole, name, value: string) =>
      keepsPaint(value) ? whole : `${name}:${color}`
    );
}

/**
 * The drawing in one colour: every paint (attributes, style attributes and
 * `<style>` rules, gradients included) becomes `color`, and the root fills
 * with it so unpainted shapes follow. Masks keep their black and white, or
 * their cut-outs would fill in.
 */
export function recolorSvg(svg: string, color: string): string {
  let result = '';
  let last = 0;
  for (const match of svg.matchAll(MASK)) {
    result += recolorSegment(svg.slice(last, match.index), color) + match[0];
    last = match.index + match[0].length;
  }
  result += recolorSegment(svg.slice(last), color);
  return result.replace(/<svg\b([^>]*)>/i, (whole, attributes: string) =>
    /\sfill=/i.test(attributes) ? whole : `<svg${attributes} fill="${color}">`
  );
}

// ---------------------------------------------------------------------------
// Logo

function isFile(logo: BrandLogo | undefined): boolean {
  return Boolean(logo?.svg || logo?.dataUrl);
}

/**
 * The colours a logo paints in: the caller's (raster), its SVG paint, or
 * `undefined` for a drawing in `currentColor` (it takes the text colour).
 * An SVG without any paint is black, as SVG defaults are.
 */
function logoPaint(
  logo: BrandLogo,
  colors?: readonly ColorHex[]
): readonly ColorHex[] | undefined {
  if (colors && colors.length > 0) return colors;
  if (!logo.svg) return colors ?? [];
  if (svgUsesCurrentColor(logo.svg)) return undefined;
  const paint = svgColors(logo.svg).map((color) => color.hex);
  return paint.length > 0 ? paint : ['#000000'];
}

function isLightPaint(paint: readonly ColorHex[] | undefined): boolean {
  return (
    paint !== undefined &&
    paint.length > 0 &&
    paint.every((color) => toOklch(color).l > 0.75)
  );
}

/**
 * Near-white, uncoloured paint. In a logo made for light pages it only shows
 * on the logo's own filled shapes: lettering in a badge, a cut-out.
 */
function isKnockout(color: ColorHex): boolean {
  const { l, c } = toOklch(color);
  return l > KNOCKOUT_LIGHTNESS && c < CHROMATIC;
}

/** How well a logo stands out on `background`: its strongest paint. */
function logoContrast(
  paint: readonly ColorHex[] | undefined,
  background: ColorHex,
  text: ColorHex
): number {
  if (paint === undefined) return contrastRatio(text, background);
  if (paint.length === 0) return 0;
  return Math.max(...paint.map((color) => contrastRatio(color, background)));
}

/**
 * How well every part of a logo's outline stands out on `background`: its
 * weakest paint, leaving out white lettering that sits on the logo's own
 * fills (it is read against them, not against the page).
 */
function outlineContrast(
  paint: readonly ColorHex[] | undefined,
  background: ColorHex,
  text: ColorHex
): number {
  if (paint === undefined) return contrastRatio(text, background);
  const outline = paint.filter((color) => !isKnockout(color));
  const shown = outline.length > 0 ? outline : paint;
  if (shown.length === 0) return 0;
  return Math.min(...shown.map((color) => contrastRatio(color, background)));
}

function textWordmark(name: string, family: string, weight: number): BrandLogo {
  return {
    wordmark: { text: name, fontFamily: family, weight, case: 'as-is' },
  };
}

type LogoPlan = {
  logos: BrandKit['logos'];
  /** Paint of the logo shown on light and on dark surfaces. */
  lightPaint?: readonly ColorHex[];
  darkPaint?: readonly ColorHex[];
  fixes: BrandFix[];
};

/**
 * Puts a logo file into every slot the app shows: the wordmark (top left),
 * a dark-mode file when the drawing cannot be seen on the dark sidebar, and
 * for a square drawing the mark, favicon and app icons too. A light-only
 * drawing is the dark-mode file, and the light-mode wordmark becomes the
 * same drawing in `ink` (SVG) or the caller's black copy (raster).
 *
 * A drawing that already stands out on `dark` keeps its colours in dark
 * mode. One with white lettering on its own fills (a badge) gets no white
 * copy either, since one colour would fill the lettering in; the logo check
 * then warns if its fills fade into the dark sidebar.
 */
function placeLogo(
  input: BrandLogoInput,
  base: BrandKit['logos'],
  ink: ColorHex,
  dark: ThemeColors
): LogoPlan {
  const logos: BrandKit['logos'] = { ...base };
  const fixes: BrandFix[] = [];
  const paint = logoPaint(input.logo, input.colors);
  const aspect =
    input.aspect ??
    (input.logo.svg ? svgAspect(input.logo.svg) : undefined) ??
    (input.logo.width && input.logo.height
      ? input.logo.width / input.logo.height
      : undefined);

  let lightLogo = input.logo;
  let lightPaint = paint;
  let inverted = input.inverted;
  let darkPaint: readonly ColorHex[] | undefined = inverted ? [WHITE] : paint;

  if (isLightPaint(paint)) {
    // White lettering: it is the dark-mode file; light mode needs ink.
    inverted = input.logo;
    darkPaint = paint;
    const darkCopy = input.logo.svg
      ? { ...input.logo, svg: recolorSvg(input.logo.svg, ink) }
      : input.dark;
    if (darkCopy) {
      lightLogo = darkCopy;
      lightPaint = [input.logo.svg ? ink : BLACK];
      fixes.push({ kind: 'darkLogo' });
    }
  } else if (
    !inverted &&
    paint !== undefined &&
    !paint.some(isKnockout) &&
    outlineContrast(paint, dark.background, dark.text) < WCAG.uiComponent
  ) {
    const white = input.logo.svg
      ? { ...input.logo, svg: recolorSvg(input.logo.svg, WHITE) }
      : input.white;
    if (white) {
      inverted = white;
      darkPaint = [WHITE];
      fixes.push({ kind: 'invertedLogo' });
    }
  }

  logos.wordmark = lightLogo;
  if (inverted) logos.inverted = inverted;
  else delete logos.inverted;

  const square = aspect !== undefined && aspect < WORDMARK_ASPECT;
  const mark = input.icon ?? (square ? lightLogo : undefined);
  if (mark) {
    logos.icon = mark;
    logos.favicon = input.icon ?? mark;
    if (input.icon || mark.svg) {
      logos.appIcon192 = input.icon ?? mark;
      logos.appIcon512 = input.icon ?? mark;
    }
  }
  return { logos, lightPaint, darkPaint, fixes };
}

// ---------------------------------------------------------------------------
// Colours

function chromaticOrder(colors: readonly ColorHex[]): ColorHex[] {
  return [...colors]
    .filter((color) => toOklch(color).c >= CHROMATIC)
    .sort((a, b) => toOklch(b).c - toOklch(a).c);
}

function hueGap(a: number, b: number): number {
  const gap = Math.abs(a - b) % 360;
  return gap > 180 ? 360 - gap : gap;
}

/** Whether `shown` still reads as `brand`: same hue family, similar lightness. */
export function readsAs(shown: ColorHex, brand: ColorHex): boolean {
  const a = toOklch(shown);
  const b = toOklch(brand);
  if (Math.abs(a.l - b.l) > LIGHTNESS_TOLERANCE) return false;
  if (b.c < CHROMATIC) return a.c < CHROMATIC * 2;
  return a.c >= CHROMATIC / 2 && hueGap(a.h, b.h) <= HUE_TOLERANCE;
}

/** Logo colours as brand colours: the most chromatic first, near-duplicates dropped. */
function logoBrandColors(
  colors: readonly ColorHex[]
): Partial<Record<BrandColorInput, ColorHex>> {
  const distinct: ColorHex[] = [];
  for (const color of chromaticOrder(colors)) {
    if (
      distinct.every(
        (kept) => hueGap(toOklch(kept).h, toOklch(color).h) > HUE_TOLERANCE
      )
    )
      distinct.push(color);
  }
  const [primary, accent] = distinct;
  return { ...(primary && { primary }), ...(accent && { accent }) };
}

// ---------------------------------------------------------------------------
// Checks

function surfacesOf(theme: ThemeColors): ColorHex[] {
  return [theme.background, theme.surface, theme.surfaceRaised];
}

function weakestOn(color: ColorHex, theme: ThemeColors): number {
  return Math.min(
    ...surfacesOf(theme).map((surface) => contrastRatio(color, surface))
  );
}

/**
 * What the theme derivation moved: brand colours it shifted to reach their
 * target (the lead and accent colours at 3:1, links at 4.5:1).
 */
function derivedFixes(kit: BrandKit): BrandFix[] {
  const fixes: BrandFix[] = [];
  const brand = [
    kit.colors.primary,
    kit.colors.accent,
    kit.colors.secondary,
  ].filter((color): color is ColorHex => color !== undefined);

  for (const mode of ['light', 'dark'] as const) {
    const theme = kit.themes[mode];
    const sourceOf = (shown: ColorHex) =>
      [...brand].sort(
        (a, b) =>
          hueGap(toOklch(a).h, toOklch(shown).h) -
          hueGap(toOklch(b).h, toOklch(shown).h)
      )[0];
    const record = (
      token: 'primary' | 'accent' | 'link',
      from: ColorHex | undefined,
      target: number
    ) => {
      const to = theme[token];
      if (!from || from.toLowerCase() === to.toLowerCase()) return;
      fixes.push({
        kind: 'contrast',
        mode,
        token,
        from,
        to,
        before: weakestOn(from, theme),
        after: weakestOn(to, theme),
        target,
      });
    };
    const primarySource = sourceOf(theme.primary);
    record('primary', primarySource, WCAG.uiComponent);
    const accentSource =
      kit.colors.accent ?? kit.colors.secondary ?? primarySource;
    if (accentSource !== primarySource)
      record('accent', accentSource, WCAG.uiComponent);
    record('link', theme.primary, WCAG.aaNormal);
  }
  return fixes;
}

/** Fixes every failing text (4.5:1) and UI (3:1) pair; reports each moved token. */
function fixThemes(kit: BrandKit): { kit: BrandKit; fixes: BrandFix[] } {
  const fixes: BrandFix[] = [];
  const themes = { ...kit.themes };
  for (const mode of ['light', 'dark'] as const) {
    const before = kit.themes[mode];
    const after = fixAllPairs(before);
    for (const token of Object.keys(after) as (keyof ThemeColors)[]) {
      if (after[token] === before[token]) continue;
      const pairs = CONTRAST_PAIRS.filter(
        (pair) => pair.foreground === token && pair.usage !== 'decorative'
      );
      const target = pairs.some((pair) => pair.usage === 'text')
        ? WCAG.aaNormal
        : WCAG.uiComponent;
      const ratioOf = (theme: ThemeColors) =>
        Math.min(
          ...contrastMatrix(theme, pairs).map((entry) => entry.result.ratio)
        );
      fixes.push({
        kind: 'contrast',
        mode,
        token,
        from: before[token],
        to: after[token],
        before: ratioOf(before),
        after: ratioOf(after),
        target,
      });
    }
    themes[mode] = after;
  }
  return { kit: { ...kit, themes }, fixes };
}

function contrastChecks(kit: BrandKit, fixed: boolean): BrandCheck[] {
  const entries = (['light', 'dark'] as const).flatMap((mode) =>
    contrastMatrix(kit.themes[mode])
  );
  return (['text', 'ui'] as const).map((usage) => {
    const pairs = entries.filter((entry) => entry.usage === usage);
    const target = usage === 'text' ? WCAG.aaNormal : WCAG.uiComponent;
    const failing = pairs.filter((entry) => entry.result.ratio < target);
    const ratio = Math.min(...pairs.map((entry) => entry.result.ratio));
    return {
      id: usage === 'text' ? 'contrastText' : 'contrastUi',
      status: failing.length > 0 ? 'warn' : fixed ? 'fixed' : 'pass',
      ratio,
      target,
      failing: failing.length,
    };
  });
}

// ---------------------------------------------------------------------------
// Sources

function hostName(url: string | undefined): string | undefined {
  const normalized = url ? normalizeSiteUrl(url) : undefined;
  if (!normalized) return undefined;
  const host = new URL(normalized).hostname.replace(/^www\./, '');
  const word = host.split('.')[0];
  return word ? word.charAt(0).toUpperCase() + word.slice(1) : undefined;
}

function slugOf(text: string): string {
  return (
    text
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'brand'
  );
}

async function readWebsite(
  sources: BrandSources
): Promise<{ imported?: BrandImport; error?: BrandImportError }> {
  const baseUrl = sources.url ? normalizeSiteUrl(sources.url) : undefined;
  if (sources.html?.trim()) {
    return {
      imported: await importBrandFromHtml(sources.html, {
        fetcher: sources.fetcher,
        baseUrl,
        id: sources.id,
        now: sources.now,
      }),
    };
  }
  if (!sources.url?.trim() || !sources.fetcher) return {};
  const result = await importBrandFromUrl(sources.url, sources.fetcher, {
    id: sources.id,
    now: sources.now,
  });
  return result.isOk() ? { imported: result.value } : { error: result.error };
}

/** A kit with nothing to go on but a name: the app's own shapes and faces. */
function blankDraft(name: string, timestamp: string): BrandKitDraft {
  const heading = bundledFont(DEFAULT_FONT);
  return {
    schema: 'macro-demo-brandkit/1',
    id: slugOf(name),
    name,
    appName: name,
    status: 'custom',
    source: { kind: 'manual' },
    logos: {},
    colors: { primary: DEFAULT_PRIMARY },
    typography: {
      heading: bundledFontRef(heading),
      body: bundledFontRef(heading),
      mono: bundledFontRef(bundledFont(MONO_FONT)),
      baseSize: 14,
      headingWeight: 600,
      bodyWeight: 400,
    },
    shape: { radius: 6, density: 'default', borderWidth: 1, controls: 'pill' },
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function fontSourceOf(
  sources: BrandSources,
  notes: readonly ImportNote[],
  imported: boolean
): FontSource {
  if (sources.font) return 'input';
  if (!imported) return 'default';
  const heading = notes.find(
    (note) =>
      (note.kind === 'fontDefault' ||
        note.kind === 'fontSystem' ||
        note.kind === 'fontSubstituted') &&
      note.slot === 'heading'
  );
  if (!heading) return 'website';
  return heading.kind === 'fontSubstituted' ? 'substitute' : 'default';
}

// ---------------------------------------------------------------------------

/**
 * Builds a complete kit (logo and inverted logo, colours with light and dark
 * themes, fonts, radii) from whatever sources are given, then runs the
 * recognition and contrast checks, fixing what fails. Given inputs win over
 * what the website shows: name, logo, colours, font.
 */
export async function createBrandKit(
  sources: BrandSources
): Promise<CreatedBrand> {
  const now = sources.now ?? new Date();
  const timestamp = now.toISOString();
  const { imported, error } = await readWebsite(sources);
  const notes = imported?.notes ?? [];

  const name =
    sources.name?.trim() ||
    imported?.kit.appName ||
    hostName(sources.url) ||
    'Brand';
  const base = imported?.kit ?? blankDraft(name, timestamp);
  const fixes: BrandFix[] = [];

  // Colours: given ones, then the logo's, then the website's.
  const logoColors = sources.logo
    ? logoBrandColors(logoPaint(sources.logo.logo, sources.logo.colors) ?? [])
    : {};
  const given = sources.colors ?? {};
  const primary =
    given.primary ?? logoColors.primary ?? imported?.kit.colors.primary;
  const primarySource: PrimarySource = given.primary
    ? 'input'
    : logoColors.primary
      ? 'logo'
      : imported
        ? 'website'
        : 'default';
  const colors: BrandKit['colors'] = {
    ...base.colors,
    scales: undefined,
    primary: primary ?? DEFAULT_PRIMARY,
    ...(given.secondary && { secondary: given.secondary }),
    ...((given.accent ?? (given.primary ? undefined : logoColors.accent)) && {
      accent: given.accent ?? logoColors.accent,
    }),
  };

  // Fonts: the given family sets headings and text.
  const typography = { ...base.typography };
  const chosen = sources.font ? getBundledFont(sources.font) : undefined;
  if (chosen) {
    typography.heading = bundledFontRef(chosen);
    if (chosen.roles.includes('body')) typography.body = bundledFontRef(chosen);
  }
  const headingFamily = typography.heading.family;

  // The primary button carries the brand colour; the app's default is neutral.
  const shape = { ...base.shape };
  if (shape.primaryButton !== 'brand' && shape.primaryButton !== 'accent') {
    shape.primaryButton = 'brand';
    fixes.push({ kind: 'primaryButton' });
  }

  const draft: BrandKitDraft = {
    ...base,
    themes: undefined,
    id: sources.id ?? (sources.name ? slugOf(name) : base.id),
    name,
    appName: name,
    status: 'custom',
    statusNote: undefined,
    source: {
      kind: imported ? 'website' : sources.logo ? 'upload' : 'manual',
      ...(sources.url && { url: normalizeSiteUrl(sources.url) ?? sources.url }),
      importedAt: timestamp,
    },
    colors,
    typography,
    shape,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  let kit = completeKit(draft);

  // Logo: the given file in every slot, else the website's, else the name.
  const ink = readsAs(kit.themes.light.primary, colors.primary)
    ? kit.themes.light.primary
    : kit.themes.light.text;
  let lightPaint: readonly ColorHex[] | undefined;
  let darkPaint: readonly ColorHex[] | undefined;
  if (sources.logo) {
    const plan = placeLogo(sources.logo, kit.logos, ink, kit.themes.dark);
    kit = { ...kit, logos: plan.logos };
    ({ lightPaint, darkPaint } = plan);
    fixes.push(...plan.fixes);
  } else if (kit.logos.wordmark && isFile(kit.logos.wordmark)) {
    const plan = placeLogo(
      { logo: kit.logos.wordmark, inverted: kit.logos.inverted },
      kit.logos,
      ink,
      kit.themes.dark
    );
    kit = { ...kit, logos: plan.logos };
    ({ lightPaint, darkPaint } = plan);
    fixes.push(...plan.fixes);
  } else {
    const current = kit.logos.wordmark?.wordmark;
    if (current?.fontFamily !== headingFamily || current.text !== name) {
      if (current && current.fontFamily !== headingFamily)
        fixes.push({ kind: 'wordmarkFont', family: headingFamily });
      const wordmark = textWordmark(
        name,
        headingFamily,
        current?.weight ?? kit.typography.headingWeight ?? 700
      );
      kit = { ...kit, logos: { ...kit.logos, wordmark } };
    }
  }

  // Contrast: what the derivation moved, then whatever still fails.
  fixes.push(...derivedFixes(kit));
  const themed = fixThemes(kit);
  kit = themed.kit;
  fixes.push(...themed.fixes);

  const { light, dark } = kit.themes;
  const logoRatio = Math.min(
    logoContrast(lightPaint, light.background, light.text),
    outlineContrast(darkPaint, dark.background, dark.text)
  );
  const logoFixed = fixes.some(
    (fix) => fix.kind === 'invertedLogo' || fix.kind === 'darkLogo'
  );
  const fontSource = fontSourceOf(sources, notes, Boolean(imported));
  const brandColors = [colors.primary, colors.secondary, colors.accent].filter(
    (color): color is ColorHex => color !== undefined
  );
  const primaryShown = brandColors.some((color) =>
    readsAs(light.primary, color)
  );

  const checks: BrandCheck[] = [
    {
      id: 'logo',
      status:
        logoRatio < WCAG.uiComponent ? 'warn' : logoFixed ? 'fixed' : 'pass',
      ratio: logoRatio,
      file: isFile(kit.logos.wordmark),
    },
    {
      id: 'primary',
      status:
        primarySource === 'default' || !primaryShown
          ? 'warn'
          : fixes.some((fix) => fix.kind === 'primaryButton')
            ? 'fixed'
            : 'pass',
      source: primarySource,
      color: colors.primary,
    },
    {
      id: 'font',
      status:
        fontSource === 'default'
          ? 'warn'
          : fixes.some((fix) => fix.kind === 'wordmarkFont')
            ? 'fixed'
            : 'pass',
      source: fontSource,
      family: headingFamily,
    },
    ...contrastChecks(
      kit,
      fixes.some((fix) => fix.kind === 'contrast')
    ),
  ];

  const report: BrandReport = {
    checks,
    fixes,
    ...(error && { websiteError: error }),
  };
  kit = {
    ...kit,
    extras: {
      ...kit.extras,
      brandCheck: {
        version: 1,
        checks,
        fixes,
      },
    },
  };
  return { kit, report, notes };
}
