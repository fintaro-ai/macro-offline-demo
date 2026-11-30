// Builds the Branding Studio's bundled presets (`presets/<id>.json`).
//
//   bun apps/web/src/demo/studio/scripts/build-presets.ts
//
// - Designs the Kira proposals, Fintaro Workspace and the fictional DACH
//   companies of the demo world, and lets the engine derive their colour
//   scales and light/dark themes (`completeKit`).
// - Applies the review fixes, in place, to the website imports in `presets/`
//   (fintaro.ai, servas.ai, macro.com). Refresh one with
//   `bun apps/web/src/demo/studio/scripts/brand-from-url.ts https://servas.ai --id servas --out apps/web/src/demo/studio/presets/servas.json`
//   and run this script again.
// - Checks every theme's text and control pairs against WCAG AA.
//
// Real brands use only their own verified files (the Fintaro fork's icons,
// Macro's own wordmark, logos read from the brands' websites) or their name
// as text. Kira has no logo decision yet, so its proposals are wordmarks set
// in type; only the invented companies get designed marks.
// "Original Macro" is not written here: the engine derives it at runtime
// from the app's own themes (`engine/original.ts`).

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contrastRatio } from '../engine/contrast';
import { completeKit, type DeriveOptions } from '../engine/derive';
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
const FORK_REF = 'refs/remotes/origin/fin-14515';
const BUILT_AT = '2026-11-29T00:00:00.000Z';

const PROPOSAL_NOTE = {
  de: 'Vorschlag – nicht freigegeben',
  en: 'Proposal – not approved',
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
      updatedAt: BUILT_AT,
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

// --- Kira ------------------------------------------------------------------
// Kira's name, logo, colours and type are not decided. Three directions, each
// clearly marked as a proposal, plus the Fintaro starting point as an extra
// option that is explicitly not a Kira decision.

const KIRA_EDITORIAL: Design = {
  id: 'kira-editorial',
  name: 'Kira · A Editorial',
  appName: 'Kira',
  status: 'proposal',
  statusNote: PROPOSAL_NOTE,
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
    wordmark: typeWordmark('Kira', 'newsreader', 500, { letterSpacing: -0.01 }),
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
  name: 'Kira · B Skulptural',
  appName: 'Kira',
  status: 'proposal',
  statusNote: PROPOSAL_NOTE,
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
    wordmark: typeWordmark('KIRA', 'bricolage-grotesque', 800, {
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
  name: 'Kira · C Bento',
  appName: 'Kira',
  status: 'proposal',
  statusNote: PROPOSAL_NOTE,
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
  logos: { wordmark: typeWordmark('kira', 'nunito', 800, { case: 'lower' }) },
  tone: {
    de: 'Freundlich, ermutigend, klar – wie eine gute Trainerin.',
    en: 'Friendly, encouraging, clear – like a good coach.',
  },
  derive: { surfaceTint: 0.7 },
};

// --- Fintaro -----------------------------------------------------------------

const FINTARO_COLORS: Design['colors'] = {
  primary: '#192a6e', // Navy
  secondary: '#4360b4', // Periwinkle
  accent: '#99ceeb', // Türkis / Sky (CTA allowed)
  neutral: '#56637d',
  success: '#1d6a43',
  warning: '#8a4600',
  danger: '#b42318',
};

// Light surfaces and inks as fintaro.ai sets them (--wash, --paper, --ink,
// --text-2, --line in assets/site/fintaro.css, read by the importer).
const FINTARO_LIGHT_SURFACES: Partial<ThemeColors> = {
  background: '#f5f7fb',
  surface: '#ffffff',
  surfaceRaised: '#ffffff',
  border: '#e7eaf2',
  text: '#17213c',
  textMuted: '#56637d',
};

// "Fintaro Workspace accent: light Navy, dark Sky."
const FINTARO_DERIVE: DeriveOptions = {
  lead: { light: 'primary', dark: 'accent' },
};

function gitShow(path: string): Buffer | undefined {
  const result = spawnSync('git', [
    '-C',
    REPO_ROOT,
    'show',
    `${FORK_REF}:${path}`,
  ]);
  return result.status === 0 ? result.stdout : undefined;
}

/** The Fintaro fork's own icons (`apps/web/branding` on the fork branch). */
function forkLogos(previous: BrandKit | undefined): {
  logos: BrandKit['logos'];
  extras: Record<string, unknown>;
} {
  const svg = (file: string) => {
    const markup = gitShow(`apps/web/branding/${file}`)?.toString('utf8');
    return markup ? sanitizeSvg(markup, { idPrefix: 'fintaro-' }) : undefined;
  };
  const png = (file: string) => {
    const bytes = gitShow(`apps/web/branding/${file}`);
    return bytes ? imageDataUrl('image/png', new Uint8Array(bytes)) : undefined;
  };

  const mark = svg('macro-logo.svg');
  const favicon = svg('macro-favicon.svg');
  const badge = svg('macro-logo-badge.svg');
  const ico = gitShow('apps/web/branding/favicon.ico');
  const app192 = png('logo192.png');
  const app512 = png('logo512.png');
  if (!mark || !favicon || !badge || !ico || !app192 || !app512) {
    if (!previous)
      throw new Error(
        `The fork icons need ${FORK_REF} (git fetch origin fin-14515)`
      );
    console.warn(
      `${FORK_REF} is not available; keeping the fork icons already in the preset`
    );
    return { logos: previous.logos, extras: previous.extras ?? {} };
  }

  // The fork's PNG and ICO icons are plain navy tiles without the mark, so
  // its SVG app icon (the mark on the navy tile) fills the icon slots; the
  // raster files travel along unchanged for exports.
  return {
    logos: {
      icon: { svg: mark },
      mono: { svg: mark },
      favicon: { svg: favicon },
      appIcon192: { svg: favicon, width: 192, height: 192 },
      appIcon512: { svg: favicon, width: 512, height: 512 },
    },
    extras: {
      forkBranding: {
        ref: 'origin/fin-14515:apps/web/branding',
        'macro-logo-badge.svg': badge,
        'logo192.png': app192,
        'logo512.png': app512,
        'favicon.ico': imageDataUrl('image/x-icon', new Uint8Array(ico)),
      },
    },
  };
}

function readPreset(id: string): BrandKit | undefined {
  const path = resolve(PRESETS_DIR, `${id}.json`);
  if (!existsSync(path)) return undefined;
  return readKit(JSON.parse(readFileSync(path, 'utf8')));
}

function fintaroWorkspace(): Design {
  const previous = readPreset('fintaro-workspace');
  const website = readPreset('fintaro-website');
  const fork = forkLogos(previous);
  return {
    id: 'fintaro-workspace',
    name: 'Fintaro Workspace',
    appName: 'Fintaro Workspace',
    status: 'approved',
    claim: {
      de: 'Fintaro bereitet vor. Sie entscheiden.',
      en: 'Fintaro prepares. You decide.',
    },
    colors: FINTARO_COLORS,
    fonts: {
      heading: 'plus-jakarta-sans',
      body: 'plus-jakarta-sans',
      mono: 'jetbrains-mono',
    },
    headingWeight: 700,
    shape: {
      radius: 10,
      density: 'default',
      borderWidth: 1,
      shadow: 'soft',
      controls: 'rounded',
      primaryButton: 'brand',
    },
    // The wordmark is the one fintaro.ai draws in its header (white on navy
    // there; the importer also kept its navy version).
    logos: {
      ...fork.logos,
      wordmark:
        website?.logos.wordmark ??
        typeWordmark('Fintaro', 'plus-jakarta-sans', 700),
      inverted: website?.logos.inverted,
    },
    derive: FINTARO_DERIVE,
    themes: { light: FINTARO_LIGHT_SURFACES },
    source: {
      kind: 'preset',
      url: 'https://www.fintaro.ai',
      notes: [
        'Icons: Fintaro fork, origin/fin-14515 apps/web/branding.',
        'Wordmark and light surfaces: import of fintaro.ai.',
      ],
    },
    extras: fork.extras,
  };
}

const KIRA_FINTARO_BASELINE: Design = {
  id: 'kira-fintaro-baseline',
  name: 'Kira · Fintaro-Ausgangsstand',
  appName: 'Kira',
  status: 'proposal',
  statusNote: {
    de: 'Fintaro-Ausgangsstand (keine Kira-Vorgabe)',
    en: 'Fintaro starting point (not a Kira decision)',
  },
  colors: FINTARO_COLORS,
  fonts: {
    heading: 'plus-jakarta-sans',
    body: 'plus-jakarta-sans',
    mono: 'jetbrains-mono',
  },
  headingWeight: 700,
  shape: {
    radius: 10,
    density: 'default',
    borderWidth: 1,
    shadow: 'soft',
    controls: 'rounded',
    primaryButton: 'brand',
  },
  logos: { wordmark: typeWordmark('Kira', 'plus-jakarta-sans', 700) },
  derive: FINTARO_DERIVE,
  themes: { light: FINTARO_LIGHT_SURFACES },
};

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

function companyDesign(company: Company): Design {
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
    source: { kind: 'preset', notes: ['Fictional company of the demo world.'] },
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
    name: 'Fintaro · fintaro.ai',
    appName: 'Fintaro',
    // Logo, navy/sky/periwinkle and Plus Jakarta Sans were read correctly.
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

function main(): void {
  const imports = IMPORT_REVIEWS.map(reviewImport).filter(
    (kit): kit is BrandKit => Boolean(kit)
  );
  for (const kit of imports) writePreset(kit);

  const designed = [
    KIRA_EDITORIAL,
    KIRA_SCULPTURAL,
    KIRA_BENTO,
    KIRA_FINTARO_BASELINE,
    fintaroWorkspace(),
    ...COMPANIES.map(companyDesign),
  ].map(buildKit);
  for (const kit of designed) writePreset(kit);

  const failures = [...imports, ...designed].flatMap(checkContrast);
  for (const failure of failures) console.warn(`contrast: ${failure}`);
  console.log(
    `wrote ${imports.length + designed.length} presets to ${PRESETS_DIR}`
  );
}

main();
