// What a CSS rule's selectors say about the rule: how many elements of the
// page it reaches, whether it styles the dark appearance, a control, a
// heading or body text. The importer weights each declaration with this.

import type { PageInfo } from './page';

export type SelectorInfo = {
  /** Elements on the page the selector reaches (25 for :root, html and body). */
  usage: number;
  global: boolean;
  dark: boolean;
  /** Only in a state (`:hover`, `:focus`), not at rest. */
  state: boolean;
  control: boolean;
  heading: boolean;
  /** A top-level heading or hero (`h1`, `h2`, `.display`): its font is the display face. */
  display: boolean;
  mono: boolean;
  body: boolean;
  card: boolean;
};

/** How often each class and tag occurs in the page. */
export type ElementStatistics = {
  classCounts: ReadonlyMap<string, number>;
  tagCounts: ReadonlyMap<string, number>;
};

export const DARK_MEDIA = /prefers-color-scheme\s*:\s*dark/i;

const DARK_SELECTOR =
  /\.dark\b|\.dark-mode\b|\.theme-dark\b|\[data-(?:theme|mode|color-scheme|bs-theme|color-mode)\s*=\s*["']?dark/i;

// Everything that is not the dark marker of a theme selector.
const THEME_ATTRIBUTE =
  /\[data-(?:theme|mode|color-scheme|bs-theme|color-mode)[^\]]*\]/gi;

// A rule's selectors read as global when nothing but these remains.
const GLOBAL_COMPOUND = /^(?::root|html|body|\*|:host)?(?::where\([^)]*\))?$/i;

// Usage counted for :root, html and body: more than a typical class.
const GLOBAL_USAGE = 25;

export function elementStatistics(page: PageInfo): ElementStatistics {
  const classCounts = new Map<string, number>();
  const tagCounts = new Map<string, number>();
  for (const element of page.doc.elements) {
    tagCounts.set(element.tag, (tagCounts.get(element.tag) ?? 0) + 1);
    for (const name of (element.attrs.class ?? '').split(/\s+/)) {
      if (name) classCounts.set(name, (classCounts.get(name) ?? 0) + 1);
    }
  }
  return { classCounts, tagCounts };
}

function unescapeClass(name: string): string {
  return name.replace(/\\(.)/g, '$1');
}

/** The last compound of a selector (`.nav a:hover` → `a:hover`). */
function lastCompound(selector: string): string {
  let depth = 0;
  let start = 0;
  for (let i = 0; i < selector.length; i++) {
    const char = selector[i];
    if (char === '\\') {
      i++;
      continue;
    }
    if (char === '(' || char === '[') depth++;
    else if (char === ')' || char === ']') depth = Math.max(0, depth - 1);
    else if (
      depth === 0 &&
      (char === ' ' || char === '>' || char === '+' || char === '~')
    ) {
      start = i + 1;
    }
  }
  return selector.slice(start).trim();
}

function usageOf(
  compound: string,
  global: boolean,
  statistics: ElementStatistics
): number {
  if (global) return GLOBAL_USAGE;

  const classes = [...compound.matchAll(/\.((?:\\.|[\w-])+)/g)].map((match) =>
    unescapeClass(match[1])
  );
  if (classes.length > 0) {
    return Math.min(
      ...classes.map((name) => statistics.classCounts.get(name) ?? 0)
    );
  }

  const tag = compound.match(/^[a-z][a-z0-9-]*/i)?.[0].toLowerCase();
  return tag ? (statistics.tagCounts.get(tag) ?? 0) : 0;
}

function analyzeSelector(
  selector: string,
  statistics: ElementStatistics
): SelectorInfo {
  const compound = lastCompound(selector);
  const withoutTheme = compound
    .replace(DARK_SELECTOR, '')
    .replace(THEME_ATTRIBUTE, '')
    .replace(/\.(?:light|theme-light)\b/gi, '');
  const global = GLOBAL_COMPOUND.test(withoutTheme.trim());
  const tag = compound.match(/^[a-z][a-z0-9-]*/i)?.[0].toLowerCase();

  return {
    usage: usageOf(compound, global, statistics),
    global,
    dark: DARK_SELECTOR.test(selector),
    state:
      /:(?:hover|focus|focus-visible|focus-within|active|visited|checked|disabled)\b/i.test(
        selector
      ),
    control:
      tag === 'button' ||
      /\b(?:button|btn|cta|primary|brand|accent|action|submit)\b/i.test(
        selector
      ),
    heading:
      /(?:^|[\s>+~,])h[1-6]\b/i.test(selector) ||
      /\.[\w-]*(?:heading|headline|title|display|hero)[\w-]*/i.test(selector),
    display:
      /(?:^|[\s>+~,])h[12]\b/i.test(selector) ||
      /\.[\w-]*(?:display|hero|headline)[\w-]*/i.test(selector),
    mono: /(?:^|[\s>+~])(?:code|pre|kbd|samp)\b|[.-]mono(?:space)?\b/i.test(
      selector
    ),
    body:
      global ||
      /(?:^|[\s>+~])(?:p|main|article)\b/i.test(selector) ||
      /\.(?:prose|body)\b/i.test(selector),
    card: /card|tile|panel|modal|dialog|popover|input|field|select/i.test(
      selector
    ),
  };
}

function mergeInfo(group: SelectorInfo, info: SelectorInfo): void {
  group.usage += info.usage;
  group.global ||= info.global;
  group.state &&= info.state;
  group.control ||= info.control;
  group.heading ||= info.heading;
  group.display ||= info.display;
  group.mono ||= info.mono;
  group.body ||= info.body;
  group.card ||= info.card;
}

/**
 * One summary per appearance for a rule's selector list, so `h1, h2, h3`
 * counts as one rule used by all three, not as three rules.
 */
export function summarizeSelectors(
  selectors: readonly string[],
  darkMedia: boolean,
  statistics: ElementStatistics
): { info: SelectorInfo; dark: boolean }[] {
  const groups = new Map<boolean, SelectorInfo>();
  for (const selector of selectors) {
    const info = analyzeSelector(selector, statistics);
    const dark = darkMedia || info.dark;
    const group = groups.get(dark);
    if (group) mergeInfo(group, info);
    else groups.set(dark, { ...info, dark });
  }
  return [...groups.entries()].map(([dark, info]) => ({ info, dark }));
}

/** How much one rule says about the brand: used often, a control, not a hover state. */
export function ruleWeight(info: SelectorInfo): number {
  const base = info.usage > 0 ? 1 + Math.log2(1 + info.usage) : 0.15;
  return base * (info.state ? 0.5 : 1) * (info.control ? 1.8 : 1);
}
