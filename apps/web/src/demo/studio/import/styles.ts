import type { ColorHex } from '../engine/types';
import { findColorLiterals, type ParsedColor, parseColor } from './color';
import type { CssDeclaration, CssRule, CssSheet } from './css';
import {
  type FontRole,
  familyFromFontFile,
  fontRoleOfVariable,
  type GenericFamily,
  genericFontFamily,
  primaryFontFamily,
} from './font-names';
import type { HtmlElement } from './html';
import type { PageInfo } from './page';
import {
  DARK_MEDIA,
  type ElementStatistics,
  elementStatistics,
  ruleWeight,
  type SelectorInfo,
  summarizeSelectors,
} from './selectors';

export type ColorRole =
  | 'background'
  | 'text'
  | 'border'
  | 'accent'
  | 'variable';

export type SemanticRole = 'success' | 'warning' | 'danger' | 'info';

/** How much, and how, the site uses one colour. */
export type ColorUsage = {
  hex: ColorHex;
  color: ParsedColor;
  /** Weight in light (default) styles. */
  weight: number;
  /** Weight in dark-mode styles. */
  darkWeight: number;
  roles: Record<ColorRole, number>;
  /** Custom properties that define it, e.g. `--navy`. */
  variables: string[];
  /** Defined by a `--primary` / `--brand` / `--accent`-style property. */
  brandVariable: boolean;
  /**
   * A semantic role its variable name gives it. `strong` for role names
   * (`--success`, `--danger`); a hue name (`--green`) is only a hint, since a
   * green brand may well call its colour `--green`.
   */
  semantic?: { role: SemanticRole; strong: boolean };
};

export type FontUsage = {
  family: string;
  role: FontRole;
  weight: number;
  /** The generic family the stack falls back to, which tells serif from sans. */
  generic?: GenericFamily;
};

export type CustomProperty = {
  name: string;
  value: string;
  dark: boolean;
  global: boolean;
};

export type StyleFacts = {
  customProperties: CustomProperty[];
  colors: ColorUsage[];
  surfaces: {
    background?: ColorHex;
    text?: ColorHex;
    darkBackground?: ColorHex;
    darkText?: ColorHex;
  };
  fonts: FontUsage[];
  fontFaceFamilies: string[];
  /**
   * The family a `@font-face` really serves, read from its file name, for
   * faces declared under a role name (`display` → `roboto-slab-variable.woff2`).
   */
  fontFaceFiles: Record<string, string>;
  radii: { px: number; weight: number }[];
  /** `font-weight` values headings use, heaviest first. */
  headingWeights: { value: number; weight: number }[];
  /** Weight of controls drawn as pills (radius ≥ 100px). */
  pillControls: number;
  shadowWeight: number;
  hasDarkStyles: boolean;
  /** Light-mode custom properties (global first), for resolving `var()` elsewhere. */
  variables: ReadonlyMap<string, string>;
};

const ROLE_FACTOR: Readonly<Record<ColorRole, number>> = {
  background: 1,
  text: 0.8,
  border: 0.35,
  accent: 1.2,
  variable: 0.6,
};

const SHADOW_FACTOR = 0.15;

// A colour that only appears as a `var(--x, #0099ff)` fallback is a
// framework default (page builders ship many), not a choice the site made.
const FALLBACK_FACTOR = 0.2;

const BRAND_VARIABLE =
  /(^|[-_])(primary|brand|accent|cta|main|highlight|theme|key-?color)([-_]|$)/i;

// `--primary-foreground` is the text on the brand colour, not the brand colour.
const ON_COLOR_VARIABLE =
  /foreground|[-_]fg\b|[-_]on[-_]|^--on-|contrast|[-_]text\b|inverse/i;

// Default Tailwind and framework scales: defined, but not a brand decision.
const SCALE_VARIABLE =
  /^--(tw-[\w-]+|(?:color-)?(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|grey|zinc|neutral|stone)-\d{2,3})$/i;

const SEMANTIC_VARIABLES: readonly [RegExp, SemanticRole, boolean][] = [
  [/success|positive/i, 'success', true],
  [/warning|warn|caution/i, 'warning', true],
  [/danger|error|destructive|negative|critical/i, 'danger', true],
  [/(^|[-_])info([-_]|$)/i, 'info', true],
  [/(^|[-_])green([-_]|$)/i, 'success', false],
  [/(^|[-_])(amber|yellow)([-_]|$)/i, 'warning', false],
  [/(^|[-_])red([-_]|$)/i, 'danger', false],
];

// A semantic tint (`--green-bg`) is a surface, not the semantic colour.
const SEMANTIC_SURFACE =
  /bg|background|surface|soft|light|tint|subtle|wash|muted/i;

// Border and outline shorthands and colours; not their radius, width or style.
const BORDER_COLOR_PROPERTY =
  /^(?:border|outline)(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-color)?$/;

const PROPERTY_ROLES: Readonly<Record<string, ColorRole | 'shadow'>> = {
  background: 'background',
  'background-color': 'background',
  'background-image': 'background',
  color: 'text',
  '-webkit-text-fill-color': 'text',
  'text-decoration-color': 'text',
  'caret-color': 'text',
  'column-rule-color': 'border',
  fill: 'accent',
  stroke: 'accent',
  'accent-color': 'accent',
  'stop-color': 'accent',
  'flood-color': 'accent',
  'box-shadow': 'shadow',
  'text-shadow': 'shadow',
};

function colorRoleOf(property: string): ColorRole | 'shadow' | undefined {
  if (BORDER_COLOR_PROPERTY.test(property)) return 'border';
  return PROPERTY_ROLES[property];
}

/** Inline custom properties (Framer's `--framer-text-color`) say their role in the name. */
function customPropertyRole(name: string): ColorRole {
  if (/bg|background|surface|fill-color/i.test(name)) return 'background';
  if (/text-color|foreground|[-_]fg\b|font-color|link/i.test(name))
    return 'text';
  if (/border|outline|divider|stroke/i.test(name)) return 'border';
  if (/fill|accent|icon/i.test(name)) return 'accent';
  return 'variable';
}

function variableBoost(name: string): number {
  if (SCALE_VARIABLE.test(name)) return 0.1;
  if (BRAND_VARIABLE.test(name) && !ON_COLOR_VARIABLE.test(name)) return 3;
  if (/(^|[-_])secondary([-_]|$)/i.test(name)) return 1.5;
  return 1;
}

function semanticOf(name: string): ColorUsage['semantic'] {
  if (SEMANTIC_SURFACE.test(name) || ON_COLOR_VARIABLE.test(name))
    return undefined;
  for (const [pattern, role, strong] of SEMANTIC_VARIABLES) {
    if (pattern.test(name)) return { role, strong };
  }
  return undefined;
}

function radiusPx(value: string): number | undefined {
  const first = value.trim().split(/\s+/)[0] ?? '';
  const match = first.match(/^(\d*\.?\d+)(px|rem|em)?$/i);
  if (!match) return undefined;

  const amount = Number.parseFloat(match[1]);
  const unit = (match[2] ?? 'px').toLowerCase();
  return unit === 'px' ? amount : amount * 16;
}

/** Substitutes `var(--name, fallback)` references, up to eight levels deep. */
export function resolveVariables(
  value: string,
  lookup: (name: string) => string | undefined,
  onFallback?: () => void,
  depth = 0
): string {
  if (depth > 8 || !value.includes('var(')) return value;

  let result = '';
  let index = 0;
  while (index < value.length) {
    const start = value.indexOf('var(', index);
    if (start === -1) {
      result += value.slice(index);
      break;
    }
    result += value.slice(index, start);

    // Find the matching parenthesis of this var( call.
    let level = 0;
    let end = start + 3;
    for (; end < value.length; end++) {
      if (value[end] === '(') level++;
      else if (value[end] === ')') {
        level--;
        if (level === 0) break;
      }
    }

    const inner = value.slice(start + 4, end);
    const comma = inner.indexOf(',');
    const name = (comma === -1 ? inner : inner.slice(0, comma)).trim();
    const fallback = comma === -1 ? undefined : inner.slice(comma + 1).trim();
    const defined = lookup(name);
    if (defined === undefined && fallback !== undefined) onFallback?.();
    const replacement = defined ?? fallback ?? '';
    result += resolveVariables(replacement, lookup, onFallback, depth + 1);
    index = end + 1;
  }
  return result;
}

type Resolve = (value: string, onFallback?: () => void) => string;

type Tally = {
  usages: Map<ColorHex, ColorUsage>;
  fonts: Map<string, FontUsage>;
  radii: Map<number, number>;
  headingWeights: Map<number, number>;
  pillControls: number;
  shadowWeight: number;
  globalBackground: { light?: ColorHex; dark?: ColorHex };
  globalText: { light?: ColorHex; dark?: ColorHex };
};

function addColor(
  tally: Tally,
  color: ParsedColor,
  role: ColorRole | 'shadow',
  weight: number,
  dark: boolean
): void {
  let usage = tally.usages.get(color.hex);
  if (!usage) {
    usage = {
      hex: color.hex,
      color,
      weight: 0,
      darkWeight: 0,
      roles: { background: 0, text: 0, border: 0, accent: 0, variable: 0 },
      variables: [],
      brandVariable: false,
    };
    tally.usages.set(color.hex, usage);
  }

  const factor = role === 'shadow' ? SHADOW_FACTOR : ROLE_FACTOR[role];
  const amount = weight * factor * Math.min(1, color.alpha);
  if (dark) {
    usage.darkWeight += amount;
    return;
  }
  usage.weight += amount;
  usage.roles[role === 'shadow' ? 'border' : role] += amount;
}

function colorsIn(value: string): ParsedColor[] {
  const colors: ParsedColor[] = [];
  for (const literal of findColorLiterals(value)) {
    const color = parseColor(literal);
    // Faint overlays and shadows say nothing about the brand.
    if (color && color.alpha >= 0.2) colors.push(color);
  }
  return colors;
}

function addFont(
  tally: Tally,
  stack: string,
  role: FontRole,
  weight: number
): void {
  const family = primaryFontFamily(stack);
  if (!family) return;

  const key = `${family.toLowerCase()}|${role}`;
  const generic = genericFontFamily(stack);
  const existing = tally.fonts.get(key);
  if (existing) {
    existing.weight += weight;
    existing.generic ??= generic;
    return;
  }
  tally.fonts.set(key, { family, role, weight, generic });
}

function fontRoleOf(info: SelectorInfo): FontRole {
  if (info.mono) return 'mono';
  if (info.heading) return 'heading';
  if (info.body) return 'body';
  return 'unknown';
}

function elementFontRole(element: HtmlElement): FontRole {
  if (/^h[1-6]$/.test(element.tag)) return 'heading';
  if (element.tag === 'code' || element.tag === 'pre' || element.tag === 'kbd')
    return 'mono';
  return 'body';
}

type DeclarationContext = {
  tally: Tally;
  info: SelectorInfo;
  weight: number;
  dark: boolean;
  resolve: Resolve;
};

function tallyColor(
  context: DeclarationContext,
  role: ColorRole | 'shadow',
  value: string,
  weight: number
): void {
  const { tally, info, dark } = context;
  const colors = colorsIn(value);
  for (const color of colors) addColor(tally, color, role, weight, dark);

  if (role === 'shadow' && !/^none$/i.test(value.trim()))
    tally.shadowWeight += weight;

  // The page's own surface: a single colour set on :root, html or body
  // (a gradient is decoration, not the surface).
  const surfaceRole = role === 'background' || role === 'text';
  if (!info.global || colors.length !== 1 || !surfaceRole) return;
  const slot =
    role === 'background' ? tally.globalBackground : tally.globalText;
  if (dark) slot.dark = colors[0].hex;
  else slot.light = colors[0].hex;
}

function tallyHeadingWeight(tally: Tally, value: string, weight: number): void {
  const numeric = value.trim() === 'bold' ? 700 : Number.parseInt(value, 10);
  // Also rejects NaN (`normal`, `var(...)`).
  if (!(numeric >= 100 && numeric <= 1000)) return;
  tally.headingWeights.set(
    numeric,
    (tally.headingWeights.get(numeric) ?? 0) + weight
  );
}

function tallyRadius(
  tally: Tally,
  info: SelectorInfo,
  value: string,
  weight: number
): void {
  const px = radiusPx(value);
  // Hairline rounding (0.5px) is anti-aliasing, not a shape decision.
  if (px === undefined || px < 2) return;
  if (px >= 100) {
    if (info.control) tally.pillControls += weight;
    return;
  }
  // Controls and cards carry the brand's shape; badges, code and
  // scrollbars only add noise.
  let factor = 0.3;
  if (info.control) factor = 2;
  else if (info.card) factor = 1.5;
  tally.radii.set(px, (tally.radii.get(px) ?? 0) + weight * factor);
}

/** Counts one ordinary (non-custom) declaration of a rule or a style attribute. */
function tallyDeclaration(
  context: DeclarationContext,
  declaration: CssDeclaration
): void {
  const { tally, info } = context;
  const { property } = declaration;
  let usedFallback = false;
  const value = context.resolve(declaration.value, () => {
    usedFallback = true;
  });
  const weight = usedFallback
    ? context.weight * FALLBACK_FACTOR
    : context.weight;

  const role = colorRoleOf(property);
  if (role) {
    tallyColor(context, role, value, weight);
  } else if (property === 'font-family') {
    // The face of h1/h2 and hero lines is the brand's display face; small
    // titles often keep the body font.
    addFont(tally, value, fontRoleOf(info), info.display ? weight * 2 : weight);
  } else if (property === 'font-weight' && info.heading) {
    tallyHeadingWeight(tally, value, weight);
  } else if (
    property === 'border-radius' ||
    /^border-(?:top|bottom)-(?:left|right)-radius$/.test(property)
  ) {
    tallyRadius(tally, info, value, weight);
  }
}

type Variables = {
  customProperties: CustomProperty[];
  light: Map<string, string>;
  dark: Map<string, string>;
  scoped: Map<string, string>;
  hasDarkStyles: boolean;
};

function isDarkMedia(rule: CssRule): boolean {
  return rule.conditions.some((condition) => DARK_MEDIA.test(condition));
}

/**
 * Custom property definitions. Global light definitions win the way the
 * cascade would (the last one); scoped ones only fill gaps.
 */
function collectVariables(
  rules: readonly CssRule[],
  statistics: ElementStatistics
): Variables {
  const variables: Variables = {
    customProperties: [],
    light: new Map(),
    dark: new Map(),
    scoped: new Map(),
    hasDarkStyles: false,
  };

  for (const rule of rules) {
    for (const { info, dark } of summarizeSelectors(
      rule.selectors,
      isDarkMedia(rule),
      statistics
    )) {
      if (dark) variables.hasDarkStyles = true;

      for (const { property: name, value } of rule.declarations) {
        if (!name.startsWith('--')) continue;
        variables.customProperties.push({
          name,
          value,
          dark,
          global: info.global,
        });

        if (dark) variables.dark.set(name, value);
        else if (info.global) variables.light.set(name, value);
        else if (!variables.scoped.has(name)) variables.scoped.set(name, value);
      }
    }
  }
  return variables;
}

/** What the definitions say on their own: brand names, semantics, fonts, radii. */
function tallyVariableDefinitions(
  tally: Tally,
  customProperties: readonly CustomProperty[],
  resolvers: { light: Resolve; dark: Resolve }
): void {
  for (const property of customProperties) {
    const value = (property.dark ? resolvers.dark : resolvers.light)(
      property.value
    );
    const fontRole = fontRoleOfVariable(property.name);
    if (fontRole) {
      addFont(tally, value, fontRole, 2);
      continue;
    }
    if (/radius|rounded/i.test(property.name)) {
      const px = radiusPx(value);
      if (px !== undefined && px > 0 && px < 100)
        tally.radii.set(px, (tally.radii.get(px) ?? 0) + 2);
      continue;
    }

    const colors = colorsIn(value);
    if (colors.length !== 1) continue;
    const [color] = colors;
    addColor(
      tally,
      color,
      'variable',
      variableBoost(property.name),
      property.dark
    );
    if (property.dark) continue;

    const usage = tally.usages.get(color.hex);
    if (!usage) continue;
    if (!usage.variables.includes(property.name))
      usage.variables.push(property.name);
    if (variableBoost(property.name) >= 3) usage.brandVariable = true;
    const semantic = semanticOf(property.name);
    if (
      semantic &&
      (!usage.semantic || (semantic.strong && !usage.semantic.strong))
    ) {
      usage.semantic = semantic;
    }
  }
}

/** Every ordinary declaration, weighted by how much its rule is used. */
function tallyRules(
  tally: Tally,
  rules: readonly CssRule[],
  statistics: ElementStatistics,
  resolvers: { light: Resolve; dark: Resolve }
): void {
  for (const rule of rules) {
    if (rule.conditions.some((condition) => /^@media\s+print/i.test(condition)))
      continue;

    for (const { info, dark } of summarizeSelectors(
      rule.selectors,
      isDarkMedia(rule),
      statistics
    )) {
      const context: DeclarationContext = {
        tally,
        info,
        weight: ruleWeight(info),
        dark,
        resolve: dark ? resolvers.dark : resolvers.light,
      };
      for (const declaration of rule.declarations) {
        if (!declaration.property.startsWith('--'))
          tallyDeclaration(context, declaration);
      }
    }
  }
}

function inlineSelectorInfo(element: HtmlElement): SelectorInfo {
  return {
    usage: 1,
    global: false,
    dark: false,
    state: false,
    control: element.tag === 'button' || element.tag === 'a',
    heading: /^h[1-6]$/.test(element.tag),
    display: /^h[12]$/.test(element.tag),
    mono: element.tag === 'code' || element.tag === 'pre',
    body: true,
    card: false,
  };
}

/** Style attributes, where page builders put most of a page's colours and fonts. */
function tallyInlineStyles(
  tally: Tally,
  page: PageInfo,
  resolveLight: Resolve
): void {
  for (const { element, declarations } of page.inlineStyles) {
    const info = inlineSelectorInfo(element);
    const context: DeclarationContext = {
      tally,
      info,
      weight: info.control ? 1.8 : 1,
      dark: false,
      resolve: resolveLight,
    };
    // A link colour only matters where there are links (page builders stamp
    // a default `--framer-link-text-color` on every text block).
    const hasLinks =
      element.tag === 'a' ||
      page.doc.elements.some(
        (other) =>
          other.tag === 'a' &&
          other.start > element.start &&
          other.end <= element.end
      );

    for (const declaration of declarations) {
      if (!declaration.property.startsWith('--')) {
        tallyDeclaration(context, declaration);
        continue;
      }
      const value = resolveLight(declaration.value);
      if (/font-family/i.test(declaration.property)) {
        addFont(tally, value, elementFontRole(element), info.display ? 2 : 1);
        continue;
      }
      if (/link/i.test(declaration.property) && !hasLinks) continue;
      for (const color of colorsIn(value)) {
        addColor(
          tally,
          color,
          customPropertyRole(declaration.property),
          context.weight,
          false
        );
      }
    }
  }
}

/** SVG paint attributes: icons and illustrations, a weak but real signal. */
function tallySvgPaint(
  tally: Tally,
  page: PageInfo,
  resolveLight: Resolve
): void {
  for (const element of page.doc.elements) {
    for (const attribute of ['fill', 'stroke', 'stop-color'] as const) {
      const value = element.attrs[attribute];
      if (!value) continue;
      for (const color of colorsIn(resolveLight(value)))
        addColor(tally, color, 'accent', 0.25, false);
    }
  }
}

function fontFaceFilesOf(sheets: readonly CssSheet[]): Record<string, string> {
  const files: Record<string, string> = {};
  for (const face of sheets.flatMap((sheet) => sheet.fontFaces)) {
    const fromFile = face.sources.map(familyFromFontFile).find(Boolean);
    if (fromFile && !(face.family in files)) files[face.family] = fromFile;
  }
  return files;
}

function byWeight<T extends { weight: number }>(entries: Iterable<T>): T[] {
  return [...entries].sort((a, b) => b.weight - a.weight);
}

/**
 * Tallies how the page's CSS (stylesheets, `<style>` blocks, `style`
 * attributes and SVG paint attributes) uses colours, fonts and radii.
 */
export function tallyStyles(
  page: PageInfo,
  sheets: readonly CssSheet[]
): StyleFacts {
  const statistics = elementStatistics(page);
  const rules = sheets.flatMap((sheet) => sheet.rules);
  const variables = collectVariables(rules, statistics);

  const lookupLight = (name: string) =>
    variables.light.get(name) ?? variables.scoped.get(name);
  const lookupDark = (name: string) =>
    variables.dark.get(name) ?? lookupLight(name);
  const resolvers = {
    light: (value: string, onFallback?: () => void) =>
      resolveVariables(value, lookupLight, onFallback),
    dark: (value: string, onFallback?: () => void) =>
      resolveVariables(value, lookupDark, onFallback),
  };

  const tally: Tally = {
    usages: new Map(),
    fonts: new Map(),
    radii: new Map(),
    headingWeights: new Map(),
    pillControls: 0,
    shadowWeight: 0,
    globalBackground: {},
    globalText: {},
  };
  tallyVariableDefinitions(tally, variables.customProperties, resolvers);
  tallyRules(tally, rules, statistics, resolvers);
  tallyInlineStyles(tally, page, resolvers.light);
  // A family the page loads from Google Fonts is one it means to use.
  for (const family of page.googleFontFamilies)
    addFont(tally, family, 'unknown', 3);
  tallySvgPaint(tally, page, resolvers.light);

  const fontFaces = sheets.flatMap((sheet) => sheet.fontFaces);
  return {
    customProperties: variables.customProperties,
    colors: byWeight(tally.usages.values()),
    surfaces: {
      background: tally.globalBackground.light,
      text: tally.globalText.light,
      darkBackground: tally.globalBackground.dark,
      darkText: tally.globalText.dark,
    },
    fonts: byWeight(tally.fonts.values()),
    fontFaceFamilies: [...new Set(fontFaces.map((face) => face.family))],
    fontFaceFiles: fontFaceFilesOf(sheets),
    radii: byWeight(
      [...tally.radii.entries()].map(([px, weight]) => ({ px, weight }))
    ),
    headingWeights: byWeight(
      [...tally.headingWeights.entries()].map(([value, weight]) => ({
        value,
        weight,
      }))
    ),
    pillControls: tally.pillControls,
    shadowWeight: tally.shadowWeight,
    hasDarkStyles: variables.hasDarkStyles,
    variables: new Map([...variables.scoped, ...variables.light]),
  };
}
