import { createSignal } from 'solid-js';
import { runtimeWorldText } from '../../seed/world/rewrite';
import { svgParts } from './svg';
import type { BrandLogo } from './types';

/**
 * What the app shows of the applied brand outside the studio: the name and
 * marks that replace "Macro" in the chrome. Like the theme signals, this is
 * document-wide (the app has one name at a time) and read by the guarded
 * mount points in app code (i18n `t()`, the tab title, the favicon, the mark
 * component). Kits and their editing state live in the studio's context.
 */
export type AppliedIdentity = {
  kitId: string;
  appName: string;
  /** The kit's house AI, where the app names Macro as the one who acts. */
  aiName?: string;
  /** Square mark (24×24 slots across the app); `undefined` falls back to a monogram. */
  icon?: BrandLogo;
  favicon?: BrandLogo;
  wordmark?: BrandLogo;
  /** The wordmark for dark surfaces (e.g. white lettering), when the kit has one. */
  inverted?: BrandLogo;
  /** CSS family for monogram and wordmark text. */
  headingFamily: string;
  headingWeight?: number;
};

const [identity, setIdentity] = /* @__PURE__ */ createSignal<
  AppliedIdentity | undefined
>(undefined);

/** The applied brand, or `undefined` while the app is plain Macro. Reactive. */
export const appliedIdentity = identity;

export function setAppliedIdentity(next: AppliedIdentity | undefined): void {
  setIdentity(next);
}

const PRODUCT_NAME = /\bMacro\b/g;
/**
 * Where Macro is the one asked or at work: "Ask Macro", "@Macro", "Macro
 * fragen", "Macro AI", "Macro-KI", "How should Macro change it?", "Was soll
 * Macro ändern?", "entscheidet Macro selbst".
 */
const AI_NAME =
  /(?<=Ask |@|\b[Ss]hould |\b[Ss]oll |\bentscheidet )Macro\b|\bMacro(?= (AI|fragen|KI)\b)|\bMacro(?=-KI)/g;

/** `value` with the AI's name where the AI is meant, then the product's name. */
export function withBrandNames(
  value: string,
  name: string,
  aiName: string | undefined
): string {
  const asAi = aiName ? value.replace(AI_NAME, () => aiName) : value;
  return asAi.replace(PRODUCT_NAME, () => name);
}

/** The app's name: the applied brand's, `undefined` for Macro. Reactive. */
export function brandAppName(): string | undefined {
  const name = identity()?.appName.trim();
  return name && name !== 'Macro' ? name : undefined;
}

/**
 * `text` with the product name "Macro" replaced by the applied brand's name,
 * and the default cast's words (the people and the company of the demo
 * world) replaced by the brand's own team when its world pack has one
 * (`seed/world/rewrite.ts`; no effect without such a pack). Reactive.
 */
export function brandText(text: string): string {
  const name = brandAppName();
  const swapped =
    name && text.includes('Macro')
      ? withBrandNames(text, name, identity()?.aiName)
      : text;
  return runtimeWorldText(swapped);
}

/** The first letter of a name, for monogram marks (`Kira` → `K`). */
export function monogramOf(name: string): string {
  const letter = [...name.trim()][0] ?? 'M';
  return letter.toLocaleUpperCase();
}

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/**
 * A 24×24 SVG of the brand's square mark for the favicon renderer, which
 * paints `currentColor` in the theme accent. An SVG mark is nested (sanitized)
 * so `currentColor` still applies; a raster mark is embedded as an image; a
 * kit without a mark gets its monogram in the heading font.
 */
export function brandMarkSvg(
  brand: AppliedIdentity,
  options: { badge?: boolean } = {}
): string {
  const mark = brand.favicon ?? brand.icon;
  const badge = options.badge
    ? '<defs><mask id="brand-badge-hole"><rect width="24" height="24" fill="white"/><circle r="5" cx="21" cy="3" fill="black"/></mask></defs>'
    : '';
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">${badge}<g${options.badge ? ' mask="url(#brand-badge-hole)"' : ''}>`;
  const close = '</g></svg>';

  const parts = mark?.svg ? svgParts(mark.svg, 'brand-favicon-') : null;
  if (parts) {
    const attributes = Object.entries(parts.rootAttributes)
      .map(([name, value]) => ` ${name}="${escapeXml(value)}"`)
      .join('');
    return `${open}<svg width="24" height="24" viewBox="${escapeXml(parts.viewBox)}" preserveAspectRatio="xMidYMid meet"${attributes}>${parts.inner}</svg>${close}`;
  }
  if (mark?.dataUrl) {
    return `${open}<image href="${escapeXml(mark.dataUrl)}" width="24" height="24" preserveAspectRatio="xMidYMid meet"/>${close}`;
  }

  const weight = brand.headingWeight ?? 700;
  return `${open}<text x="12" y="12.5" text-anchor="middle" dominant-baseline="central" font-size="19" font-weight="${weight}" font-family="${escapeXml(brand.headingFamily)}">${escapeXml(monogramOf(brand.appName))}</text>${close}`;
}

/** The favicon SVG for the applied brand, or `undefined` for Macro's own. Reactive. */
export function brandFaviconSvg(badge?: boolean): string | undefined {
  const brand = identity();
  return brand ? brandMarkSvg(brand, { badge }) : undefined;
}
