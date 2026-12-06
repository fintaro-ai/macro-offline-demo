// Canonical BrandKit contract shared by all Branding Studio agents.
// Copy into apps/web/src/demo/studio/engine/types.ts; extend only additively (optional fields), never rename.

export type ColorHex = `#${string}`; // #rrggbb or #rrggbbaa

/** 11-step scale in OKLCH lightness order, 50 (lightest) … 950 (darkest). */
export type ColorScale = Record<
  | '50'
  | '100'
  | '200'
  | '300'
  | '400'
  | '500'
  | '600'
  | '700'
  | '800'
  | '900'
  | '950',
  ColorHex
>;

export type BrandColors = {
  primary: ColorHex; // main brand colour (buttons, links, focus)
  secondary?: ColorHex; // second brand colour
  accent?: ColorHex; // highlight / CTA colour
  neutral?: ColorHex; // base for greys (tinted neutrals)
  success?: ColorHex;
  warning?: ColorHex;
  danger?: ColorHex;
  info?: ColorHex;
  scales?: Partial<
    Record<'primary' | 'secondary' | 'accent' | 'neutral', ColorScale>
  >; // generated when absent
};

/** Concrete UI colours for one appearance, mapped onto the app's theme tokens by the engine. */
export type ThemeColors = {
  background: ColorHex;
  surface: ColorHex;
  surfaceRaised: ColorHex;
  border: ColorHex;
  text: ColorHex;
  textMuted: ColorHex;
  textInverse: ColorHex;
  primary: ColorHex;
  onPrimary: ColorHex;
  accent: ColorHex;
  onAccent: ColorHex;
  link: ColorHex;
  focus: ColorHex;
  selection: ColorHex;
  success: ColorHex;
  warning: ColorHex;
  danger: ColorHex;
};

export type FontRef = {
  family: string; // CSS family name, e.g. 'Plus Jakarta Sans'
  source: 'bundled' | 'uploaded' | 'system';
  fileIds?: string[]; // bundled font id(s) or uploaded font ids in the demo store
  weights?: number[]; // available weights
  fallback?: string; // CSS fallback stack
};

export type BrandLogo = {
  /** SVG markup (preferred) or a data: URL (PNG/JPEG/WebP). Never a remote URL. */
  svg?: string;
  dataUrl?: string;
  width?: number;
  height?: number;
  /** text-only wordmark (rendered with the heading font) when no verified logo file exists */
  wordmark?: {
    text: string;
    fontFamily?: string;
    weight?: number;
    letterSpacing?: number;
    case?: 'as-is' | 'upper' | 'lower';
  };
};

export type BrandKit = {
  schema: 'macro-demo-brandkit/1';
  id: string; // stable slug, e.g. 'kira-editorial'
  name: string; // display name in the studio, e.g. 'Kira · Vorschlag A Editorial'
  appName: string; // replaces "Macro" in the app chrome, e.g. 'Kira'
  claim?: { de?: string; en?: string };
  status: 'approved' | 'proposal' | 'imported' | 'custom' | 'original';
  statusNote?: { de?: string; en?: string }; // e.g. 'Vorschlag – nicht freigegeben'
  source?: {
    kind: 'preset' | 'website' | 'upload' | 'manual';
    url?: string;
    importedAt?: string;
    notes?: string[];
  };
  logos: {
    icon?: BrandLogo;
    wordmark?: BrandLogo;
    mono?: BrandLogo;
    inverted?: BrandLogo;
    favicon?: BrandLogo;
    appIcon192?: BrandLogo;
    appIcon512?: BrandLogo;
  };
  colors: BrandColors;
  themes: { light: ThemeColors; dark: ThemeColors }; // derived by the engine when a kit only gives brand colours
  typography: {
    heading: FontRef;
    body: FontRef;
    mono: FontRef;
    baseSize?: number; // px, default 14 (app default)
    scaleRatio?: number; // modular scale for headings
    headingWeight?: number;
    bodyWeight?: number;
  };
  shape: {
    radius: number /* px, base control radius */;
    density: 'compact' | 'default' | 'comfortable';
    borderWidth?: number;
    shadow?: 'none' | 'soft' | 'default' | 'strong';
    /** Engine extension: corners of buttons and single-line inputs. The app's own are pills (default). */
    controls?: 'pill' | 'rounded' | 'square';
    /**
     * Engine extension: primary buttons in the brand colour (`brand`, the
     * mode's lead colour) or the accent colour with its ink (`accent`, e.g.
     * gold with dark text) instead of the app's solid neutral (default).
     */
    primaryButton?: 'neutral' | 'brand' | 'accent';
  };
  voice?: {
    tone?: { de?: string; en?: string };
    doList?: string[];
    dontList?: string[];
  };
  /**
   * What the demo shows while the kit is applied (`src/demo/settings`): a
   * preset and its own switches. A choice the presenter made by hand wins.
   */
  demo?: {
    preset?: string;
    hide?: string[];
    show?: string[];
  };
  /** free-form extras the importer found (raw CSS vars, detected fonts) */
  extras?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

/** Result of a contrast check between two colours. */
export type ContrastResult = {
  ratio: number; // WCAG 2.x contrast ratio 1…21
  apcaLc: number; // APCA lightness contrast (signed)
  aaNormal: boolean;
  aaLarge: boolean;
  aaaNormal: boolean;
  aaaLarge: boolean;
  uiComponent: boolean; // >= 3:1
};

// ---------------------------------------------------------------------------
// Engine types (additive; everything above is the shared contract).

/** One appearance of a kit; matches the app theme's `mode`. */
export type ThemeMode = 'light' | 'dark';

export type ScaleStep = keyof ColorScale;

/** The generated scales of a kit; `secondary` and `accent` only when the kit has those colours. */
export type BrandScales = {
  primary: ColorScale;
  neutral: ColorScale;
  secondary?: ColorScale;
  accent?: ColorScale;
};

/**
 * A font file someone uploaded in the studio (TTF, OTF, WOFF, WOFF2). Kept in
 * the brand state; a kit names it through `FontRef.fileIds` with `source: 'uploaded'`.
 */
export type UploadedFont = {
  id: string;
  /** The CSS family name the face registers under. */
  family: string;
  fileName: string;
  format: 'woff2' | 'woff' | 'truetype' | 'opentype';
  /** CSS `font-weight` descriptor, e.g. `'400'` or `'100 900'`. */
  weight: string;
  style: 'normal' | 'italic';
  /** The file, base64 without a `data:` prefix. */
  base64: string;
  size: number;
  createdAt: string;
};
