import { type BrandKit, kitPreviewStyle } from '../engine';
import type { ThemeMode } from '../engine/types';

/**
 * Tokens index.css derives once, at the root (`@theme`), from the theme
 * ramps. A scoped preview sets its own ramps, so it derives them again;
 * otherwise inputs, cards and panels would keep the page's colors.
 */
function scopedDerivedVars(mode: ThemeMode): Record<string, string> {
  return {
    '--color-panel': 'var(--theme-panel, var(--color-surface-1))',
    '--color-surface': 'var(--color-surface-1)',
    '--layer-surface': 'var(--color-surface-1)',
    '--color-list-control': 'var(--color-surface-2)',
    '--color-control': 'var(--color-list-control)',
    '--color-control-raised':
      'color-mix(in oklch, var(--color-surface-2) 95%, var(--color-content-0))',
    '--color-composer':
      mode === 'light' ? 'var(--color-surface-4)' : 'var(--color-surface-2)',
    '--color-composer-ink': 'var(--color-ink)',
    '--layer-inset': 'var(--color-surface-0)',
    '--color-inset': 'var(--layer-inset)',
    '--color-edge-frame':
      'color-mix(in oklch, var(--color-content-0) 8%, transparent)',
    '--color-edge-button':
      'color-mix(in oklch, var(--color-content-0) 5%, transparent)',
  };
}

/**
 * Inline style that draws one subtree in `kit` and `mode` while the page
 * around it keeps its own look. Pair it with `data-theme-light` on the same
 * element, so index.css resets its mode-dependent materials there too.
 */
export function scopedKitStyle(
  kit: BrandKit,
  mode: ThemeMode
): Record<string, string> {
  return { ...kitPreviewStyle(kit, mode), ...scopedDerivedVars(mode) };
}
