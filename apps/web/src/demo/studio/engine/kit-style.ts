import { themeCssVars } from '@theme/utils/themeCssVars';
import { housePersonaForKit } from '../../agent/persona/persona';
import {
  FONT_FALLBACKS,
  findBundledFont,
  fontStack,
  getBundledFont,
} from '../fonts';
import { kitAppTheme, kitThemeTokens } from './app-theme';
import { withAlpha } from './color';
import type { AppliedIdentity } from './identity';
import type { BrandKit, FontRef, ThemeMode } from './types';

/** The app's own sizes this engine scales (Tailwind defaults plus `--text-base`/`--text-xxs` from index.css). */
const TEXT_SIZES_REM: Readonly<Record<string, number>> = {
  '--text-xxs': 0.625,
  '--text-xs': 0.75,
  '--text-sm': 0.875,
  '--text-base': 0.9375,
  '--text-lg': 1.125,
  '--text-xl': 1.25,
  '--text-2xl': 1.5,
  '--text-3xl': 1.875,
  '--text-4xl': 2.25,
};

const RADII_REM: Readonly<Record<string, number>> = {
  '--radius-xs': 0.125,
  '--radius-sm': 0.25,
  '--radius-md': 0.375,
  '--radius-lg': 0.5,
  '--radius-xl': 0.75,
  '--radius-2xl': 1,
  '--radius-3xl': 1.5,
  '--radius-4xl': 2,
};

/** The app's base control size: 14px text, a 6px `rounded-md`. */
export const APP_BASE_SIZE = 14;
export const APP_BASE_RADIUS = 6;

const DENSITY_SPACING: Readonly<Record<BrandKit['shape']['density'], number>> =
  {
    compact: 0.92,
    default: 1,
    comfortable: 1.08,
  };

const SHADOWS: Readonly<
  Record<
    'none' | 'soft' | 'strong',
    { menu: string; control: string; button: string }
  >
> = {
  none: { menu: 'none', control: 'none', button: 'none' },
  soft: {
    menu: '0 1px 4px -2px rgb(0 0 0 / 0.08)',
    control: '0 1px 1px rgb(0 0 0 / 0.04)',
    button: '0 1px 1px -1px oklch(0 0 0 / 5%)',
  },
  strong: {
    menu: '0 12px 32px -12px rgb(0 0 0 / 0.32), 0 4px 10px -4px rgb(0 0 0 / 0.22)',
    control: '0 2px 4px rgb(0 0 0 / 0.18)',
    button: '0 3px 2px -1px oklch(0 0 0 / 16%)',
  },
};

/** Looks up an uploaded font's registered family; supplied by the brand store. */
export type UploadedFontLookup = (id: string) => { family: string } | undefined;

function quoteFamily(family: string): string {
  // Quotes, backslashes and control characters would end the CSS string.
  // biome-ignore lint/suspicious/noControlCharactersInRegex: stripped on purpose
  return `"${family.replace(/["\\\u0000-\u001f\u007f]/g, '').trim()}"`;
}

/**
 * A kit's fallback stack as it may enter a stylesheet: family names,
 * quotes, commas and spaces only. Anything else (a `;`, a brace, `url(`)
 * comes from an edited or linked kit and falls back to the app's stack.
 */
function safeFallback(fallback: string | undefined): string {
  return fallback && /^[\w\s,"'-]+$/.test(fallback)
    ? fallback
    : FONT_FALLBACKS['sans-serif'];
}

/** The CSS `font-family` value for a kit font, with the app's fallbacks behind it. */
export function fontFamilyValue(
  ref: FontRef,
  uploaded?: UploadedFontLookup
): string {
  if (ref.source === 'bundled') {
    const font =
      getBundledFont(ref.fileIds?.[0] ?? '') ?? findBundledFont(ref.family);
    if (font) return fontStack(font);
  }

  if (ref.source === 'uploaded') {
    const file = ref.fileIds?.[0] ? uploaded?.(ref.fileIds[0]) : undefined;
    const family = file?.family ?? ref.family;
    return `${quoteFamily(family)}, ${safeFallback(ref.fallback)}`;
  }

  return `${quoteFamily(ref.family)}, ${safeFallback(ref.fallback)}`;
}

function rem(value: number): string {
  return `${Number(value.toFixed(4))}rem`;
}

/** Custom properties that do not depend on light or dark. */
export function kitShapeVars(
  kit: BrandKit,
  uploaded?: UploadedFontLookup
): Record<string, string> {
  const vars: Record<string, string> = {
    '--font-sans': fontFamilyValue(kit.typography.body, uploaded),
    '--font-mono': fontFamilyValue(kit.typography.mono, uploaded),
    '--brand-font-heading': fontFamilyValue(kit.typography.heading, uploaded),
    '--brand-font-body': fontFamilyValue(kit.typography.body, uploaded),
    '--brand-radius': `${kit.shape.radius}px`,
  };

  const textScale = (kit.typography.baseSize ?? APP_BASE_SIZE) / APP_BASE_SIZE;
  if (Math.abs(textScale - 1) > 0.001) {
    for (const [name, size] of Object.entries(TEXT_SIZES_REM)) {
      vars[name] = rem(size * textScale);
    }
  }

  const radiusScale = kit.shape.radius / APP_BASE_RADIUS;
  if (Math.abs(radiusScale - 1) > 0.001) {
    for (const [name, size] of Object.entries(RADII_REM)) {
      vars[name] = rem(size * radiusScale);
    }
  }

  const density = DENSITY_SPACING[kit.shape.density];
  if (density !== 1) {
    vars['--spacing'] = rem(0.25 * density);
    vars['--spacing-button-control'] = rem(2 * density);
  }

  if (kit.shape.borderWidth !== undefined) {
    vars['--app-border-width'] = `${kit.shape.borderWidth}px`;
  }

  const shadow = kit.shape.shadow;
  if (shadow && shadow !== 'default') {
    vars['--shadow-menu'] = SHADOWS[shadow].menu;
    vars['--shadow-control'] = SHADOWS[shadow].control;
    vars['--button-shadow'] = SHADOWS[shadow].button;
  }
  return vars;
}

/** Fill and ink of primary buttons, or `undefined` for the app's own neutral ones. */
function primaryButtonColors(
  kit: BrandKit,
  mode: ThemeMode
): { fill: string; ink: string } | undefined {
  const theme = kit.themes[mode];
  if (kit.shape.primaryButton === 'brand')
    return { fill: theme.primary, ink: theme.onPrimary };
  if (kit.shape.primaryButton === 'accent')
    return { fill: theme.accent, ink: theme.onAccent };
  return undefined;
}

/** Custom properties that differ between the kit's light and dark appearance. */
export function kitModeVars(
  kit: BrandKit,
  mode: ThemeMode
): Record<string, string> {
  const theme = kit.themes[mode];
  const vars: Record<string, string> = {
    '--brand-primary': theme.primary,
    '--brand-on-primary': theme.onPrimary,
    '--brand-accent': theme.accent,
    '--brand-on-accent': theme.onAccent,
  };
  const button = primaryButtonColors(kit, mode);
  if (button) {
    vars['--button-primary-bg'] = button.fill;
    vars['--button-primary-ink'] = button.ink;
  }
  return vars;
}

function declarations(vars: Record<string, string>): string {
  return Object.entries(vars)
    .map(([name, value]) => `  ${name}: ${value};`)
    .join('\n');
}

const AUTH_SHELL = '.onboarding-flow';

/** Heading weight on the sign-in and onboarding pages: the kit's, kept readable at 36px. */
function authHeadingWeight(kit: BrandKit): number {
  return Math.min(700, Math.max(500, kit.typography.headingWeight ?? 600));
}

/**
 * The sign-in, sign-up and onboarding pages (`.onboarding-flow`) keep a
 * palette of their own (onboarding.css). A kit gives them its background,
 * ink, edges, fields and heading font, and its primary colour on their
 * filled buttons when its buttons are brand-coloured. Selectors carry an
 * extra `:root` so they outrank onboarding.css wherever it loads.
 */
function authShellRules(kit: BrandKit): string[] {
  const rules: string[] = [];
  for (const mode of ['light', 'dark'] as const) {
    const theme = kit.themes[mode];
    const tokens = kitThemeTokens(kit, mode);
    const light = mode === 'light';
    const scope = `:root:root:root[data-theme-light='${light}'] ${AUTH_SHELL}`;
    const vars: Record<string, string> = {
      '--color-surface': theme.background,
      '--color-surface-0': theme.background,
      '--color-surface-1': theme.surface,
      '--color-surface-2': theme.surfaceRaised,
      '--color-surface-3': tokens['surface-3'] ?? theme.surfaceRaised,
      '--color-surface-4': tokens['surface-4'] ?? theme.surfaceRaised,
      '--color-panel': theme.surface,
      '--color-ink': theme.text,
      '--color-ink-muted': tokens['content-1'] ?? theme.textMuted,
      '--color-ink-extra-muted': tokens['content-3'] ?? theme.textMuted,
      '--color-ink-placeholder': tokens['content-4'] ?? theme.textMuted,
      '--color-edge': theme.border,
      '--color-edge-muted': tokens['edge-muted'] ?? theme.border,
      '--color-accent': 'var(--color-ink)',
      '--color-accent-contrast': theme.background,
      '--color-accent-contrast-muted': tokens['edge-muted'] ?? theme.border,
      '--color-input': theme.surface,
      '--color-control': 'var(--color-input)',
      '--color-menu': theme.surfaceRaised,
      '--color-menu-glass':
        'color-mix(in oklch, var(--color-menu) 88%, transparent)',
      '--onboarding-intro-background': light
        ? `linear-gradient(145deg, ${theme.surfaceRaised}, ${theme.surface})`
        : `linear-gradient(145deg, ${tokens['surface-4'] ?? theme.surfaceRaised}, ${theme.surface} 65%)`,
      '--onboarding-intro-shadow': light
        ? `0 8px 30px -12px ${withAlpha(theme.text, 0.18)}, 0 0 0 1px ${withAlpha(theme.border, 0.6)}`
        : `inset .5px .5px 1px #ffffff1c, 0 0 0 1px ${theme.border}, 0 4px 10px #0005`,
    };
    rules.push(
      `${scope} {\n  color-scheme: ${mode};\n${declarations(vars)}\n}`,
      `${scope} :is(.onboarding-tool-icon, .feature-flow-icon, .feature-flow-core) {\n  background: ${theme.surfaceRaised};\n}`
    );
    const button = primaryButtonColors(kit, mode);
    if (button) {
      rules.push(
        `${scope} :is(button, a).bg-ink {\n  background-color: ${button.fill};\n  color: ${button.ink};\n}`
      );
    }
  }
  rules.push(
    `:root:root:root ${AUTH_SHELL} :is(h1, h2, [class*='font-[Roboto_Slab']) {\n  color: var(--color-ink);\n  font-family: var(--brand-font-heading);\n  font-weight: ${authHeadingWeight(kit)};\n}`,
    `:root:root:root ${AUTH_SHELL} [class*='font-[Inter_Variable]'] {\n  font-family: var(--font-sans);\n}`
  );
  return rules;
}

const CONTROL_RADIUS: Readonly<Record<'rounded' | 'square', string>> = {
  rounded: 'var(--radius-lg)',
  square: '0px',
};

/**
 * One role's font over Original Macro, which has no kit stylesheet: only the
 * variables of that role, so everything else stays exactly as the app ships.
 * Headings also get the heading family, as a kit's stylesheet gives them.
 */
export function fontPreviewStyleSheet(
  role: 'heading' | 'body' | 'mono',
  ref: FontRef,
  uploaded?: UploadedFontLookup
): string {
  const value = fontFamilyValue(ref, uploaded);
  if (role === 'heading') {
    return [
      `:root:root {\n  --brand-font-heading: ${value};\n}`,
      `:root:root :is(h1, h2, h3) {\n  font-family: var(--brand-font-heading);\n}`,
    ].join('\n');
  }
  if (role === 'mono') return `:root:root {\n  --font-mono: ${value};\n}`;
  return `:root:root {\n  --font-sans: ${value};\n  --brand-font-body: ${value};\n}`;
}

/**
 * The stylesheet that applies a kit's fonts, shape, density and button
 * materials to the whole document. Selectors carry `:root:root` so they beat
 * the app's `:root`, `[data-theme-light]` and `html:not(…)` rules wherever
 * the stylesheet lands in `<head>`; it is unlayered, so it also beats
 * Tailwind's layered theme variables.
 */
export function kitStyleSheet(
  kit: BrandKit,
  uploaded?: UploadedFontLookup
): string {
  const rules = [
    `:root:root {\n${declarations(kitShapeVars(kit, uploaded))}\n}`,
    `:root:root[data-theme-light='true'] {\n${declarations(kitModeVars(kit, 'light'))}\n}`,
    `:root:root[data-theme-light='false'] {\n${declarations(kitModeVars(kit, 'dark'))}\n}`,
  ];

  const bodyWeight = kit.typography.bodyWeight;
  if (bodyWeight !== undefined && bodyWeight !== 400) {
    rules.push(`:root:root body {\n  font-weight: ${bodyWeight};\n}`);
  }

  const heading = kit.typography.heading;
  const body = kit.typography.body;
  if (
    heading.family !== body.family ||
    kit.typography.headingWeight !== undefined
  ) {
    const weight =
      kit.typography.headingWeight !== undefined
        ? `\n  font-weight: ${kit.typography.headingWeight};`
        : '';
    rules.push(
      `:root:root :is(h1, h2, h3) {\n  font-family: var(--brand-font-heading);${weight}\n}`
    );
  }

  const controls = kit.shape.controls;
  if (controls && controls !== 'pill') {
    rules.push(
      `:root:root button.rounded-full:not([role='switch'], [role='radio'], [role='checkbox']) {\n  border-radius: ${CONTROL_RADIUS[controls]};\n}`
    );
  }
  rules.push(...authShellRules(kit));
  return rules.join('\n');
}

/**
 * Inline style for a preview subtree that shows `kit` in `mode` inside any
 * page: the app theme's variables (like `themeCssVars`), the kit's shape
 * variables and its body font. Put `data-theme-light` on the same element.
 */
export function kitPreviewStyle(
  kit: BrandKit,
  mode: ThemeMode,
  uploaded?: UploadedFontLookup
): Record<string, string> {
  const shape = kitShapeVars(kit, uploaded);
  return {
    ...themeCssVars(kitAppTheme(kit, mode)),
    ...shape,
    ...kitModeVars(kit, mode),
    ...PREVIEW_GLASS[mode],
    'font-family': shape['--font-sans'] ?? 'inherit',
  };
}

/**
 * The document owns the glass palette (index.css sets it on `<html>` only),
 * so a preview in the other mode would draw the page's edges: a dark preview
 * on a light page got white rims around its buttons and fields. These are
 * index.css's values for each mode.
 */
const PREVIEW_GLASS: Readonly<Record<ThemeMode, Record<string, string>>> = {
  light: {
    '--glass-tint': 'white',
    '--glass-shade-color': 'var(--color-content-0)',
    '--glass-shadow-alpha': '0.28',
    '--glass-highlight-base': '55%',
    '--glass-shade-base': '8%',
    '--glass-desktop-outline': 'var(--color-edge-frame)',
    '--glass-desktop-inner-edge': 'rgb(255 255 255 / 0.6)',
    '--glass-desktop-top-edge': 'rgb(255 255 255 / 0.9)',
    '--glass-desktop-cast-alpha': 'var(--glass-shadow-alpha)',
    '--elevated-control-scale': '1',
  },
  dark: {
    '--glass-tint': 'var(--color-content-1)',
    '--glass-shade-color': 'var(--color-surface-0)',
    '--glass-shadow-alpha': '0.55',
    '--glass-highlight-base': '6%',
    '--glass-shade-base': '40%',
    '--glass-desktop-outline': 'rgb(0 0 0 / 0.4)',
    '--glass-desktop-inner-edge': 'rgb(255 255 255 / 0.08)',
    '--glass-desktop-top-edge': 'rgb(255 255 255 / 0.12)',
    '--glass-desktop-cast-alpha': '0',
    '--elevated-control-scale': '0.4',
  },
};

/** The identity a kit gives the app chrome. */
export function kitIdentity(
  kit: BrandKit,
  uploaded?: UploadedFontLookup
): AppliedIdentity {
  return {
    kitId: kit.id,
    appName: kit.appName,
    aiName: housePersonaForKit(kit.id)?.name,
    icon: kit.logos.icon,
    favicon: kit.logos.favicon,
    wordmark: kit.logos.wordmark,
    inverted: kit.logos.inverted,
    headingFamily: fontFamilyValue(kit.typography.heading, uploaded),
    headingWeight: kit.typography.headingWeight,
  };
}
