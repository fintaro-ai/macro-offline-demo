import type { ColorHex } from '../engine/types';
import { parseColor } from './color';
import { type CssDeclaration, parseDeclarationList } from './css';
import {
  closest,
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
  /** Inline markup as written (unsanitized), for comparing candidates. */
  svg?: string;
  /** The inline `<svg>` in the page, for rebuilding it with the page's styles. */
  element?: HtmlElement;
  /** Elements elsewhere on the page it references (`<use href="#logo">`). */
  definitions?: HtmlElement[];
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
  /** The first `<h1>`: on most company sites the claim. */
  headline?: string;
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

const HEADER_NAME =
  /^(header|navbar|nav|navigation|topbar|top-bar|site-header|masthead)$/i;
const FOOTER_NAME = /^(footer|site-footer)$/i;

/** Resolves a URL against the page; `undefined` for scripts and broken values. */
export function resolveUrl(
  href: string | undefined,
  base: string | undefined
): string | undefined {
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

function largestIconSize(
  sizes: string | undefined,
  type: string | undefined,
  url: string
): number {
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
  if (rel.some((token) => token.startsWith('apple-touch-icon')))
    return 'apple-touch-icon';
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
  for (
    let depth = 0;
    current && current.tag !== '#document' && depth <= levels;
    depth++
  ) {
    parts.push(attributeText(current));
    current = current.parent;
  }
  return parts.join(' ');
}

function isInRegion(
  element: HtmlElement,
  tag: string,
  role: string,
  names: RegExp
): boolean {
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
  if (
    trimmed === '' ||
    trimmed === '/' ||
    trimmed === '#' ||
    trimmed === '#top' ||
    trimmed === './'
  ) {
    return true;
  }
  if (/^\/(de|en|at|ch|de-de|de-at|en-us|en-gb)\/?$/i.test(trimmed))
    return true;

  const resolved = resolveUrl(trimmed, page.url);
  if (!resolved || !page.url) return false;
  try {
    const target = new URL(resolved);
    const origin = new URL(page.url);
    return (
      target.host === origin.host &&
      (target.pathname === '/' || target.pathname === '')
    );
  } catch {
    return false;
  }
}

function svgAspectFromAttributes(
  attrs: Readonly<Record<string, string>>
): number | undefined {
  const viewBox = attrs.viewbox
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  if (viewBox && viewBox.length === 4 && viewBox[2] > 0 && viewBox[3] > 0) {
    return viewBox[2] / viewBox[3];
  }
  const width = Number.parseFloat(attrs.width ?? '');
  const height = Number.parseFloat(attrs.height ?? '');
  if (width > 0 && height > 0) return width / height;
  return undefined;
}

function svgMaxEdge(
  attrs: Readonly<Record<string, string>>
): number | undefined {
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
  const lazy =
    attrs['data-src'] ?? attrs['data-lazy-src'] ?? attrs['data-original'];
  const src = attrs.src;
  // Lazy loaders put a 1×1 placeholder in src and the real image elsewhere.
  if (
    lazy &&
    (!src ||
      src.startsWith('data:image/gif') ||
      src.startsWith('data:image/svg+xml;base64,PHN2Zy'))
  ) {
    return lazy;
  }
  return src ?? bestSrcsetUrl(attrs.srcset ?? attrs['data-srcset']);
}

/**
 * Inline `<svg>` that references symbols or gradients defined elsewhere in
 * the document (`<use href="#logo">`) gets those definitions copied in, so
 * the markup renders on its own.
 */
/**
 * Elements outside an inline `<svg>` that it references (a sprite symbol
 * behind `<use href="#logo">`, a shared gradient), followed through up to
 * three levels of references.
 */
function referencedDefinitions(
  doc: HtmlDocument,
  svg: HtmlElement
): HtmlElement[] {
  const byId = new Map<string, HtmlElement>();
  for (const element of doc.elements) {
    if (element.attrs.id && !byId.has(element.attrs.id))
      byId.set(element.attrs.id, element);
  }

  const included = new Set<HtmlElement>([svg]);
  const definitions: HtmlElement[] = [];
  let frontier: HtmlElement[] = [svg];
  for (let level = 0; level < 3 && frontier.length > 0; level++) {
    const next: HtmlElement[] = [];
    for (const element of frontier) {
      const markup = outerHtml(doc, element);
      for (const match of markup.matchAll(
        /(?:href="#|url\(#|url\('#|url\("#)([\w:.-]+)/g
      )) {
        const target = byId.get(match[1]);
        if (!target) continue;
        // Skip targets inside something already included.
        const inside = [...included].some(
          (owner) => target.start >= owner.start && target.end <= owner.end
        );
        if (inside) continue;
        included.add(target);
        definitions.push(target);
        next.push(target);
      }
    }
    frontier = next;
  }
  return definitions;
}

const ICON_CLASS =
  /(?:^|\s)(?:icon|icons|svg-icon|lucide[\w-]*|heroicon[\w-]*|ph[\w-]*|feather[\w-]*|fa[srlbd]?|fa-[\w-]+|bi-[\w-]+|material-icons[\w-]*|[\w-]+-icon)(?:\s|$)/i;

function isIconLibraryGlyph(element: HtmlElement): boolean {
  const own = Object.keys(element.attrs).some(
    (name) => name.startsWith('data-') && name.includes('icon')
  );
  if (own || ICON_CLASS.test(element.attrs.class ?? '')) return true;

  const parent = element.parent;
  return Boolean(parent && ICON_CLASS.test(parent.attrs.class ?? ''));
}

type PageRef = { url?: string; brandWords: string[] };

type ScoreInput = {
  element: HtmlElement;
  kind: LogoCandidate['kind'];
  page: PageRef;
  total: number;
  label: string | undefined;
  aspect: number | undefined;
  maxEdge: number | undefined;
};

/** A logo candidate with the context every scoring rule reads. */
type LogoSubject = ScoreInput & {
  /** Attribute text of the element and its near ancestors, plus its src. */
  context: string;
  link: HtmlElement | undefined;
  logoHint: boolean;
  homeLink: boolean;
};

type LogoRule = (subject: LogoSubject) => readonly [number, string] | undefined;

function isBrandNamed(subject: LogoSubject): boolean {
  const { element, link, page } = subject;
  const text =
    `${subject.label ?? ''} ${link?.attrs['aria-label'] ?? ''} ${element.attrs.src ?? ''}`.toLowerCase();
  return page.brandWords.some((word) => word.length > 2 && text.includes(word));
}

// A small square glyph without a logo hint is a UI icon (menu, search).
function isIconLike(subject: LogoSubject): boolean {
  const { aspect, maxEdge } = subject;
  if (subject.logoHint || aspect === undefined) return false;
  return (
    aspect > 0.8 && aspect < 1.25 && (maxEdge === undefined || maxEdge <= 32)
  );
}

// Screenshots and photos: a sentence for alt text, or wider than any header logo.
function isContentImage(subject: LogoSubject): boolean {
  const altWords = (subject.label ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const width = Number.parseFloat(subject.element.attrs.width ?? '');
  return altWords >= 6 || width >= 600;
}

function regionRule(
  subject: LogoSubject
): readonly [number, string] | undefined {
  if (isInRegion(subject.element, 'header', 'banner', HEADER_NAME))
    return [3, 'in-header'];
  if (closest(subject.element, (candidate) => candidate.tag === 'nav'))
    return [2, 'in-nav'];
  return undefined;
}

/** How likely an image is the site's own logo, rule by rule (each names its reason). */
const LOGO_RULES: readonly LogoRule[] = [
  (subject) => (subject.logoHint ? [6, 'logo-attribute'] : undefined),
  (subject) => (isBrandNamed(subject) ? [4, 'brand-name'] : undefined),
  regionRule,
  (subject) => (subject.homeLink ? [4, 'home-link'] : undefined),
  (subject) =>
    isInRegion(subject.element, 'footer', 'contentinfo', FOOTER_NAME)
      ? [1, 'in-footer']
      : undefined,
  (subject) =>
    THIRD_PARTY.test(subject.context) ||
    THIRD_PARTY.test(subject.link?.attrs.href ?? '')
      ? [-9, 'third-party']
      : undefined,
  (subject) => (isIconLike(subject) ? [-4, 'icon-like'] : undefined),
  (subject) =>
    !subject.homeLink &&
    closest(subject.element, (candidate) => candidate.tag === 'button', 4)
      ? [-2, 'in-button']
      : undefined,
  // Glyphs from an icon set (`data-lucide`, `data-macro-icon`, `class="icon"`).
  (subject) =>
    !subject.logoHint && isIconLibraryGlyph(subject.element)
      ? [-6, 'icon-library']
      : undefined,
  (subject) =>
    !subject.logoHint && isContentImage(subject)
      ? [-5, 'content-image']
      : undefined,
];

/** Scores how likely an image is the site's own logo; see the reasons it records. */
function scoreLogo(input: ScoreInput): { score: number; reasons: string[] } {
  const { element, page } = input;
  const context = `${contextText(element, 4)} ${element.attrs.src ?? ''}`;
  const link = closest(element, (candidate) => candidate.tag === 'a', 6);
  const subject: LogoSubject = {
    ...input,
    context,
    link,
    logoHint:
      LOGO_WORD.test(context) ||
      LOGO_WORD.test(link ? attributeText(link) : ''),
    homeLink: Boolean(link && isHomeHref(link.attrs.href, page)),
  };

  const reasons: string[] = [];
  let score = input.kind === 'inline-svg' ? 1 : 0;
  for (const rule of LOGO_RULES) {
    const result = rule(subject);
    if (!result) continue;
    score += result[0];
    reasons.push(result[1]);
  }
  // Earlier in the document is likelier the header's logo.
  score += 2 * (1 - element.order / Math.max(1, input.total));
  return { score, reasons };
}

// Below this score a picture is not offered as a logo at all.
const LOGO_MINIMUM_SCORE = 4;

function svgCandidate(
  doc: HtmlDocument,
  element: HtmlElement,
  page: PageRef
): LogoCandidate | undefined {
  // Only outermost SVGs; nested ones are parts of a larger picture.
  const outer =
    element.parent &&
    closest(element.parent, (candidate) => candidate.tag === 'svg');
  if (outer) return undefined;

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
    total: doc.elements.length,
    label,
    aspect,
    maxEdge: svgMaxEdge(element.attrs),
  });
  if (score < LOGO_MINIMUM_SCORE) return undefined;

  return {
    key: `svg@${element.start}`,
    kind: 'inline-svg',
    svg: outerHtml(doc, element),
    element,
    definitions: referencedDefinitions(doc, element),
    score,
    reasons,
    aspect,
    label,
    order: element.order,
  };
}

function imageCandidate(
  doc: HtmlDocument,
  element: HtmlElement,
  page: PageRef
): LogoCandidate | undefined {
  const url = resolveUrl(imageSource(element), page.url);
  if (!url) return undefined;

  const width = Number.parseFloat(element.attrs.width ?? '');
  const height = Number.parseFloat(element.attrs.height ?? '');
  const aspect = width > 0 && height > 0 ? width / height : undefined;
  const label = element.attrs.alt || element.attrs.title || undefined;
  const { score, reasons } = scoreLogo({
    element,
    kind: 'image',
    page,
    total: doc.elements.length,
    label,
    aspect,
    maxEdge:
      width > 0 || height > 0 ? Math.max(width || 0, height || 0) : undefined,
  });
  if (score < LOGO_MINIMUM_SCORE) return undefined;

  return {
    key: url,
    kind: 'image',
    url,
    score,
    reasons,
    aspect,
    label,
    order: element.order,
  };
}

function collectLogos(doc: HtmlDocument, page: PageRef): LogoCandidate[] {
  const candidates: LogoCandidate[] = [];
  for (const element of doc.elements) {
    let candidate: LogoCandidate | undefined;
    if (element.tag === 'svg') candidate = svgCandidate(doc, element, page);
    else if (element.tag === 'img')
      candidate = imageCandidate(doc, element, page);
    if (candidate) candidates.push(candidate);
  }

  // Keep the best-scored entry per image URL or identical inline markup (a
  // logo usually repeats in the footer and the mobile menu).
  const best = new Map<string, LogoCandidate>();
  for (const candidate of candidates) {
    const identity = candidate.url ?? candidate.svg ?? candidate.key;
    const existing = best.get(identity);
    if (!existing || candidate.score > existing.score)
      best.set(identity, candidate);
  }
  return [...best.values()].sort(
    (a, b) => b.score - a.score || a.order - b.order
  );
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

/** What the `<head>` declares, collected while walking the document. */
type HeadFacts = {
  metas: Map<string, string>;
  themeColors: PageInfo['themeColors'];
  icons: IconLink[];
  stylesheetUrls: string[];
  fontFamilies: Set<string>;
  manifestUrl?: string;
};

function readMeta(
  head: HeadFacts,
  attrs: Readonly<Record<string, string>>
): void {
  const key = (
    attrs.name ??
    attrs.property ??
    attrs.itemprop ??
    ''
  ).toLowerCase();
  const content = attrs.content?.trim();
  if (!key || !content) return;

  if (key === 'theme-color' || key === 'msapplication-tilecolor') {
    const color = parseColor(content);
    if (color) head.themeColors.push({ hex: color.hex, media: attrs.media });
  }
  if (!head.metas.has(key)) head.metas.set(key, content);
}

function readLink(
  head: HeadFacts,
  attrs: Readonly<Record<string, string>>,
  base: string | undefined
): void {
  const rel = (attrs.rel ?? '').toLowerCase().split(/\s+/);
  const href = resolveUrl(attrs.href, base);
  if (!href) return;

  const isStylesheet =
    rel.includes('stylesheet') ||
    (rel.includes('preload') && attrs.as === 'style');
  if (isStylesheet) {
    const families = googleFontFamilies(href);
    for (const family of families) head.fontFamilies.add(family);
    if (families.length === 0 && !head.stylesheetUrls.includes(href))
      head.stylesheetUrls.push(href);
    return;
  }
  if (rel.includes('manifest')) {
    head.manifestUrl = href;
    return;
  }

  const iconRel = iconRelOf(rel);
  if (!iconRel) return;
  head.icons.push({
    url: href,
    rel: iconRel,
    type: attrs.type,
    sizes: attrs.sizes,
    media: attrs.media,
    color: attrs.color ? parseColor(attrs.color)?.hex : undefined,
    largest: largestIconSize(attrs.sizes, attrs.type, href),
  });
}

/** Reads everything the importer needs from the page markup itself. */
export function readPage(html: string, url: string | undefined): PageInfo {
  const doc = parseHtml(html);
  const head: HeadFacts = {
    metas: new Map(),
    themeColors: [],
    icons: [],
    stylesheetUrls: [],
    fontFamilies: new Set(),
  };
  const inlineCss: string[] = [];
  const inlineStyles: InlineStyle[] = [];
  let base = url;
  let lang: string | undefined;
  let title: string | undefined;
  let headline: string | undefined;

  for (const element of doc.elements) {
    const { attrs, tag } = element;

    if (tag === 'html' && attrs.lang)
      lang = attrs.lang.split('-')[0].toLowerCase();
    else if (tag === 'base' && attrs.href)
      base = resolveUrl(attrs.href, url) ?? base;
    else if (tag === 'h1' && headline === undefined)
      headline = textContent(doc, element) || undefined;
    else if (tag === 'title' && title === undefined)
      title = textContent(doc, element) || undefined;
    else if (tag === 'style') inlineCss.push(innerSource(doc, element));
    else if (tag === 'meta') readMeta(head, attrs);
    else if (tag === 'link') readLink(head, attrs, base);

    if (attrs.style) {
      const declarations = parseDeclarationList(attrs.style);
      if (declarations.length > 0) inlineStyles.push({ element, declarations });
    }
  }

  const { metas } = head;
  const siteName = metas.get('og:site_name');
  const applicationName =
    metas.get('application-name') ?? metas.get('apple-mobile-web-app-title');
  const brandWords = [
    ...[siteName, applicationName]
      .filter((word): word is string => Boolean(word))
      .map((word) => word.toLowerCase()),
    ...hostWords(url),
  ];

  return {
    doc,
    url: base,
    lang,
    title,
    headline,
    siteName,
    applicationName,
    description: metas.get('og:description') ?? metas.get('description'),
    ogImage: resolveUrl(metas.get('og:image'), base),
    themeColors: head.themeColors,
    manifestUrl: head.manifestUrl,
    icons: head.icons,
    stylesheetUrls: head.stylesheetUrls,
    inlineCss,
    inlineStyles,
    googleFontFamilies: [...head.fontFamilies],
    logos: collectLogos(doc, { url: base, brandWords }),
    brandWords,
  };
}
