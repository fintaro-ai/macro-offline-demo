import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const BRAND_MARK = file('./engine/brand-mark.tsx');
const BRAND_MARK_ICON = file('./engine/brand-mark-icon.tsx');
const ORIGINAL_MARK_ICON = file(
  '../../features/onboarding/components/macro-mark-icon.tsx'
);

/**
 * Demo builds only: the app's Macro marks render the applied brand kit.
 * `@icon/macro-logo.svg` (the square mark, about 20 importers) resolves to
 * `BrandMark`, and the sign-in mark `MacroMarkIcon` to its branded wrapper;
 * both fall back to the original files, which they import by path. The raw
 * SVG import the favicon uses (`?raw`) is left alone.
 */
export function demoBrandAssets(): Plugin {
  return {
    name: 'macro-demo-brand-assets',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (
        !importer ||
        importer === BRAND_MARK ||
        importer === BRAND_MARK_ICON
      ) {
        return null;
      }
      if (source === '@icon/macro-logo.svg') return BRAND_MARK;
      if (!source.endsWith('macro-mark-icon')) return null;

      const resolved = await this.resolve(source, importer, {
        ...options,
        skipSelf: true,
      });
      return resolved?.id === ORIGINAL_MARK_ICON ? BRAND_MARK_ICON : null;
    },
  };
}
