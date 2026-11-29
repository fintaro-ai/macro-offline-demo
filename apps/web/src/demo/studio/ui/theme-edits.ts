// Edits to one of a kit's themes, shared by the Contrast section and the
// phone view.
import type { ContrastEntry } from '../engine';
import type { BrandKit, ThemeColors, ThemeMode } from '../engine/types';
import { THEME_TOKENS } from './labels';

/** Whether a pair's failure counts: decorative borders never fail a theme. */
export function countsAsFailing(entry: ContrastEntry): boolean {
  return entry.level === 'fail' && entry.usage !== 'decorative';
}

/** How many of a theme's colors differ from another version of it. */
export function changedTokens(before: ThemeColors, after: ThemeColors): number {
  return THEME_TOKENS.filter((token) => before[token] !== after[token]).length;
}

/** `kit` with its `mode` theme replaced by `theme`. */
export function withTheme(
  kit: BrandKit,
  mode: ThemeMode,
  theme: ThemeColors
): BrandKit {
  return { ...kit, themes: { ...kit.themes, [mode]: theme } };
}
