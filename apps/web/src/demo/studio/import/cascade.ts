// A small CSS cascade for logo SVGs. A logo inlined on a page often takes
// its colours from the page's stylesheet (`.brand { color: #fff }` around a
// `fill="currentColor"` drawing, `.logo path { fill: var(--navy) }`). Cut out
// of the page, it would turn black. This resolves the paint properties for
// the logo's elements so they can be written into the extracted SVG.
//
// Selector support is deliberately small: type, class, id and attribute
// selectors with descendant and child combinators. State pseudo-classes and
// pseudo-elements never match; structural ones are treated as matching.

import type { CssDeclaration, CssSheet } from './css';
import type { HtmlElement } from './html';

/** Properties that decide how an SVG drawing looks. */
const PAINT_PROPERTIES = new Set([
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'color',
  'opacity',
  'stop-color',
  'stop-opacity',
  'display',
  'visibility',
]);

/** Paint properties an SVG element takes from its parent. */
const INHERITED_PROPERTIES = new Set([
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'color',
  'visibility',
]);

// Pseudo-classes and elements that depend on state or create boxes: a rule
// using them does not describe the logo at rest.
const STATEFUL_PSEUDO =
  /::?(?:hover|focus|focus-visible|focus-within|active|visited|checked|disabled|before|after|selection|placeholder|target|marker)\b/i;

type Compound = {
  tag?: string;
  id?: string;
  classes: string[];
  attributes: { name: string; value?: string }[];
};

type IndexedRule = {
  compounds: Compound[];
  specificity: number;
  order: number;
  important: CssDeclaration[];
  normal: CssDeclaration[];
};

export type PaintStyle = Readonly<Record<string, string>>;

export type PaintCascade = {
  /** Paint declarations that apply to the element itself (rules, then its style attribute). */
  styleOf(element: HtmlElement): PaintStyle;
  /** Inherited paint properties the element's ancestors pass down to it. */
  inheritedBy(element: HtmlElement): PaintStyle;
};

function parseCompound(text: string): Compound | undefined {
  const compound: Compound = { classes: [], attributes: [] };
  if (/^:root/i.test(text)) compound.tag = 'html';

  // Structural pseudo-classes (:first-child, :not(…)) are treated as matching.
  let rest = text.replace(
    /:(?:not|is|where|has|nth-[\w-]+)\([^)]*\)|:[\w-]+/g,
    ''
  );
  const tag = rest.match(/^(?:\*|[a-z][\w-]*)/i);
  if (tag) {
    if (tag[0] !== '*') compound.tag = tag[0].toLowerCase();
    rest = rest.slice(tag[0].length);
  }

  const pattern =
    /#((?:\\.|[\w-])+)|\.((?:\\.|[\w-])+)|\[\s*([\w:-]+)\s*(?:[~|^$*]?=\s*(['"]?)(.*?)\4)?\s*\]/g;
  let consumed = 0;
  for (const match of rest.matchAll(pattern)) {
    consumed += match[0].length;
    if (match[1]) compound.id = match[1].replace(/\\(.)/g, '$1');
    else if (match[2]) compound.classes.push(match[2].replace(/\\(.)/g, '$1'));
    else if (match[3])
      compound.attributes.push({
        name: match[3].toLowerCase(),
        value: match[5],
      });
  }
  // Leftover text means syntax this matcher does not understand.
  return consumed === rest.length ? compound : undefined;
}

/** Compounds from left to right, or `undefined` for selectors it cannot match. */
function parseSelector(selector: string): Compound[] | undefined {
  if (
    STATEFUL_PSEUDO.test(selector) ||
    /[+~]/.test(selector.replace(/\[[^\]]*\]/g, ''))
  ) {
    return undefined;
  }
  const parts = selector
    .replace(/\s*>\s*/g, ' ')
    .trim()
    .split(/\s+/);
  const compounds: Compound[] = [];
  for (const part of parts) {
    const compound = parseCompound(part);
    if (!compound) return undefined;
    compounds.push(compound);
  }
  return compounds.length > 0 ? compounds : undefined;
}

function specificityOf(compounds: readonly Compound[]): number {
  let score = 0;
  for (const compound of compounds) {
    if (compound.id) score += 100;
    score += 10 * (compound.classes.length + compound.attributes.length);
    if (compound.tag) score += 1;
  }
  return score;
}

function matchesCompound(compound: Compound, element: HtmlElement): boolean {
  if (compound.tag && compound.tag !== element.tag) return false;
  if (compound.id && element.attrs.id !== compound.id) return false;
  if (compound.classes.length > 0) {
    const classes = (element.attrs.class ?? '').split(/\s+/);
    if (!compound.classes.every((name) => classes.includes(name))) return false;
  }
  return compound.attributes.every((attribute) => {
    const value = element.attrs[attribute.name];
    if (value === undefined) return false;
    return (
      attribute.value === undefined ||
      value.split(/\s+/).includes(attribute.value) ||
      value === attribute.value
    );
  });
}

/** Right-to-left match with descendant semantics (a child combinator is treated as one). */
function matchesSelector(
  compounds: readonly Compound[],
  element: HtmlElement
): boolean {
  if (!matchesCompound(compounds[compounds.length - 1], element)) return false;

  let index = compounds.length - 2;
  let ancestor = element.parent;
  while (index >= 0 && ancestor && ancestor.tag !== '#document') {
    if (matchesCompound(compounds[index], ancestor)) index--;
    ancestor = ancestor.parent;
  }
  return index < 0;
}

function indexRules(sheets: readonly CssSheet[]): IndexedRule[] {
  const indexed: IndexedRule[] = [];
  let order = 0;
  for (const sheet of sheets) {
    for (const rule of sheet.rules) {
      order++;
      // Print, dark-mode and narrow-screen variants are not the logo at rest.
      if (
        rule.conditions.some((condition) =>
          /print|prefers-color-scheme\s*:\s*dark|max-width/i.test(condition)
        )
      ) {
        continue;
      }
      const paint = rule.declarations.filter((declaration) =>
        PAINT_PROPERTIES.has(declaration.property)
      );
      if (paint.length === 0) continue;

      for (const selector of rule.selectors) {
        const compounds = parseSelector(selector);
        if (!compounds) continue;
        indexed.push({
          compounds,
          specificity: specificityOf(compounds),
          order,
          important: paint.filter((declaration) => declaration.important),
          normal: paint.filter((declaration) => !declaration.important),
        });
      }
    }
  }
  return indexed;
}

/**
 * Builds the cascade for one page. `resolve` substitutes `var()` references
 * with the page's custom properties.
 */
export function createPaintCascade(
  sheets: readonly CssSheet[],
  resolve: (value: string) => string,
  parseStyleAttribute: (style: string) => readonly CssDeclaration[]
): PaintCascade {
  const rules = indexRules(sheets);
  const cache = new Map<HtmlElement, PaintStyle>();

  const styleOf = (element: HtmlElement): PaintStyle => {
    const cached = cache.get(element);
    if (cached) return cached;

    const matching = rules
      .filter((rule) => matchesSelector(rule.compounds, element))
      .sort((a, b) => a.specificity - b.specificity || a.order - b.order);

    const style: Record<string, string> = {};
    for (const rule of matching) {
      for (const declaration of rule.normal)
        style[declaration.property] = resolve(declaration.value);
    }
    for (const declaration of parseStyleAttribute(element.attrs.style ?? '')) {
      if (PAINT_PROPERTIES.has(declaration.property)) {
        style[declaration.property] = resolve(declaration.value);
      }
    }
    for (const rule of matching) {
      for (const declaration of rule.important)
        style[declaration.property] = resolve(declaration.value);
    }

    cache.set(element, style);
    return style;
  };

  const inheritedBy = (element: HtmlElement): PaintStyle => {
    const chain: HtmlElement[] = [];
    for (
      let ancestor = element.parent;
      ancestor && ancestor.tag !== '#document';
      ancestor = ancestor.parent
    ) {
      chain.unshift(ancestor);
    }

    const inherited: Record<string, string> = {};
    for (const ancestor of chain) {
      const own = styleOf(ancestor);
      for (const [property, value] of Object.entries(own)) {
        if (
          INHERITED_PROPERTIES.has(property) &&
          !/^(?:inherit|unset|initial)$/i.test(value)
        ) {
          inherited[property] = value;
        }
      }
      // SVG presentation attributes on ancestors (a wrapping <svg fill="…">).
      for (const property of ['fill', 'stroke', 'color'] as const) {
        const attribute = ancestor.attrs[property];
        if (attribute && !(property in own))
          inherited[property] = resolve(attribute);
      }
    }
    return inherited;
  };

  return { styleOf, inheritedBy };
}
