import type { ColorHex } from '../engine/types';
import { parseColor } from './color';
import { type CssDeclaration, parseDeclarationList } from './css';
import {
  closest,
  descendants,
  type HtmlDocument,
  type HtmlElement,
  innerSource,
  outerHtml,
  parseHtml,
  textContent,
} from './html';

/** A favicon, touch icon, mask icon or manifest icon the page declares. */
export type IconLink = {
  url: string;
  rel: 'icon' | 'apple-touch-icon' | 'mask-icon' | 'manifest' | 'well-known';
  type?: string;
  sizes?: string;
  media?: string;
  /** The mask icon's colour attribute (Safari pinned tabs): a brand colour. */
  color?: ColorHex;
  /** Largest declared edge in px; scalable icons count as 1024. */
  largest: number;
};

/** An image or inline SVG that may be the site's logo. */
export type LogoCandidate = {
  key: string;
  kind: 'inline-svg' | 'image';
  url?: string;
  /** Inline markup, unsanitized; `svg.ts` cleans it before it is kept. */
  svg?: string;
  score: number;
  reasons: string[];
  /** width / height when the markup states it. */
  aspect?: number;
  label?: string;
  order: number;
};

/** Declarations from `style` attributes, with the element that carries them. */
export type InlineStyle = {
  element: HtmlElement;
  declarations: readonly CssDeclaration[];
};

export type PageInfo = {
  doc: HtmlDocument;
  url?: string;
  lang?: string;
  title?: string;
  siteName?: string;
  applicationName?: string;
  description?: string;
  ogImage?: string;
  themeColors: { hex: ColorHex; media?: string }[];
  manifestUrl?: string;
  icons: IconLink[];
  stylesheetUrls: string[];
  /** `<style>` element contents, in document order. */
  inlineCss: string[];
  inlineStyles: InlineStyle[];
  googleFontFamilies: string[];
  logos: LogoCandidate[];
  /** Lower-case words the brand goes by (site name, host label). */
  brandWords: string[];
};

const LOGO_WORD = /logo|wordmark|signet|bildmarke|brand(?!ing)/i;

// Logos of other companies: partners, press, app stores, social networks.
const THIRD_PARTY =
  /partner|client|customer|kunde|referenz|reference|trusted|testimonial|press|presse|award|badge|certif|zertifi|siegel|seal|tiktok|linkedin|instagram|facebook|youtube|twitter|x-twitter|github|xing|whatsapp|telegram|discord|slack|apple|google|microsoft|play-store|app-store|appstore|googleplay|stripe|paypal|visa|mastercard|klarna|trustpilot|capterra|marquee|ticker|carousel|sponsor|investor|featured|integration/i;

const HEADER_NAME = /^(header|navbar|nav|navigation|topbar|top-bar|site-header|masthead)$/i;
const FOOTER_NAME = /^(footer|site-footer)$/i;

/** Resolves a URL against the page; `undefined` for scripts and broken values. */
export function resolveUrl(href: string | undefined, base: string | undefined): string | undefined {
  if (!href) return undefined;
  const trimmed = href.trim();
  if (!trimmed || /^javascript:/i.test(trimmed)) return undefined;
  if (/^data:/i.test(trimmed)) return trimmed;

  try {
    return new URL(trimmed, base).href;
  } catch {
    return undefined;
  }
}

function largestIconSize(sizes: string | undefined, type: string | undefined, url: string): number {
  if (type === 'image/svg+xml' || /\.svg(\?|#|$)/i.test(url)) return 1024;
  if (!sizes) return 0;
  if (/any/i.test(sizes)) return 1024;

  let largest = 0;
  for (const match of sizes.matchAll(/(\d+)\s*x\s*(\d+)/gi)) {
    largest = Math.max(largest, Number(match[1]), Number(match[2]));
  }
  return largest;
}

function iconRelOf(rel: readonly string[]): IconLink['rel'] | undefined {
  if (rel.includes('mask-icon')) return 'mask-icon';
  if (rel.some((token) => token.startsWith('apple-touch-icon'))) return 'apple-touch-icon';
  if (rel.includes('icon')) return 'icon';
  return undefined;
}

function attributeText(element: HtmlElement): string {
  const { attrs } = element;
  return [
    attrs.id,
    attrs.class,
    attrs.alt,
    attrs['aria-label'],
    attrs.title,
    attrs['data-framer-name'],
    attrs['data-name'],
    attrs['data-testid'],
  ]
    .filter(Boolean)
    .join(' ');
}

/** Attribute text of the element and its nearest ancestors. */
function contextText(element: HtmlElement, levels: number): string {
  const parts: string[] = [];
  let current: HtmlElement | undefined = element;
  for (let depth = 0; current && current.tag !== '#document' && depth <= levels; depth++) {
    parts.push(attributeText(current));
    current = current.parent;
  }
  return parts.join(' ');
}

function isInRegion(element: HtmlElement, tag: string, role: string, names: RegExp): boolean {
  return Boolean(
    closest(element, (candidate) => {
      if (candidate.tag === tag || candidate.attrs.role === role) return true;
      const framerName = candidate.attrs['data-framer-name'];
      if (framerName && names.test(framerName.trim())) return true;
      return (candidate.attrs.class ?? '')
        .split(/\s+/)
        .some((name) => names.test(name));
    })
  );
}

function isHomeHref(href: string | undefined, page: { url?: string }): boolean {
  if (href === undefined) return false;
  const trimmed = href.trim();
  if (trimmed === '' || trimmed === '/' || trimmed === '#' || trimmed === '#top' || trimmed === './') {
    return true;
  }
  if (/^\/(de|en|at|ch|de-de|de-at|en-us|en-gb)\/?$/i.test(trimmed)) return true;

  const resolved = resolveUrl(trimmed, page.url);
  if (!resolved || !page.url) return false;
  try {
    const target = new URL(resolved);
    const origin = new URL(page.url);
    return target.host === origin.host && (target.pathname === '/' || target.pathname === '');
  } catch {
    return false;
  }
}

function svgAspectFromAttributes(attrs: Readonly<Record<string, string>>): number | undefined {
  const viewBox = attrs.viewbox?.trim().split(/[\s,]+/).map(Number);
  if (viewBox && viewBox.length === 4 && viewBox[2] > 0 && viewBox[3] > 0) {
    return viewBox[2] / viewBox[3];
  }
  const width = Number.parseFloat(attrs.width ?? '');
  const height = Number.parseFloat(attrs.height ?? '');
  if (width > 0 && height > 0) return width / height;
  return undefined;
}

function svgMaxEdge(attrs: Readonly<Record<string, string>>): number | undefined {
  const width = Number.parseFloat(attrs.width ?? '');
  const height = Number.parseFloat(attrs.height ?? '');
  if (width > 0 || height > 0) return Math.max(width || 0, height || 0);
  return undefined;
}

/** The largest candidate of a `srcset`, else the first URL in it. */
function bestSrcsetUrl(srcset: string | undefined): string | undefined {
  if (!srcset) return undefined;

  let best: { url: string; size: number } | undefined;
  for (const entry of srcset.split(/,\s+/)) {
    const [url, descriptor = '1x'] = entry.trim().split(/\s+/);
    if (!url) continue;
    const size = Number.parseFloat(descriptor) || 1;
    if (!best || size > best.size) best = { url, size };
  }
  return best?.url;
}

function imageSource(element: HtmlElement): string | undefined {
  const { attrs } = element;
  const lazy = attrs['data-src'] ?? attrs['data-lazy-src'] ?? attrs['data-original'];
  const src = attrs.src;
  // Lazy loaders put a 1×1 placeholder in src and the real image elsewhere.
  if (lazy && (!src || src.startsWith('data:image/gif') || src.startsWith('data:image/svg+xml;base64,PHN2Zy'))) {
    return lazy;
  }
  return src ?? bestSrcsetUrl(attrs.srcset ?? attrs['data-srcset']);
}

/**
 * Inline `<svg>` that references symbols or gradients defined elsewhere in
 * the document (`<use href="#logo">`) gets those definitions copied in, so
 * the markup renders on its own.
 */
function withReferencedDefinitions(doc: HtmlDocument, svg: HtmlElement): string {
  const markup = outerHtml(doc, svg);
  const localIds = new Set(
    descendants(svg)
      .map((element) => element.attrs.id)
      .filter((id): id is string => Boolean(id))
  );

  const referenced = new Set<string>();
  for (const match of markup.matchAll(/(?:href="#|url\(#|url\('#|url\("#)([\w:.-]+)/g)) {
    if (!localIds.has(match[1])) referenced.add(match[1]);
  }
  if (referenced.size === 0) return markup;

  const definitions: string[] = [];
  for (const element of doc.elements) {
    if (element.attrs.id && referenced.has(element.attrs.id)) {
      definitions.push(outerHtml(doc, element));
    }
  }
  if (definitions.length === 0) return markup;

  const startTagEnd = svg.contentStart - svg.start;
  return `${markup.slice(0, startTagEnd)}<defs>${definitions.join('')}</defs>${markup.slice(startTagEnd)}`;
}

type ScoreInput = {
  element: HtmlElement;
  kind: LogoCandidate['kind'];
  page: { url?: string; brandWords: string[] };
  total: number;
  label: string | undefined;
  aspect: number | undefined;
  maxEdge: number | undefined;
};

/** Scores how likely an image is the site's own logo; see the reasons it records. */
function scoreLogo(input: ScoreInput): { score: number; reasons: string[] } {
  const { element, page } = input;
  const reasons: string[] = [];
  let score = 0;

  const context = `${contextText(element, 4)} ${element.attrs.src ?? ''}`;
  const link = closest(element, (candidate) => candidate.tag === 'a', 6);

  if (LOGO_WORD.test(context) || LOGO_WORD.test(link ? attributeText(link) : '')) {
    score += 6;
    reasons.push('logo-attribute');
  }

  const labelText = `${input.label ?? ''} ${link?.attrs['aria-label'] ?? ''} ${element.attrs.src ?? ''}`.toLowerCase();
  if (page.brandWords.some((word) => word.length > 2 && labelText.includes(word))) {
    score += 4;
    reasons.push('brand-name');
  }

  if (isInRegion(element, 'header', 'banner', HEADER_NAME)) {
    score += 3;
    reasons.push('in-header');
  } else if (closest(element, (candidate) => candidate.tag === 'nav')) {
    score += 2;
    reasons.push('in-nav');
  }

  if (link && isHomeHref(link.attrs.href, page)) {
    score += 4;
    reasons.push('home-link');
  }

  if (isInRegion(element, 'footer', 'contentinfo', FOOTER_NAME)) {
    score += 1;
    reasons.push('in-footer');
  }

  if (THIRD_PARTY.test(context) || THIRD_PARTY.test(link?.attrs.href ?? '')) {
    score -= 9;
    reasons.push('third-party');
  }

  // A small square glyph without a logo hint is a UI icon (menu, search).
  const iconLike =
    !reasons.includes('logo-attribute') &&
    input.aspect !== undefined &&
    input.aspect > 0.8 &&
    input.aspect < 1.25 &&
    (input.maxEdge === undefined || input.maxEdge <= 32);
  if (iconLike) {
    score -= 4;
    reasons.push('icon-like');
  }

  if (closest(element, (candidate) => candidate.tag === 'button', 4) && !reasons.includes('home-link')) {
    score -= 2;
    reasons.push('in-button');
  }

  if (input.kind === 'inline-svg') score += 1;
  score += 2 * (1 - element.order / Math.max(1, input.total));

  return { score, reasons };
}

function collectLogos(
  doc: HtmlDocument,
  page: { url?: string; brandWords: string[] }
): LogoCandidate[] {
  const total = doc.elements.length;
  const candidates: LogoCandidate[] = [];

  for (const element of doc.elements) {
    if (element.tag === 'svg') {
      // Only outermost SVGs; nested ones are parts of a larger picture.
      const outer = element.parent && closest(element.parent, (candidate) => candidate.tag === 'svg');
      if (outer) continue;

      const titleElement = element.children.find((child) => child.tag === 'title');
      const label =
        element.attrs['aria-label'] ??
        (titleElement ? textContent(doc, titleElement) : undefined) ??
        element.attrs['data-framer-name'];
      const aspect = svgAspectFromAttributes(element.attrs);
      const { score, reasons } = scoreLogo({
        element,
        kind: 'inline-svg',
        page,
        total,
        label,
        aspect,
        maxEdge: svgMaxEdge(element.attrs),
      });
      if (score < 4) continue;

      candidates.push({
        key: `svg@${element.start}`,
        kind: 'inline-svg',
        svg: withReferencedDefinitions(doc, element),
        score,
        reasons,
        aspect,
        label,
        order: element.order,
      });
      continue;
    }

    if (element.tag !== 'img') continue;

    const url = resolveUrl(imageSource(element), page.url);
    if (!url) continue;

    const width = Number.parseFloat(element.attrs.width ?? '');
    const height = Number.parseFloat(element.attrs.height ?? '');
    const aspect = width > 0 && height > 0 ? width / height : undefined;
    const label = element.attrs.alt || element.attrs.title || undefined;
    const { score, reasons } = scoreLogo({
      element,
      kind: 'image',
      page,
      total,
      label,
      aspect,
      maxEdge: width > 0 || height > 0 ? Math.max(width || 0, height || 0) : undefined,
    });
    if (score < 4) continue;

    candidates.push({
      key: url,
      kind: 'image',
      url,
      score,
      reasons,
      aspect,
      label,
      order: element.order,
    });
  }

  // Keep the best-scored entry per image URL (a logo often repeats in the footer).
  const best = new Map<string, LogoCandidate>();
  for (const candidate of candidates) {
    const existing = best.get(candidate.key);
    if (!existing || candidate.score > existing.score) best.set(candidate.key, candidate);
  }
  return [...best.values()].sort((a, b) => b.score - a.score || a.order - b.order);
}

/** Family names from a Google Fonts stylesheet URL (css and css2 APIs). */
export function googleFontFamilies(href: string): string[] {
  try {
    const url = new URL(href);
    if (!url.hostname.endsWith('fonts.googleapis.com')) return [];
    return url.searchParams
      .getAll('family')
      .flatMap((value) => value.split('|'))
      .map((value) => value.split(':')[0].replace(/\+/g, ' ').trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function hostWords(url: string | undefined): string[] {
  if (!url) return [];
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    const label = host.split('.')[0];
    return [label, host].map((word) => word.toLowerCase());
  } catch {
    return [];
  }
}

/** Reads everything the importer needs from the page markup itself. */
export function readPage(html: string, url: string | undefined): PageInfo {
  const doc = parseHtml(html);
  const metas = new Map<string, string>();
  const themeColors: PageInfo['themeColors'] = [];
  const icons: IconLink[] = [];
  const stylesheetUrls: string[] = [];
  const inlineCss: string[] = [];
  const inlineStyles: InlineStyle[] = [];
  const fontFamilies = new Set<string>();
  let base = url;
  let lang: string | undefined;
  let title: string | undefined;
  let manifestUrl: string | undefined;

  for (const element of doc.elements) {
    const { attrs } = element;

    if (element.tag === 'html' && attrs.lang) {
      lang = attrs.lang.split('-')[0].toLowerCase();
    } else if (element.tag === 'base' && attrs.href) {
      base = resolveUrl(attrs.href, url) ?? base;
    } else if (element.tag === 'title' && title === undefined) {
      title = textContent(doc, element) || undefined;
    } else if (element.tag === 'style') {
      inlineCss.push(innerSource(doc, element));
    } else if (element.tag === 'meta') {
      const key = (attrs.name ?? attrs.property ?? attrs.itemprop ?? '').toLowerCase();
      const content = attrs.content?.trim();
      if (!key || !content) continue;

      if (key === 'theme-color' || key === 'msapplication-tilecolor') {
        const color = parseColor(content);
        if (color) themeColors.push({ hex: color.hex, media: attrs.media });
      }
      if (!metas.has(key)) metas.set(key, content);
    } else if (element.tag === 'link') {
      const rel = (attrs.rel ?? '').toLowerCase().split(/\s+/);
      const href = resolveUrl(attrs.href, base);
      if (!href) continue;

      if (rel.includes('stylesheet') || (rel.includes('preload') && attrs.as === 'style')) {
        if (googleFontFamilies(href).length > 0) {
          for (const family of googleFontFamilies(href)) fontFamilies.add(family);
        } else if (!stylesheetUrls.includes(href)) {
          stylesheetUrls.push(href);
        }
      } else if (rel.includes('manifest')) {
        manifestUrl = href;
      } else {
        const iconRel = iconRelOf(rel);
        if (!iconRel) continue;
        icons.push({
          url: href,
          rel: iconRel,
          type: attrs.type,
          sizes: attrs.sizes,
          media: attrs.media,
          color: attrs.color ? parseColor(attrs.color)?.hex : undefined,
          largest: largestIconSize(attrs.sizes, attrs.type, href),
        });
      }
    }

    if (attrs.style) {
      const declarations = parseDeclarationList(attrs.style);
      if (declarations.length > 0) inlineStyles.push({ element, declarations });
    }
  }

  const siteName = metas.get('og:site_name');
  const applicationName = metas.get('application-name') ?? metas.get('apple-mobile-web-app-title');
  const brandWords = [
    ...[siteName, applicationName].filter((word): word is string => Boolean(word)).map((word) => word.toLowerCase()),
    ...hostWords(url),
  ];
  const pageRef = { url: base, brandWords };

  return {
    doc,
    url: base,
    lang,
    title,
    siteName,
    applicationName,
    description: metas.get('og:description') ?? metas.get('description'),
    ogImage: resolveUrl(metas.get('og:image'), base),
    themeColors,
    manifestUrl,
    icons,
    stylesheetUrls,
    inlineCss,
    inlineStyles,
    googleFontFamilies: [...fontFamilies],
    logos: collectLogos(doc, pageRef),
    brandWords,
  };
}
