// Builds the Branding Studio's bundled presets (`presets/<id>.json`).
//
//   bun apps/web/src/demo/studio/scripts/build-presets.ts \
//       [--kira-repo <kira-garage checkout>] [--fintaro-repo <fintaro checkout>]
//
// - Builds the official Kira Secure Suite and Fintaro kits from their brand sources, read
//   from git at a pinned commit (`KIRA_SOURCE`, `FINTARO_SOURCE`): tokens,
//   logo files and fonts as the brand defines them. Without a checkout the
//   kits already in `presets/` are kept as they are, except Kira's marks,
//   which come from its own wordmark (`kiraLogos`) and are rebuilt.
// - Designs the outdated Kira drafts, the fictional DACH companies of the
//   demo world and the example brands by industry, and lets the engine
//   derive their colour scales and light/dark themes (`completeKit`).
// - Applies the review fixes, in place, to the website imports in `presets/`
//   (fintaro.ai, servas.ai, macro.com). Refresh one with
//   `bun apps/web/src/demo/studio/scripts/brand-from-url.ts https://servas.ai --id servas --out apps/web/src/demo/studio/presets/servas.json`
//   and run this script again.
// - Checks every theme's text and control pairs against WCAG AA.
//
// Real brands use only their own verified files (the brand repositories'
// logos, Macro's own wordmark, logos read from the brands' websites) or their
// name as text; only the invented companies get designed marks.
// "Original Macro" is not written here: the engine derives it at runtime
// from the app's own themes (`engine/original.ts`).

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  composite,
  formatHex,
  mixOklch,
  rgbaOf,
  withAlpha,
} from '../engine/color';
import { contrastRatio, fixContrast } from '../engine/contrast';
import {
  completeKit,
  type DeriveOptions,
  deriveScales,
} from '../engine/derive';
import { readKit } from '../engine/schema';
import type {
  BrandColors,
  BrandKit,
  BrandLogo,
  ThemeColors,
  ThemeMode,
} from '../engine/types';
import { type BundledFontId, bundledFont, bundledFontRef } from '../fonts';
import { imageDataUrl, sanitizeSvg } from '../import/svg';
import {
  appIconSvg,
  type CompanyMark,
  markSvg,
  monoMarkSvg,
} from './company-logos';

const SCRIPTS_DIR = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = resolve(SCRIPTS_DIR, '../../../../../..');
const PRESETS_DIR = resolve(SCRIPTS_DIR, '../presets');
const BUILT_AT = '2026-11-29T00:00:00.000Z';
// Kits changed on this date (both official kits' light and dark themes).
// A kit's `updatedAt` is its revision: the boot snapshot of an older
// revision is not painted (`presets/revisions.ts`).
const BRANDS_CREATED_AT = '2026-12-06T00:00:00.000Z';
const BRANDS_BUILT_AT = '2026-12-07T00:00:00.000Z';
// The Kira kit and drafts changed again: renamed to Kira Secure Suite.
// Never later than the change itself: an edit made before a future
// revision date would count as outdated (`isOutdatedPreset`).
const KIRA_RENAMED_AT = '2026-12-07T13:00:00.000Z';
// The Kira kit's square marks became the wordmark's K (`kiraLogos`).
const KIRA_MARKS_AT = '2026-12-22T22:00:00.000Z';

// The example brands by industry were added.
const EXAMPLES_ADDED_AT = '2026-12-07T15:00:00.000Z';

/** Kira's product and kit name. */
const KIRA_NAME = 'Kira Secure Suite';

// The three Kira directions from before the brand was decided.
const OUTDATED_DRAFT_NOTE = {
  de: `Entwurf (veraltet) – ersetzt durch ${KIRA_NAME}`,
  en: `Draft (outdated) – replaced by the official ${KIRA_NAME} kit`,
};

type Localized = { de: string; en: string };

type Design = {
  id: string;
  name: string;
  appName: string;
  status: BrandKit['status'];
  statusNote?: Localized;
  claim?: Localized;
  colors: Omit<BrandColors, 'scales'>;
  fonts: { heading: BundledFontId; body: BundledFontId; mono: BundledFontId };
  headingWeight: number;
  scaleRatio?: number;
  shape: BrandKit['shape'];
  logos: BrandKit['logos'];
  tone?: Localized;
  derive?: DeriveOptions;
  /** Hand-set theme colours that replace derived ones. */
  themes?: Partial<Record<ThemeMode, Partial<ThemeColors>>>;
  source?: BrandKit['source'];
  extras?: Record<string, unknown>;
  /** The kit's revision when it changed after `BUILT_AT`. */
  updatedAt?: string;
};

/** A wordmark set in the kit's heading font: the name, no drawn logo. */
function typeWordmark(
  text: string,
  font: BundledFontId,
  weight: number,
  options: { letterSpacing?: number; case?: 'as-is' | 'upper' | 'lower' } = {}
): BrandLogo {
  return {
    wordmark: {
      text,
      fontFamily: bundledFont(font).cssFamily,
      weight,
      letterSpacing: options.letterSpacing,
      case: options.case ?? 'as-is',
    },
  };
}

function buildKit(design: Design): BrandKit {
  const kit = completeKit(
    {
      schema: 'macro-demo-brandkit/1',
      id: design.id,
      name: design.name,
      appName: design.appName,
      claim: design.claim,
      status: design.status,
      statusNote: design.statusNote,
      source: design.source ?? { kind: 'preset' },
      logos: design.logos,
      colors: design.colors,
      typography: {
        heading: bundledFontRef(bundledFont(design.fonts.heading)),
        body: bundledFontRef(bundledFont(design.fonts.body)),
        mono: bundledFontRef(bundledFont(design.fonts.mono)),
        baseSize: 14,
        scaleRatio: design.scaleRatio,
        headingWeight: design.headingWeight,
        bodyWeight: 400,
      },
      shape: design.shape,
      voice: design.tone ? { tone: design.tone } : undefined,
      extras: design.extras,
      createdAt: BUILT_AT,
      updatedAt: design.updatedAt ?? BUILT_AT,
    },
    design.derive
  );

  return {
    ...kit,
    themes: {
      light: { ...kit.themes.light, ...design.themes?.light },
      dark: { ...kit.themes.dark, ...design.themes?.dark },
    },
  };
}

// --- Kira drafts (outdated) ---------------------------------------------------
// Three directions drawn before KIRA had its own brand. Kept for comparison,
// marked as outdated drafts; the official kit is `kira` below.

const KIRA_EDITORIAL: Design = {
  id: 'kira-editorial',
  name: `${KIRA_NAME} · A Editorial`,
  appName: KIRA_NAME,
  status: 'proposal',
  statusNote: OUTDATED_DRAFT_NOTE,
  updatedAt: KIRA_RENAMED_AT,
  // Credibility: ink and paper, a refined serif, room to breathe.
  colors: {
    primary: '#1f4a5c',
    secondary: '#8a6a4f',
    accent: '#c4502d',
    neutral: '#6f6a62',
    success: '#2e7d4f',
    warning: '#a86b12',
    danger: '#b3261e',
  },
  fonts: {
    heading: 'newsreader',
    body: 'source-sans-3',
    mono: 'ibm-plex-mono',
  },
  headingWeight: 500,
  scaleRatio: 1.25,
  shape: {
    radius: 4,
    density: 'comfortable',
    borderWidth: 1,
    shadow: 'none',
    controls: 'rounded',
    primaryButton: 'brand',
  },
  logos: {
    wordmark: typeWordmark(KIRA_NAME, 'newsreader', 500, {
      letterSpacing: -0.01,
    }),
  },
  tone: {
    de: 'Ruhig, präzise, glaubwürdig – sachlich statt laut.',
    en: 'Calm, precise, credible – factual rather than loud.',
  },
  // A lightened ink, not the vermilion, leads in dark mode: calm in both.
  derive: { surfaceTint: 0.9, lead: { dark: 'primary' } },
};

const KIRA_SCULPTURAL: Design = {
  id: 'kira-sculptural',
  name: `${KIRA_NAME} · B Skulptural`,
  appName: KIRA_NAME,
  status: 'proposal',
  statusNote: OUTDATED_DRAFT_NOTE,
  updatedAt: KIRA_RENAMED_AT,
  // Brand impact: one deep, saturated colour, heavy display type, hard edges.
  colors: {
    primary: '#3f1dcb',
    accent: '#c6f432',
    neutral: '#1c1a24',
    success: '#16794a',
    warning: '#b25e00',
    danger: '#c8102e',
  },
  fonts: {
    heading: 'bricolage-grotesque',
    body: 'dm-sans',
    mono: 'jetbrains-mono',
  },
  headingWeight: 800,
  scaleRatio: 1.333,
  shape: {
    radius: 2,
    density: 'default',
    borderWidth: 1.5,
    shadow: 'strong',
    controls: 'square',
    primaryButton: 'brand',
  },
  logos: {
    wordmark: typeWordmark(KIRA_NAME, 'bricolage-grotesque', 800, {
      letterSpacing: -0.02,
      case: 'upper',
    }),
  },
  tone: {
    de: 'Selbstbewusst, prägnant, mutig – wenige Worte mit Gewicht.',
    en: 'Confident, concise, bold – few words that carry weight.',
  },
  derive: { contrast: 'high', surfaceTint: 0.4 },
};

const KIRA_BENTO: Design = {
  id: 'kira-bento',
  name: `${KIRA_NAME} · C Bento`,
  appName: KIRA_NAME,
  status: 'proposal',
  statusNote: OUTDATED_DRAFT_NOTE,
  updatedAt: KIRA_RENAMED_AT,
  // Training: soft tiles, a friendly rounded sans, gentle accents.
  colors: {
    primary: '#0e7c74',
    secondary: '#8b7cf6',
    accent: '#f4a261',
    // Mint-grey: soft surfaces that belong with the teal.
    neutral: '#61716d',
    success: '#2f8a4c',
    warning: '#c27a1a',
    danger: '#d14343',
  },
  fonts: { heading: 'nunito', body: 'figtree', mono: 'roboto-mono' },
  headingWeight: 800,
  scaleRatio: 1.2,
  shape: {
    radius: 16,
    density: 'comfortable',
    borderWidth: 1,
    shadow: 'soft',
    controls: 'pill',
    primaryButton: 'brand',
  },
  logos: {
    wordmark: typeWordmark(KIRA_NAME, 'nunito', 800, { case: 'lower' }),
  },
  tone: {
    de: 'Freundlich, ermutigend, klar – wie eine gute Trainerin.',
    en: 'Friendly, encouraging, clear – like a good coach.',
  },
  derive: { surfaceTint: 0.7 },
};

// --- Official brands: KIRA and Fintaro ---------------------------------------
// Both kits are read from the brand's own repository at a pinned commit, so a
// rebuild gives the same files whatever the checkout's branch. Logo files go
// in unchanged; the only derived files swap the brand's dark ink for
// `currentColor` (the in-app square mark, which must also show on dark
// surfaces) or for white (an inverted logo the source lacks), or cut the
// square mark out of the wordmark where the source has none (KIRA), and each
// is named in the kit's `source.notes`.

type BrandSource = {
  id: string;
  /** Repository as the brand names it, for the kit's source notes. */
  repository: string;
  commit: string;
  /** Path of the brand files inside the repository. */
  root: string;
};

const KIRA_SOURCE: BrandSource = {
  id: 'kira',
  repository: 'kira-garage',
  commit: 'a50ae0c',
  root: '',
};

const FINTARO_SOURCE: BrandSource = {
  id: 'fintaro-workspace',
  repository: 'fintaro',
  commit: 'b905786',
  root: 'brand-kit/',
};

type SourceReader = {
  bytes: (path: string) => Buffer;
  text: (path: string) => string;
  svg: (path: string, recolor?: Record<string, string>) => string;
  png: (path: string) => string;
};

function sourceReader(source: BrandSource, repo: string): SourceReader {
  const bytes = (path: string): Buffer => {
    const result = spawnSync('git', [
      '-C',
      repo,
      'show',
      `${source.commit}:${source.root}${path}`,
    ]);
    if (result.status !== 0)
      throw new Error(
        `${source.repository}@${source.commit} has no ${source.root}${path}`
      );
    return result.stdout;
  };
  const text = (path: string) => bytes(path).toString('utf8');
  return {
    bytes,
    text,
    svg: (path, recolor = {}) => {
      let markup = text(path);
      for (const [from, to] of Object.entries(recolor)) {
        markup = markup.replaceAll(from, to);
      }
      const clean = sanitizeSvg(markup, { idPrefix: `${source.id}-` });
      if (!clean) throw new Error(`${path} is not a usable SVG`);
      return clean;
    },
    png: (path) => imageDataUrl('image/png', new Uint8Array(bytes(path))),
  };
}

function readPreset(id: string): BrandKit | undefined {
  const path = resolve(PRESETS_DIR, `${id}.json`);
  if (!existsSync(path)) return undefined;
  return readKit(JSON.parse(readFileSync(path, 'utf8')));
}

/**
 * The brand's kit from its repository, or the bundled one without a checkout,
 * where `refresh` rebuilds what the bundled kit's own files give.
 */
function officialBrand(
  source: BrandSource,
  repo: string | undefined,
  build: (read: SourceReader) => BrandKit,
  refresh: (kit: BrandKit) => BrandKit = (kit) => kit
): BrandKit {
  if (repo) return build(sourceReader(source, repo));
  // As written, not as the schema reorders it, so the file stays unchanged.
  const path = resolve(PRESETS_DIR, `${source.id}.json`);
  const raw: unknown = existsSync(path)
    ? JSON.parse(readFileSync(path, 'utf8'))
    : undefined;
  const previous = readKit(raw) ? (raw as BrandKit) : undefined;
  if (!previous)
    throw new Error(
      `${source.id} needs its brand repository: --${source.repository === 'fintaro' ? 'fintaro' : 'kira'}-repo <checkout>`
    );
  console.warn(
    `no ${source.repository} checkout given; keeping presets/${source.id}.json`
  );
  return refresh(previous);
}

function sourceNote(source: BrandSource, paths: string): string {
  return `${source.repository}@${source.commit}: ${paths}`;
}

/** An official brand's kit: both themes set in full by its build function. */
function brandKit(
  design: Design & { themes: Partial<Record<ThemeMode, Partial<ThemeColors>>> }
): BrandKit {
  return {
    ...buildKit(design),
    createdAt: BRANDS_CREATED_AT,
    updatedAt: design.updatedAt ?? BRANDS_BUILT_AT,
  };
}

// Kira Secure Suite (kira-garage): config/brand.tokens.json, public/brand,
// ui/styles. Light: paper ground, white cards, ink text and navigation, gold
// as the accent and the fill of the main action with ink on it, link blue for
// links and the focus ring. The source defines no dark mode; this kit sets
// one on KIRA's own colours: ink deepened for the page, ink itself for raised
// surfaces, slate lines, paper text, gold leading with ink on it, and link
// blue lightened until it reads on ink.

const KIRA_INK_FILL = 'fill="#272F3C"';
const KIRA_GOLD_FILL = 'fill="#FFAE00"';

// The wordmark's K is 327 by 376 units around (554.6, 530). In the mark's
// square it stands 77% tall, as the app's icons fill theirs and so that the
// 28px mark on the collapsed rail has the size of the K in the 22px wordmark.
const KIRA_MARK_VIEW_BOX = '310.6 286 488 488';
const KIRA_TILE = { x: 284.6, y: 260, side: 540, radius: 120 };

/** The K of the wordmark: the first of the two letterforms (K, I) in its ink path. */
function kiraLetter(wordmark: string): string {
  const path = wordmark.split('<path ').find((p) => p.includes(KIRA_INK_FILL));
  const letters = / d="([^"]+)"/.exec(path ?? '')?.[1]?.split(/(?=M )/) ?? [];
  const [letter] = letters;
  if (!letter || letters.length !== 2)
    throw new Error('the KIRA wordmark no longer draws K and I in one path');
  return letter.trim();
}

/**
 * KIRA's logo slots, all from its wordmark file. The brand has no square
 * mark (its favicon is the whole lettering in a square, unreadable in a
 * 28px slot), so the marks are the wordmark's own K: in the text colour, and
 * in ink on a gold tile where the ground is not the app's (browser tab, home
 * screen).
 */
function kiraLogos(wordmark: string): BrandKit['logos'] {
  const letter = kiraLetter(wordmark);
  const paint = (fill: string) =>
    `<path ${fill} fill-rule="evenodd" d="${letter}"/>`;
  const svg = (viewBox: string, inner: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${inner}</svg>`;

  const mark = svg(KIRA_MARK_VIEW_BOX, paint('fill="currentColor"'));
  const { x, y, side, radius } = KIRA_TILE;
  const tile = svg(
    `${x} ${y} ${side} ${side}`,
    `<rect x="${x}" y="${y}" width="${side}" height="${side}" rx="${radius}" ${KIRA_GOLD_FILL}/>${paint(KIRA_INK_FILL)}`
  );
  return {
    wordmark: { svg: wordmark },
    icon: { svg: mark },
    mono: { svg: mark },
    inverted: { svg: wordmark.replaceAll(KIRA_INK_FILL, 'fill="#FFFFFF"') },
    favicon: { svg: tile },
    appIcon192: { svg: tile, width: 192, height: 192 },
    appIcon512: { svg: tile, width: 512, height: 512 },
  };
}

const KIRA_NOTES = [
  sourceNote(
    KIRA_SOURCE,
    'config/brand.tokens.json (colours, button radius, type weights), config/site.json (origin), public/brand/kira-logo.svg (wordmark).'
  ),
  "Fonts: Wix Madefor Display 600 (titles) and Instrument Sans 400 (text), @fontsource 5.3.0 files as KIRA ships them (OFL-1.1). KIRA names no mono face; the app's Roboto Mono stands in.",
  "Derived: the square marks are the K of kira-logo.svg, its own letterform cut out unchanged, because KIRA's favicon.svg is the whole lettering in a square and unreadable at icon size; the in-app and one-colour mark in currentColor (ink in light mode, light text in dark mode), the favicon and app icons in ink on a tile in KIRA gold. inverted is kira-logo.svg with ink as white.",
  'Light: muted text is --kira-muted-text composited on paper; borders are slate at 18% on white; status colours are chosen for 4.5:1 on paper (warning from the gold scale).',
  'Dark (KIRA defines none): ink deepened toward black for the page, ink for raised surfaces, slate lines, paper text, paper at 72% on ink as muted text, gold leading with ink on it, link blue lightened to 4.5:1 on ink, --kira-gold-soft as warning.',
];

/** The bundled Kira kit with its marks rebuilt from its own wordmark. */
function kiraRefreshed(kit: BrandKit): BrandKit {
  const wordmark = kit.logos.wordmark?.svg;
  if (!wordmark) throw new Error('presets/kira.json has no wordmark file');
  return {
    ...kit,
    source: { kind: 'preset', ...kit.source, notes: KIRA_NOTES },
    logos: kiraLogos(wordmark),
    updatedAt: KIRA_MARKS_AT,
  };
}

function kiraOfficial(read: SourceReader): BrandKit {
  const tokens = JSON.parse(read.text('config/brand.tokens.json')) as {
    colors: Record<string, string>;
    button: { radiusPx: number };
    fonts: { display: { weight: number }; text: { weight: number } };
  };
  const site = JSON.parse(read.text('config/site.json')) as { origin: string };
  const color = (name: string) => {
    const value = tokens.colors[`--kira-${name}`];
    if (!value?.startsWith('#')) throw new Error(`KIRA has no --kira-${name}`);
    return value.toLowerCase() as `#${string}`;
  };
  const ink = color('ink');
  const gold = color('gold');
  const goldSoft = color('gold-soft');
  const paper = color('paper');
  const white = color('white');
  const link = color('link');
  const slate = color('slate');
  // --kira-muted-text, rgba(39,47,60,0.72), on paper: the lighter of
  // KIRA's two grounds, so it holds on white as well.
  const mutedText = formatHex(
    composite(rgbaOf(withAlpha(ink, 0.72)), rgbaOf(paper))
  );

  const colors: Design['colors'] = {
    primary: ink,
    secondary: slate,
    accent: gold,
    neutral: slate,
  };
  const goldScale = deriveScales(colors).accent;
  if (!goldScale) throw new Error('KIRA gold has no scale');

  // Dark grounds: ink deepened toward black, ink itself for raised surfaces.
  const darkBackground = mixOklch(ink, '#000000', 0.3);
  const darkSurface = mixOklch(ink, '#000000', 0.15);
  const darkSurfaces = [darkBackground, darkSurface, ink];
  const darkLink = fixContrast(link, darkSurfaces, { ratio: 4.5 }).color;
  // The light rule mirrored: paper at 72% on ink, the lighter dark ground.
  const darkMutedText = formatHex(
    composite(rgbaOf(withAlpha(paper, 0.72)), rgbaOf(ink))
  );

  return brandKit({
    id: KIRA_SOURCE.id,
    name: KIRA_NAME,
    appName: KIRA_NAME,
    status: 'approved',
    updatedAt: KIRA_MARKS_AT,
    colors,
    fonts: {
      heading: 'wix-madefor-display',
      body: 'instrument-sans',
      mono: 'roboto-mono',
    },
    headingWeight: tokens.fonts.display.weight,
    shape: {
      radius: tokens.button.radiusPx,
      density: 'default',
      borderWidth: 1,
      shadow: 'soft',
      controls: 'rounded',
      primaryButton: 'accent',
    },
    logos: kiraLogos(read.svg('public/brand/kira-logo.svg')),
    themes: {
      light: {
        background: paper,
        surface: white,
        surfaceRaised: white,
        // KIRA outlines controls in slate and draws no other lines; a light
        // slate keeps the app's dividers neutral on paper.
        border: formatHex(
          composite(rgbaOf(withAlpha(slate, 0.18)), rgbaOf(white))
        ),
        text: ink,
        textMuted: mutedText,
        textInverse: white,
        primary: ink,
        onPrimary: white,
        accent: gold,
        onAccent: ink,
        link,
        focus: link,
        selection: withAlpha(gold, 0.24),
        // KIRA names no status colours: calm ones that pass 4.5:1 on paper,
        // warning from the gold scale.
        success: '#2f7d4b',
        warning: goldScale['600'],
        danger: '#c0392b',
      },
      dark: {
        background: darkBackground,
        surface: darkSurface,
        surfaceRaised: ink,
        border: slate,
        text: paper,
        textMuted: darkMutedText,
        textInverse: ink,
        primary: gold,
        onPrimary: ink,
        accent: gold,
        onAccent: ink,
        link: darkLink,
        focus: darkLink,
        selection: withAlpha(gold, 0.24),
        success: '#6cc58a',
        warning: goldSoft,
        danger: '#ff8a80',
      },
    },
    source: {
      kind: 'preset',
      url: site.origin,
      notes: KIRA_NOTES,
    },
  });
}

// Fintaro (fintaro, brand-kit/): core/tokens.json is the source of every
// value, core/brand the logo set, Plus Jakarta Sans the house face.

function fintaroOfficial(read: SourceReader): BrandKit {
  const tokens = JSON.parse(read.text('core/tokens.json')) as Record<
    'light' | 'dark',
    Record<string, string>
  >;
  const token = (mode: 'light' | 'dark', name: string) => {
    const value = tokens[mode][`--${name}`] ?? tokens.light[`--${name}`];
    if (!value?.startsWith('#'))
      throw new Error(`brand-kit tokens have no ${mode} --${name}`);
    return value.toLowerCase() as `#${string}`;
  };
  const radius = Number.parseFloat(tokens.light['--radius'] ?? '') * 16;
  if (!Number.isFinite(radius)) throw new Error('brand-kit --radius changed');

  const iconInk = 'stroke="#1A1A1A"';
  const iconStop = 'stop-color="#1A1A1A"';
  const mark = read.svg('core/brand/fintaro-icon-black.svg', {
    [iconInk]: 'stroke="currentColor"',
    [iconStop]: 'stop-color="currentColor"',
  });

  const navy = token('light', 'primary');
  const periwinkle = token('light', 'secondary');
  const turquoise = token('light', 'accent');
  const blue = deriveScales({ primary: navy }).primary;
  if (!blue) throw new Error('Fintaro navy has no scale');
  const statuses = {
    success: token('light', 'success'),
    warning: token('light', 'warning'),
    danger: token('light', 'danger'),
  };
  // Light: white everywhere, cool-grey lines, navy for primary actions,
  // periwinkle (the brand's blue text colour) for links and focus, ink text.
  const light: ThemeColors = {
    background: token('light', 'surface'),
    surface: token('light', 'surface'),
    surfaceRaised: token('light', 'surface'),
    border: token('light', 'border'),
    text: token('light', 'ink'),
    textMuted: token('light', 'muted'),
    textInverse: token('light', 'surface'),
    primary: navy,
    onPrimary: token('light', 'primary-foreground'),
    accent: turquoise,
    onAccent: token('light', 'accent-foreground'),
    link: token('light', 'secondary-text'),
    focus: token('light', 'focus-ring'),
    selection: withAlpha(periwinkle, 0.16),
    ...statuses,
  };
  // Dark: black with Fintaro blue. Neutral near-black surfaces (no navy
  // tint), dark grey lines, the blue of navy's scale that reads on black for
  // actions, a lighter step for links and focus, Türkis as the accent.
  const dark: ThemeColors = {
    background: '#050608',
    surface: '#0c0d10',
    surfaceRaised: '#15171b',
    border: '#2a2d33',
    text: token('dark', 'ink'),
    textMuted: '#a3a8b2',
    textInverse: '#050608',
    primary: blue['500'],
    onPrimary: '#050608',
    accent: turquoise,
    onAccent: '#050608',
    link: blue['400'],
    focus: blue['400'],
    selection: withAlpha(blue['500'], 0.28),
    ...statuses,
  };

  return brandKit({
    id: FINTARO_SOURCE.id,
    name: 'Fintaro · Brand Kit (offiziell)',
    appName: 'Fintaro Workspace',
    status: 'approved',
    claim: {
      de: 'Fintaro bereitet vor. Sie entscheiden.',
      en: 'Fintaro prepares. You decide.',
    },
    colors: {
      primary: token('light', 'primary'),
      secondary: token('light', 'secondary'),
      accent: token('light', 'accent'),
      neutral: token('light', 'muted'),
      success: token('light', 'success'),
      warning: token('light', 'warning'),
      danger: token('light', 'danger'),
      info: token('light', 'info'),
    },
    fonts: {
      heading: 'plus-jakarta-sans',
      body: 'plus-jakarta-sans',
      mono: 'jetbrains-mono',
    },
    // GUIDELINES.md: 800 for headings, 400 for text.
    headingWeight: 800,
    shape: {
      radius,
      density: 'default',
      borderWidth: 1,
      shadow: 'soft',
      controls: 'rounded',
      primaryButton: 'brand',
    },
    logos: {
      wordmark: { svg: read.svg('core/brand/fintaro-logo-navy.svg') },
      inverted: { svg: read.svg('core/brand/fintaro-logo-white.svg') },
      icon: { svg: mark },
      mono: { svg: read.svg('core/brand/fintaro-icon-black.svg') },
      // Its classes renamed so its <style> cannot reach the page it is drawn in.
      favicon: {
        svg: read.svg('core/brand/favicon.svg', {
          '.mark ': '.fintaro-favicon-mark ',
          'class="mark"': 'class="fintaro-favicon-mark"',
          '.bar-stop ': '.fintaro-favicon-bar-stop ',
          'class="bar-stop"': 'class="fintaro-favicon-bar-stop"',
        }),
      },
      appIcon192: {
        dataUrl: read.png('core/brand/fintaro-icon-black-square-solid.png'),
        width: 192,
        height: 192,
      },
      appIcon512: {
        dataUrl: read.png('core/brand/fintaro-icon-black-square-solid.png'),
        width: 512,
        height: 512,
      },
    },
    themes: { light, dark },
    source: {
      kind: 'preset',
      url: 'https://fintaro.ai',
      notes: [
        sourceNote(
          FINTARO_SOURCE,
          'brand-kit/core/tokens.json (every colour, both modes, radius), brand-kit/GUIDELINES.md (claim, type weights), brand-kit/core/brand (logos, icons, favicon).'
        ),
        "Fonts: Plus Jakarta Sans (titles and text) and JetBrains Mono, the families of brand-kit/core/fonts (OFL-1.1), from the studio's own woff2 files of the same families.",
        'Derived: the in-app mark is fintaro-icon-black.svg with #1A1A1A as currentColor, so it reads as the black icon in light mode and the white one in dark mode. favicon.svg keeps its drawing; its two style classes carry a fintaro-favicon- prefix.',
        'Light: white page and surfaces, --border lines, navy (--primary) for primary actions, --secondary-text links, --focus-ring focus.',
        "Dark: black (#050608) with near-black neutral surfaces instead of the tokens' navy ones; primary is step 500 of navy's scale (#547aff) with black on it, links and focus step 400, Türkis as accent; ink and status colours from the tokens.",
        'Website: fintaro.ai, imported separately as fintaro-website.',
      ],
    },
    extras: {
      brandKit: {
        ref: `${FINTARO_SOURCE.repository}@${FINTARO_SOURCE.commit}:brand-kit/core/brand`,
        'fintaro-logo-stacked-navy.svg': read.svg(
          'core/brand/fintaro-logo-stacked-navy.svg'
        ),
        'fintaro-icon-white.svg': read.svg('core/brand/fintaro-icon-white.svg'),
        'fintaro-icon-white-square-solid.png': read.png(
          'core/brand/fintaro-icon-white-square-solid.png'
        ),
        'favicon.ico': imageDataUrl(
          'image/x-icon',
          new Uint8Array(read.bytes('core/brand/favicon.ico'))
        ),
      },
    },
  });
}

// The finance variant uses the official kit's local artwork and fonts. Keep
// its gradients independent when the two marks appear in the same gallery.
function fintaroFinance(official: BrandKit): BrandKit {
  const id = 'fintaro-finance';
  const revision = '2026-12-12T00:00:00.000Z';
  const logos = Object.fromEntries(
    Object.entries(official.logos).map(([key, logo]) => [
      key,
      logo.svg
        ? { ...logo, svg: logo.svg.replaceAll(official.id + '-', id + '-') }
        : logo,
    ])
  );
  const colors: BrandColors = {
    ...official.colors,
    primary: '#4360b4',
    secondary: '#192a6e',
    scales: undefined,
  };
  return {
    schema: official.schema,
    id,
    name: 'Fintaro Finance',
    appName: 'Fintaro Finance',
    claim: official.claim,
    status: 'proposal',
    statusNote: { de: 'Finanzdemo', en: 'Finance demo' },
    source: {
      kind: 'preset',
      notes: [`Derived from ${official.id} (${official.updatedAt}).`],
    },
    logos,
    colors: { ...colors, scales: deriveScales(colors) },
    typography: official.typography,
    shape: { ...official.shape, radius: 10, shadow: 'none' },
    createdAt: revision,
    updatedAt: revision,
    themes: {
      light: {
        ...official.themes.light,
        background: '#f4f7fc',
        border: '#d8e1ef',
        text: '#15254a',
        textMuted: '#50617d',
        primary: colors.primary,
        link: '#324f9e',
        focus: '#315bc3',
        selection: '#4360b426',
      },
      dark: {
        ...official.themes.dark,
        background: '#0a0f1e',
        surface: '#111c32',
        surfaceRaised: '#192641',
        border: '#304567',
        text: '#edf3ff',
        textMuted: '#afbeda',
        primary: '#99b9ff',
        onPrimary: '#0a1736',
        link: '#a9cbff',
        focus: '#99ceeb',
        selection: '#709fff47',
      },
    },
  };
}

// --- Fictional companies of the demo world -----------------------------------

type Company = {
  id: string;
  mark: CompanyMark;
  name: string;
  appName: string;
  claim: Localized;
  colors: Design['colors'] & { accent: string };
  fonts: Design['fonts'];
  headingWeight: number;
  wordmark: BrandLogo;
  shape: BrandKit['shape'];
};

const DEMO_WORLD_NOTE = 'Fictional company of the demo world.';
const EXAMPLE_NOTE =
  'Fictional example brand; its mark is drawn in scripts/company-logos.ts.';

function companyDesign(
  company: Company,
  options: { note: string; updatedAt?: string } = { note: DEMO_WORLD_NOTE }
): Design {
  const markColors = {
    primary: company.colors.primary,
    accent: company.colors.accent,
    paper: '#ffffff',
  };
  const appIcon = appIconSvg(company.mark, company.colors.primary);
  return {
    id: company.id,
    name: company.name,
    appName: company.appName,
    status: 'approved',
    claim: company.claim,
    colors: company.colors,
    fonts: company.fonts,
    headingWeight: company.headingWeight,
    shape: company.shape,
    logos: {
      wordmark: company.wordmark,
      icon: { svg: markSvg(company.mark, markColors), width: 64, height: 64 },
      mono: { svg: monoMarkSvg(company.mark), width: 64, height: 64 },
      favicon: {
        svg: markSvg(company.mark, markColors),
        width: 64,
        height: 64,
      },
      appIcon192: { svg: appIcon, width: 192, height: 192 },
      appIcon512: { svg: appIcon, width: 512, height: 512 },
    },
    source: { kind: 'preset', notes: [options.note] },
    updatedAt: options.updatedAt,
  };
}

const COMPANIES: Company[] = [
  {
    id: 'alpenblick',
    mark: 'alpenblick',
    name: 'Alpenblick Software GmbH',
    appName: 'Alpenblick',
    claim: {
      de: 'Einsatzplanung, Wartung und Kundenportal aus einer Hand.',
      en: 'Field service, maintenance and customer portal in one place.',
    },
    colors: {
      primary: '#1d5aa6',
      secondary: '#2f8f83',
      accent: '#e8735a',
      neutral: '#5b6675',
    },
    fonts: { heading: 'manrope', body: 'inter', mono: 'jetbrains-mono' },
    headingWeight: 800,
    wordmark: typeWordmark('Alpenblick', 'manrope', 800, {
      letterSpacing: -0.02,
    }),
    shape: {
      radius: 10,
      density: 'default',
      shadow: 'soft',
      controls: 'pill',
      primaryButton: 'brand',
    },
  },
  {
    id: 'donautal',
    mark: 'donautal',
    name: 'Donautal Logistik AG',
    appName: 'Donautal Logistik',
    claim: {
      de: 'Fracht in Fluss – von Regensburg in ganz Europa.',
      en: 'Freight in flow – from Regensburg across Europe.',
    },
    colors: {
      primary: '#0b4f6c',
      secondary: '#20a39e',
      accent: '#f28c28',
      neutral: '#5a6670',
    },
    fonts: {
      heading: 'work-sans',
      body: 'ibm-plex-sans',
      mono: 'ibm-plex-mono',
    },
    headingWeight: 700,
    wordmark: typeWordmark('DONAUTAL', 'work-sans', 700, {
      letterSpacing: 0.08,
      case: 'upper',
    }),
    shape: {
      radius: 4,
      density: 'compact',
      shadow: 'none',
      controls: 'rounded',
      primaryButton: 'brand',
    },
  },
  {
    id: 'kaltenbach',
    mark: 'kaltenbach',
    name: 'Brauerei Kaltenbach KG',
    appName: 'Kaltenbach',
    claim: {
      de: 'Gebraut im Kaltenbachtal seit 1874.',
      en: 'Brewed in the Kaltenbach valley since 1874.',
    },
    colors: {
      primary: '#7a3e17',
      secondary: '#4f6b2e',
      accent: '#d9a441',
      neutral: '#6b5d50',
    },
    fonts: {
      heading: 'playfair-display',
      body: 'source-sans-3',
      mono: 'roboto-mono',
    },
    headingWeight: 700,
    wordmark: typeWordmark('Kaltenbach', 'playfair-display', 700, {
      letterSpacing: 0.01,
    }),
    shape: {
      radius: 6,
      density: 'default',
      shadow: 'soft',
      controls: 'rounded',
      primaryButton: 'brand',
    },
  },
  {
    id: 'feldkirch',
    mark: 'feldkirch',
    name: 'Stadtwerke Feldkirch',
    appName: 'Stadtwerke Feldkirch',
    claim: {
      de: 'Strom, Wasser und Wärme für Feldkirch.',
      en: 'Power, water and heat for Feldkirch.',
    },
    colors: {
      primary: '#00806e',
      secondary: '#1b5fa8',
      accent: '#f2b705',
      neutral: '#5d6b6b',
    },
    fonts: {
      heading: 'source-sans-3',
      body: 'source-sans-3',
      mono: 'roboto-mono',
    },
    headingWeight: 700,
    wordmark: typeWordmark('Stadtwerke Feldkirch', 'source-sans-3', 700),
    shape: {
      radius: 6,
      density: 'default',
      shadow: 'soft',
      controls: 'rounded',
      primaryButton: 'brand',
    },
  },
  {
    id: 'hofmann',
    mark: 'hofmann',
    name: 'Hofmann Maschinenbau GmbH',
    appName: 'Hofmann',
    claim: {
      de: 'Präzision, die wartbar bleibt.',
      en: 'Precision that stays serviceable.',
    },
    colors: {
      primary: '#2b4a6f',
      secondary: '#f0b323',
      accent: '#e0452a',
      neutral: '#5e6670',
    },
    fonts: {
      heading: 'ibm-plex-sans',
      body: 'ibm-plex-sans',
      mono: 'ibm-plex-mono',
    },
    headingWeight: 600,
    wordmark: typeWordmark('HOFMANN', 'ibm-plex-sans', 600, {
      letterSpacing: 0.12,
      case: 'upper',
    }),
    shape: {
      radius: 2,
      density: 'compact',
      borderWidth: 1,
      shadow: 'none',
      controls: 'square',
      primaryButton: 'brand',
    },
  },
  {
    id: 'steinbauer',
    mark: 'steinbauer',
    name: 'Bäckerei Steinbauer GmbH',
    appName: 'Steinbauer',
    claim: {
      de: 'Ehrliches Brot aus Linz, jeden Tag frisch.',
      en: 'Honest bread from Linz, fresh every day.',
    },
    colors: {
      primary: '#8b5a2b',
      secondary: '#b5452b',
      accent: '#f1c27d',
      neutral: '#76695b',
    },
    fonts: { heading: 'lora', body: 'nunito', mono: 'roboto-mono' },
    headingWeight: 600,
    wordmark: typeWordmark('Steinbauer', 'lora', 600, { letterSpacing: 0.01 }),
    shape: {
      radius: 12,
      density: 'comfortable',
      shadow: 'soft',
      controls: 'pill',
      primaryButton: 'brand',
    },
  },
];

// --- Example brands by industry ----------------------------------------------
// Invented DACH businesses that show what a kit looks like in other trades:
// a law firm, a clinic, a joinery, a payments company, a hotel and an
// architecture office. They have no records in the demo world's data; the
// gallery lists them under their own heading (`PRESET_GROUPS.examples`).

const EXAMPLE_COMPANIES: Company[] = [
  {
    id: 'grauwald',
    mark: 'grauwald',
    name: 'Grauwald Rechtsanwälte GmbH',
    appName: 'Grauwald',
    claim: {
      de: 'Wirtschaftsrecht in klarer Sprache – aus Wien.',
      en: 'Business law in plain language – from Vienna.',
    },
    colors: {
      primary: '#6b1f33',
      secondary: '#36455a',
      accent: '#b8924a',
      neutral: '#5f5a57',
    },
    fonts: {
      heading: 'libre-baskerville',
      body: 'lato',
      mono: 'ibm-plex-mono',
    },
    headingWeight: 700,
    wordmark: typeWordmark('GRAUWALD', 'libre-baskerville', 700, {
      letterSpacing: 0.08,
      case: 'upper',
    }),
    shape: {
      radius: 2,
      density: 'default',
      borderWidth: 1,
      shadow: 'none',
      controls: 'square',
      primaryButton: 'brand',
    },
  },
  {
    id: 'auenfeld',
    mark: 'auenfeld',
    name: 'Praxisklinik Auenfeld',
    appName: 'Praxisklinik Auenfeld',
    claim: {
      de: 'Tageschirurgie und Physiotherapie in Graz – Termine online.',
      en: 'Day surgery and physiotherapy in Graz – book online.',
    },
    colors: {
      primary: '#0e7490',
      secondary: '#4d7c0f',
      accent: '#65a30d',
      neutral: '#5b6b70',
    },
    fonts: { heading: 'figtree', body: 'open-sans', mono: 'roboto-mono' },
    headingWeight: 700,
    wordmark: typeWordmark('Auenfeld', 'figtree', 700, {
      letterSpacing: -0.01,
    }),
    shape: {
      radius: 12,
      density: 'comfortable',
      shadow: 'soft',
      controls: 'pill',
      primaryButton: 'brand',
    },
  },
  {
    id: 'fichtenried',
    mark: 'fichtenried',
    name: 'Tischlerei Fichtenried GmbH',
    appName: 'Fichtenried',
    claim: {
      de: 'Massivholzmöbel nach Maß aus dem Bregenzerwald.',
      en: 'Made-to-measure solid wood furniture from the Bregenz Forest.',
    },
    colors: {
      primary: '#2f5d3a',
      secondary: '#7a5230',
      accent: '#c27c2c',
      neutral: '#646b5f',
    },
    fonts: { heading: 'roboto-slab', body: 'lato', mono: 'roboto-mono' },
    headingWeight: 700,
    wordmark: typeWordmark('Fichtenried', 'roboto-slab', 700),
    shape: {
      radius: 4,
      density: 'default',
      shadow: 'none',
      controls: 'rounded',
      primaryButton: 'brand',
    },
  },
  {
    id: 'brueckwerk',
    mark: 'brueckwerk',
    name: 'Brückwerk Pay AG',
    appName: 'Brückwerk Pay',
    claim: {
      de: 'Zahlungen und Rechnungen für KMU in der Schweiz, Deutschland und Österreich.',
      en: 'Payments and invoicing for SMEs in Switzerland, Germany and Austria.',
    },
    colors: {
      primary: '#a3195b',
      secondary: '#1f2440',
      accent: '#2ec4b6',
      neutral: '#5d5a66',
    },
    fonts: {
      heading: 'space-grotesk',
      body: 'inter',
      mono: 'jetbrains-mono',
    },
    headingWeight: 700,
    wordmark: typeWordmark('brückwerk', 'space-grotesk', 700, {
      letterSpacing: -0.02,
      case: 'lower',
    }),
    shape: {
      radius: 10,
      density: 'default',
      shadow: 'soft',
      controls: 'pill',
      primaryButton: 'brand',
    },
  },
  {
    id: 'mirensee',
    mark: 'mirensee',
    name: 'Hotel Mirensee',
    appName: 'Hotel Mirensee',
    claim: {
      de: 'Ankommen am See – Ihr Hotel im Salzkammergut.',
      en: 'Arrive by the lake – your hotel in the Salzkammergut.',
    },
    colors: {
      primary: '#5b2a5e',
      secondary: '#2f5f74',
      accent: '#d4a24c',
      neutral: '#69606b',
    },
    fonts: { heading: 'newsreader', body: 'dm-sans', mono: 'roboto-mono' },
    headingWeight: 600,
    wordmark: typeWordmark('MIRENSEE', 'newsreader', 500, {
      letterSpacing: 0.14,
      case: 'upper',
    }),
    shape: {
      radius: 8,
      density: 'comfortable',
      shadow: 'soft',
      controls: 'rounded',
      primaryButton: 'brand',
    },
  },
  {
    id: 'hangweg',
    mark: 'hangweg',
    name: 'Hangweg Architekten ZT GmbH',
    appName: 'Hangweg',
    claim: {
      de: 'Bauen am Hang – Wohnbau und Sanierung in Tirol.',
      en: 'Building on the slope – housing and renovation in Tyrol.',
    },
    colors: {
      primary: '#b3401f',
      secondary: '#8a7f72',
      accent: '#2e3a46',
      neutral: '#64615e',
    },
    fonts: { heading: 'outfit', body: 'work-sans', mono: 'ibm-plex-mono' },
    headingWeight: 600,
    wordmark: typeWordmark('hangweg', 'outfit', 600, {
      letterSpacing: 0.02,
      case: 'lower',
    }),
    shape: {
      radius: 0,
      density: 'compact',
      borderWidth: 1,
      shadow: 'none',
      controls: 'square',
      primaryButton: 'brand',
    },
  },
];

// --- Website imports: review fixes -------------------------------------------

/** The MACRO wordmark exactly as the app draws it (`MacroLogo.tsx`). */
function macroWordmark(): BrandLogo {
  const source = readFileSync(
    resolve(REPO_ROOT, 'apps/web/src/lib/core/component/MacroLogo.tsx'),
    'utf8'
  );
  const viewBox = source.match(/viewBox="([^"]+)"/)?.[1];
  const paths = [...source.matchAll(/<path d="([^"]+)"/g)].map(
    (match) => match[1]
  );
  if (!viewBox || paths.length === 0)
    throw new Error('MacroLogo.tsx no longer has its paths');

  const body = paths.map((d) => `<path d="${d}"/>`).join('');
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" fill="currentColor">${body}</svg>`,
  };
}

type ImportReview = {
  id: string;
  name: string;
  appName: string;
  review: (kit: BrandKit) => BrandKit;
};

const IMPORT_REVIEWS: ImportReview[] = [
  {
    id: 'fintaro-website',
    name: 'Fintaro · fintaro.ai (Website-Import)',
    appName: 'Fintaro',
    // Logo, navy/sky/periwinkle and Plus Jakarta Sans were read correctly.
    // A fresh import on 2026-12-06 read the same values and files; the
    // official kit (`fintaro-workspace`) comes from the brand kit instead.
    review: (kit) => kit,
  },
  {
    id: 'servas',
    name: 'SERVAS · servas.ai',
    appName: 'servas.ai',
    // The lime came from a Framer component the page never shows; the brand
    // is the coral-to-orange gradient on black and white.
    review: (kit) => ({ ...kit, colors: { ...kit.colors, accent: undefined } }),
  },
  {
    id: 'macro-website',
    name: 'Macro · macro.com',
    appName: 'Macro',
    // macro.com draws its wordmark with script only; use the app's own.
    review: (kit) => ({
      ...kit,
      logos: {
        ...kit.logos,
        wordmark: macroWordmark(),
        mono: {
          svg: sanitizeSvg(
            readFileSync(
              resolve(REPO_ROOT, 'apps/web/src/components/icon/macro-logo.svg'),
              'utf8'
            )
          ),
        },
      },
    }),
  },
];

function reviewImport(review: ImportReview): BrandKit | undefined {
  const raw = readPreset(review.id);
  if (!raw) {
    console.warn(
      `skipping ${review.id}: run brand-from-url.ts --id ${review.id} --out presets/${review.id}.json first`
    );
    return undefined;
  }
  const reviewed = review.review({
    ...raw,
    id: review.id,
    name: review.name,
    appName: review.appName,
  });
  // Changed colours need fresh scales and themes.
  return completeKit({
    ...reviewed,
    themes: undefined,
    colors: { ...reviewed.colors, scales: undefined },
  });
}

// --- Checks and output --------------------------------------------------------

const PAIRS: [keyof ThemeColors, keyof ThemeColors, number][] = [
  ['text', 'background', 7],
  ['text', 'surface', 7],
  ['textMuted', 'background', 4.5],
  ['textMuted', 'surface', 4.5],
  ['link', 'surface', 4.5],
  ['onPrimary', 'primary', 4.5],
  ['onAccent', 'accent', 4.5],
  ['primary', 'surface', 3],
];

function checkContrast(kit: BrandKit): string[] {
  const failures: string[] = [];
  for (const mode of ['light', 'dark'] as const) {
    const theme = kit.themes[mode];
    for (const [foreground, background, minimum] of PAIRS) {
      const ratio = contrastRatio(theme[foreground], theme[background]);
      if (ratio < minimum) {
        failures.push(
          `${kit.id} ${mode}: ${foreground} on ${background} ${ratio.toFixed(2)} < ${minimum}`
        );
      }
    }
  }
  return failures;
}

function writePreset(kit: BrandKit): void {
  const valid = readKit(JSON.parse(JSON.stringify(kit)));
  if (!valid) throw new Error(`${kit.id} does not match the kit schema`);
  writeFileSync(
    resolve(PRESETS_DIR, `${kit.id}.json`),
    `${JSON.stringify(kit, null, 2)}\n`
  );
}

/**
 * `presets/revisions.ts`: each preset's `updatedAt`, small enough for the
 * boot path, which must not load the presets themselves.
 */
function writeRevisions(kits: readonly BrandKit[]): void {
  const entries = [...kits]
    .sort((a, b) => a.id.localeCompare(b.id))
    // Quoted only where needed, as the formatter writes it.
    .map((kit) => {
      const key = /^[a-z_$][\w$]*$/i.test(kit.id) ? kit.id : `'${kit.id}'`;
      return `  ${key}: '${kit.updatedAt}',`;
    })
    .join('\n');
  writeFileSync(
    resolve(PRESETS_DIR, 'revisions.ts'),
    `// Written by scripts/build-presets.ts: each bundled preset's revision (its
// \`updatedAt\`). Boot reads it to skip a snapshot of an older revision
// (\`engine/boot.ts\`); regenerate it with the presets, never by hand.

export const PRESET_REVISIONS: Readonly<Record<string, string>> = {
${entries}
};
`
  );
}

function main(): void {
  const imports = IMPORT_REVIEWS.map(reviewImport).filter(
    (kit): kit is BrandKit => Boolean(kit)
  );
  for (const kit of imports) writePreset(kit);

  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      'kira-repo': { type: 'string' },
      'fintaro-repo': { type: 'string' },
    },
  });
  const fintaro = officialBrand(
    FINTARO_SOURCE,
    values['fintaro-repo'],
    fintaroOfficial
  );
  const brands = [
    officialBrand(
      KIRA_SOURCE,
      values['kira-repo'],
      kiraOfficial,
      kiraRefreshed
    ),
    fintaro,
    fintaroFinance(fintaro),
  ];
  for (const kit of brands) writePreset(kit);

  const designed = [
    KIRA_EDITORIAL,
    KIRA_SCULPTURAL,
    KIRA_BENTO,
    ...COMPANIES.map((company) => companyDesign(company)),
    ...EXAMPLE_COMPANIES.map((company) =>
      companyDesign(company, {
        note: EXAMPLE_NOTE,
        updatedAt: EXAMPLES_ADDED_AT,
      })
    ),
  ].map(buildKit);
  for (const kit of designed) writePreset(kit);

  const written = [...imports, ...brands, ...designed];
  writeRevisions(written);
  const failures = written.flatMap(checkContrast);
  for (const failure of failures) console.warn(`contrast: ${failure}`);
  console.log(`wrote ${written.length} presets to ${PRESETS_DIR}`);
}

main();
