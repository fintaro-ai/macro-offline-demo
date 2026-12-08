// The Branding Studio engine's public API, for the studio UI and the demo
// shell. The demo installer imports `./boot` directly instead: this barrel
// reaches the theme feature's signals, which must not load before boot.

export { setReducedMotionSimulation, setTextScale } from './a11y';
export {
  BRAND_THEME_PREFIX,
  brandThemeId,
  isBrandThemeId,
  isOriginalKit,
  kitAppTheme,
  kitAppThemes,
  kitThemeTokens,
  ORIGINAL_THEME_IDS,
} from './app-theme';
export {
  applyBrandKit,
  registerAllUploadedFonts,
  registerKitThemes,
  restoreOriginalBrand,
  showKitStyle,
  showOriginalFontPreview,
  syncBrandThemes,
  unregisterKitThemes,
} from './apply';
export { BrandWordmark, default as BrandMark } from './brand-mark';
export {
  formatHex,
  formatOklchCss,
  isColorHex,
  mixOklch,
  parseColor,
  toHex,
  toOklch,
  withAlpha,
} from './color';
export {
  apcaContrast,
  bestContrast,
  type ContrastFix,
  type ContrastTarget,
  type ContrastUsage,
  checkContrast,
  contrastLevel,
  contrastRatio,
  fixContrast,
  formatRatio,
  relativeLuminance,
  USAGE_TARGETS,
  WCAG,
} from './contrast';
export {
  CVD_KINDS,
  CVD_MATRICES,
  type CvdKind,
  cvdFilterValues,
  setCvdSimulation,
  simulateCvd,
} from './cvd';
export {
  type BrandColorRole,
  type BrandKitDraft,
  completeKit,
  type DeriveOptions,
  deriveScale,
  deriveScales,
  deriveThemeColors,
  deriveThemes,
  neutralBase,
  rederiveKit,
  SCALE_STEPS,
} from './derive';
export {
  appIconSvg,
  type BrandKitArchive,
  brandJson,
  brandKitFiles,
  buildBrandKitZip,
  cssVariables,
  dataUrlBytes,
  designTokens,
  forkBranding,
  markSvg,
  pngsToIco,
  type RenderedIcons,
  renderSvgToPng,
  tailwindPreset,
  tailwindTheme,
  typeScale,
} from './export';
export {
  type AppliedIdentity,
  appliedIdentity,
  brandAppName,
  brandFaviconSvg,
  brandText,
  monogramOf,
} from './identity';
export {
  fontFamilyValue,
  kitIdentity,
  kitPreviewStyle,
  kitShapeVars,
  kitStyleSheet,
} from './kit-style';
export {
  CONTRAST_PAIRS,
  type ContrastEntry,
  type ContrastPair,
  contrastMatrix,
  fixAllPairs,
  fixPair,
  fixToken,
} from './matrix';
export {
  ORIGINAL_KIT_ID,
  originalMacroKit,
  originalThemeColors,
} from './original';
export {
  HARMONY_KINDS,
  type HarmonyKind,
  harmony,
  type SemanticColors,
  semanticColors,
  shades,
  tintedNeutral,
  tints,
} from './palette';
export { type KitParseError, parseKitJson, readKit } from './schema';
export {
  type BrandStudio,
  BrandStudioProvider,
  type BrandStudioState,
  type FontUploadError,
  useBrandStudio,
} from './store';
export { sanitizeSvg, svgParts } from './svg';
export type * from './types';
