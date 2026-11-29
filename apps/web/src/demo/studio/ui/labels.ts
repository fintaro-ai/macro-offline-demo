import { t } from '@app/lib/i18n';
import type { ContrastUsage, CvdKind, HarmonyKind } from '../engine';
import type { BrandColors, ThemeColors, ThemeMode } from '../engine/types';

/** Brand colors a person can set, in the order the studio lists them. */
export const COLOR_ROLES = [
  'primary',
  'secondary',
  'accent',
  'neutral',
  'success',
  'warning',
  'danger',
  'info',
] as const satisfies readonly (keyof BrandColors)[];

export type ColorRole = (typeof COLOR_ROLES)[number];

export function colorRoleLabel(role: ColorRole): string {
  const labels: Record<ColorRole, () => string> = {
    primary: () => t('brandingStudio.colorPrimary'),
    secondary: () => t('brandingStudio.colorSecondary'),
    accent: () => t('brandingStudio.colorAccent'),
    neutral: () => t('brandingStudio.colorNeutral'),
    success: () => t('brandingStudio.colorSuccess'),
    warning: () => t('brandingStudio.colorWarning'),
    danger: () => t('brandingStudio.colorDanger'),
    info: () => t('brandingStudio.colorInfo'),
  };
  return labels[role]();
}

export const THEME_TOKENS = [
  'background',
  'surface',
  'surfaceRaised',
  'border',
  'text',
  'textMuted',
  'textInverse',
  'primary',
  'onPrimary',
  'accent',
  'onAccent',
  'link',
  'focus',
  'selection',
  'success',
  'warning',
  'danger',
] as const satisfies readonly (keyof ThemeColors)[];

export function tokenLabel(token: keyof ThemeColors): string {
  const labels: Record<keyof ThemeColors, () => string> = {
    background: () => t('brandingStudio.tokenBackground'),
    surface: () => t('brandingStudio.tokenSurface'),
    surfaceRaised: () => t('brandingStudio.tokenSurfaceRaised'),
    border: () => t('brandingStudio.tokenBorder'),
    text: () => t('brandingStudio.tokenText'),
    textMuted: () => t('brandingStudio.tokenTextMuted'),
    textInverse: () => t('brandingStudio.tokenTextInverse'),
    primary: () => t('brandingStudio.tokenPrimary'),
    onPrimary: () => t('brandingStudio.tokenOnPrimary'),
    accent: () => t('brandingStudio.tokenAccent'),
    onAccent: () => t('brandingStudio.tokenOnAccent'),
    link: () => t('brandingStudio.tokenLink'),
    focus: () => t('brandingStudio.tokenFocus'),
    selection: () => t('brandingStudio.tokenSelection'),
    success: () => t('brandingStudio.tokenSuccess'),
    warning: () => t('brandingStudio.tokenWarning'),
    danger: () => t('brandingStudio.tokenDanger'),
  };
  return labels[token]();
}

export function modeLabel(mode: ThemeMode): string {
  return mode === 'light'
    ? t('brandingStudio.modeLight')
    : t('brandingStudio.modeDark');
}

export function harmonyLabel(kind: HarmonyKind): string {
  const labels: Record<HarmonyKind, () => string> = {
    complementary: () => t('brandingStudio.harmonyComplementary'),
    analogous: () => t('brandingStudio.harmonyAnalogous'),
    triadic: () => t('brandingStudio.harmonyTriadic'),
    'split-complementary': () => t('brandingStudio.harmonySplitComplementary'),
    tetradic: () => t('brandingStudio.harmonyTetradic'),
  };
  return labels[kind]();
}

export function usageLabel(usage: ContrastUsage): string {
  const labels: Record<ContrastUsage, () => string> = {
    text: () => t('brandingStudio.usageText'),
    'large-text': () => t('brandingStudio.usageLargeText'),
    ui: () => t('brandingStudio.usageUi'),
    decorative: () => t('brandingStudio.usageDecorative'),
  };
  return labels[usage]();
}

export function cvdLabel(kind: CvdKind | null): string {
  if (kind === null) return t('brandingStudio.cvdNone');
  const labels: Record<CvdKind, () => string> = {
    protanopia: () => t('brandingStudio.cvdProtanopia'),
    deuteranopia: () => t('brandingStudio.cvdDeuteranopia'),
    tritanopia: () => t('brandingStudio.cvdTritanopia'),
    achromatopsia: () => t('brandingStudio.cvdAchromatopsia'),
  };
  return labels[kind]();
}

/** The matrix's pairs by id (`text-on-surface`), in words. */
export function pairLabel(id: string): string {
  const labels: Record<string, () => string> = {
    'text-on-background': () => t('brandingStudio.pairTextOnBackground'),
    'text-on-surface': () => t('brandingStudio.pairTextOnSurface'),
    'text-on-surfaceRaised': () => t('brandingStudio.pairTextOnSurfaceRaised'),
    'textMuted-on-background': () =>
      t('brandingStudio.pairTextMutedOnBackground'),
    'textMuted-on-surface': () => t('brandingStudio.pairTextMutedOnSurface'),
    'textMuted-on-surfaceRaised': () =>
      t('brandingStudio.pairTextMutedOnSurfaceRaised'),
    'link-on-background': () => t('brandingStudio.pairLinkOnBackground'),
    'link-on-surface': () => t('brandingStudio.pairLinkOnSurface'),
    'link-on-surfaceRaised': () => t('brandingStudio.pairLinkOnSurfaceRaised'),
    'onPrimary-on-primary': () => t('brandingStudio.pairOnPrimaryOnPrimary'),
    'onAccent-on-accent': () => t('brandingStudio.pairOnAccentOnAccent'),
    'textInverse-on-text': () => t('brandingStudio.pairTextInverseOnText'),
    'text-on-selection': () => t('brandingStudio.pairTextOnSelection'),
    'primary-on-background': () => t('brandingStudio.pairPrimaryOnBackground'),
    'primary-on-surface': () => t('brandingStudio.pairPrimaryOnSurface'),
    'accent-on-background': () => t('brandingStudio.pairAccentOnBackground'),
    'accent-on-surface': () => t('brandingStudio.pairAccentOnSurface'),
    'focus-on-background': () => t('brandingStudio.pairFocusOnBackground'),
    'focus-on-surface': () => t('brandingStudio.pairFocusOnSurface'),
    'success-on-background': () => t('brandingStudio.pairSuccessOnBackground'),
    'warning-on-background': () => t('brandingStudio.pairWarningOnBackground'),
    'danger-on-background': () => t('brandingStudio.pairDangerOnBackground'),
    'danger-on-surfaceRaised': () =>
      t('brandingStudio.pairDangerOnSurfaceRaised'),
    'border-on-background': () => t('brandingStudio.pairBorderOnBackground'),
  };
  return labels[id]?.() ?? id;
}
