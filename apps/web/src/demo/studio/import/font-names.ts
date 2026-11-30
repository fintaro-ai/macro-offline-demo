// Reading font family names the way sites write them: stacks with system
// and generic fallbacks, weights baked into names (`Aspekta 450`), faces
// declared under a role name and only identifiable by their file.

import { splitTopLevel } from './css';

export type FontRole = 'heading' | 'body' | 'mono' | 'unknown';

export type GenericFamily = 'sans-serif' | 'serif' | 'monospace';

const SYSTEM_FONTS = new Set([
  '-apple-system',
  'blinkmacsystemfont',
  'system-ui',
  'ui-sans-serif',
  'segoe ui',
]);

// Operating-system monospace faces: a stack of them means "the system mono".
const SYSTEM_MONO_FONTS = new Set([
  'ui-monospace',
  'sfmono-regular',
  'sf mono',
  'menlo',
  'monaco',
  'consolas',
  'liberation mono',
  'courier new',
  'courier',
  'lucida console',
]);

const GENERIC_FONTS = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'math',
  'emoji',
  'fangsong',
  'ui-serif',
  'ui-rounded',
  'inherit',
  'initial',
  'unset',
  'revert',
  'apple color emoji',
  'segoe ui emoji',
  'segoe ui symbol',
  'noto color emoji',
]);

// Weight and style words sites append to one-weight family names
// (`Aspekta 450`, `Satoshi-Bold`, `Gilroy ExtraBold`).
const FAMILY_STYLE_SUFFIX =
  /[\s_-]+(?:thin|hairline|extralight|ultralight|light|regular|normal|book|medium|semibold|demibold|bold|extrabold|ultrabold|black|heavy|italic|oblique|[1-9]00|[1-9]50)$/i;

// Parts of a font file name that are not the family.
const FILE_NAME_NOISE =
  /^(latin|ext|cyrillic|greek|vietnamese|subset|variable|var|vf|wght|opsz|ital|normal|italic|regular|webfont|font|[0-9a-f]{6,}|\d+)$/i;

/** A family name without the weight or style a site baked into it. */
export function cleanFontFamily(family: string): string {
  let name = family.trim();
  for (let guard = 0; guard < 3 && FAMILY_STYLE_SUFFIX.test(name); guard++) {
    name = name.replace(FAMILY_STYLE_SUFFIX, '');
  }
  return name || family.trim();
}

/**
 * A family name from a font file URL: `/fonts/roboto-slab-variable.woff2`
 * → `roboto slab`. Subset, axis, weight and hash parts are dropped.
 */
export function familyFromFontFile(url: string): string | undefined {
  if (url.startsWith('data:')) return undefined;
  const file = url.split(/[?#]/)[0].split('/').pop() ?? '';
  const base = file.replace(/\.(woff2?|ttf|otf|eot)$/i, '');
  if (!base || base === file) return undefined;

  const words = base
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[\s_.-]+/)
    .filter((word) => word.length > 1 && !FILE_NAME_NOISE.test(word));
  return words.length > 0 ? words.join(' ') : undefined;
}

/** The generic family a font stack ends in, if any. */
export function genericFontFamily(value: string): GenericFamily | undefined {
  const match = value.match(
    /\b(sans-serif|serif|monospace|ui-monospace|ui-serif|ui-sans-serif|system-ui)\b/gi
  );
  const last = match?.[match.length - 1]?.toLowerCase();
  if (!last) return undefined;
  if (last === 'monospace' || last === 'ui-monospace') return 'monospace';
  if (last === 'serif' || last === 'ui-serif') return 'serif';
  return 'sans-serif';
}

/** The first real family of a stack; `system-ui` when the stack starts with system fonts. */
export function primaryFontFamily(value: string): string | undefined {
  const families = splitTopLevel(value, ',').map((family) =>
    family
      .trim()
      .replace(/^['"]|['"]$/g, '')
      .trim()
  );
  for (const [index, family] of families.entries()) {
    const lower = family.toLowerCase();
    if (!family || lower.startsWith('var(')) continue;
    if (SYSTEM_FONTS.has(lower)) {
      if (index === 0) return 'system-ui';
      continue;
    }
    if (SYSTEM_MONO_FONTS.has(lower)) return 'ui-monospace';
    if (GENERIC_FONTS.has(lower) || /placeholder|fallback/i.test(family))
      continue;
    // A bare number or keyword is a weight or style that leaked into a stack.
    if (/^(?:\d+(?:px|rem|em|%)?|normal|bold|italic)$/i.test(family)) continue;
    return cleanFontFamily(family);
  }
  return undefined;
}

/**
 * The role a custom property names a font for (`--font-sans`,
 * `--heading-font-family`, `--framer-font-family`); `undefined` for the
 * size, weight, style or feature settings that share the `font` prefix.
 */
export function fontRoleOfVariable(name: string): FontRole | undefined {
  const familyLike =
    /family|typeface/i.test(name) ||
    /^--(?:[\w-]+-)?font(?:-(?:sans|serif|mono|display|heading|headline|body|text|base|ui|code|title|copy|primary|secondary|brand))?$/i.test(
      name
    );
  if (!familyLike) return undefined;

  if (/heading|display|title|headline/i.test(name)) return 'heading';
  if (/mono|code/i.test(name)) return 'mono';
  if (
    /sans|serif|text|body|base|default|copy|ui|primary|family$|font$/i.test(
      name
    )
  )
    return 'body';
  return 'unknown';
}
