import { themeCssVars } from '@theme/utils/themeCssVars';
import {
  FONT_FALLBACKS,
  findBundledFont,
  fontStack,
  getBundledFont,
} from '../fonts';
import { kitAppTheme } from './app-theme';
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
  return `"${family.replace(/["\\]/g, '').trim()}"`;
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
    return `${quoteFamily(family)}, ${ref.fallback ?? FONT_FALLBACKS['sans-serif']}`;
  }

  return `${quoteFamily(ref.family)}, ${ref.fallback ?? FONT_FALLBACKS['sans-serif']}`;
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
  if (kit.shape.primaryButton === 'brand') {
    vars['--button-primary-bg'] = theme.primary;
    vars['--button-primary-ink'] = theme.onPrimary;
  }
  return vars;
}

function declarations(vars: Record<string, string>): string {
  return Object.entries(vars)
    .map(([name, value]) => `  ${name}: ${value};`)
    .join('\n');
}

const CONTROL_RADIUS: Readonly<Record<'rounded' | 'square', string>> = {
  rounded: 'var(--radius-lg)',
  square: '0px',
};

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
    'font-family': shape['--font-sans'] ?? 'inherit',
  };
}

/** The identity a kit gives the app chrome. */
export function kitIdentity(
  kit: BrandKit,
  uploaded?: UploadedFontLookup
): AppliedIdentity {
  return {
    kitId: kit.id,
    appName: kit.appName,
    icon: kit.logos.icon,
    favicon: kit.logos.favicon,
    wordmark: kit.logos.wordmark,
    headingFamily: fontFamilyValue(kit.typography.heading, uploaded),
    headingWeight: kit.typography.headingWeight,
  };
}
