import { deepEqual } from '@core/util/compareUtils';
import { fireAndForget } from '@core/util/fireAndForget';
import {
  darkModeTheme,
  lightModeTheme,
  setDarkModeTheme,
  setLightModeTheme,
  setUserThemes,
  userThemes,
} from '@theme/signals/themeSignals';
import type { ThemeV3 } from '@theme/types/themeTypes';
import { applyTheme, resolveActiveThemeId } from '@theme/utils/themeUtils';
import { batch } from 'solid-js';
import { housePersonaForKit } from '../../agent/persona/persona';
import { ensureKitFontFaces } from '../fonts/font-faces';
import {
  brandThemeId,
  isBrandThemeId,
  isOriginalKit,
  keepsPickedTheme,
  kitAppThemes,
  ORIGINAL_THEME_IDS,
} from './app-theme';
import { setAppliedIdentity } from './identity';
import {
  fontPreviewStyleSheet,
  kitIdentity,
  kitStyleSheet,
  type UploadedFontLookup,
} from './kit-style';
import { ORIGINAL_KIT_ID } from './original';
import { writeBootSnapshot } from './persistence';
import { setBrandTextSwap } from './text-swap';
import type { BrandKit, ThemeMode, UploadedFont } from './types';

const STYLE_ID = 'brand-kit-style';
const CHROME_ATTRIBUTE = 'data-brand-chrome';

export type ApplyOptions = {
  /** Uploaded fonts the kit may name (`FontRef.source: 'uploaded'`). */
  fonts?: readonly UploadedFont[];
  /**
   * False shows the kit on this page only (a studio draft, its "before"):
   * the boot snapshot, which the next boot, other tabs and the device frames
   * read, keeps the saved kit. Default true.
   */
  persist?: boolean;
  /**
   * Keep a theme the person picked for a mode (`keepsPickedTheme`) instead
   * of the kit's: a load or a link applying the kit, where the address or
   * storage already names that pick. A kit picked by hand shows its own.
   */
  keepPickedThemes?: boolean;
};

function uploadedLookup(
  fonts: readonly UploadedFont[] = []
): UploadedFontLookup {
  return (id) => fonts.find((font) => font.id === id);
}

/**
 * Registers every kit's light and dark appearance as an app theme
 * (`brand:<kitId>:<mode>`), so they show in Settings → Appearance next to the
 * built-in themes, and removes themes of kits that no longer exist. Leaves
 * the person's own themes alone and writes nothing when nothing changed.
 */
export function syncBrandThemes(kits: readonly BrandKit[]): void {
  const brandThemes: ThemeV3[] = kits
    .filter((kit) => !isOriginalKit(kit))
    .flatMap((kit) => {
      const themes = kitAppThemes(kit);
      return [themes.light, themes.dark];
    });
  const current = userThemes();
  const next = [
    ...current.filter((theme) => !isBrandThemeId(theme.id)),
    ...brandThemes,
  ];
  if (!deepEqual(next, current)) setUserThemes(next);
}

/** Registers (or refreshes) one kit's theme pair in the app's theme list. */
export function registerKitThemes(kit: BrandKit): void {
  if (isOriginalKit(kit)) return;
  const themes = kitAppThemes(kit);
  const ids = new Set([themes.light.id, themes.dark.id]);
  const current = userThemes();
  const kept = current.filter((theme) => !ids.has(theme.id));
  const next = [...kept, themes.light, themes.dark];
  if (!deepEqual(next, current)) setUserThemes(next);
}

/** Removes a deleted kit's theme pair from the app's theme list. */
export function unregisterKitThemes(kitId: string): void {
  const ids = new Set([
    brandThemeId(kitId, 'light'),
    brandThemeId(kitId, 'dark'),
  ]);
  const current = userThemes();
  const next = current.filter((theme) => !ids.has(theme.id));
  if (next.length !== current.length) setUserThemes(next);
}

const uploadedFaces = new Map<string, FontFace>();

/** Adds uploaded faces to `document.fonts` once each (FontFace API, no network). */
async function registerUploadedFonts(
  fonts: readonly UploadedFont[]
): Promise<void> {
  for (const font of fonts) {
    if (uploadedFaces.has(font.id)) continue;
    const bytes = Uint8Array.from(atob(font.base64), (char) =>
      char.charCodeAt(0)
    );
    const face = new FontFace(font.family, bytes, {
      weight: font.weight,
      style: font.style,
      display: 'swap',
    });
    uploadedFaces.set(font.id, face);
    document.fonts.add(face);
    await face.load();
  }
}

function writeStyleSheet(css: string | undefined): void {
  const existing = document.getElementById(STYLE_ID);
  if (!css) {
    existing?.remove();
    return;
  }
  const style = existing ?? document.createElement('style');
  style.id = STYLE_ID;
  if (style.textContent !== css) style.textContent = css;
  // Last in <head>, after the app's stylesheets, which it must outrank.
  if (
    style.parentElement !== document.head ||
    style !== document.head.lastElementChild
  ) {
    document.head.append(style);
  }
}

// The page's own attribute values (null: absent) while a kit overrides them.
const originalChrome = new Map<Element, Record<string, string | null>>();

function originalAttribute(element: Element, name: string): string | null {
  const saved = originalChrome.get(element);
  return saved && name in saved
    ? (saved[name] ?? null)
    : element.getAttribute(name);
}

/** Sets an attribute, remembering the page's own value for `restoreDocumentChrome`. */
function setChromeAttribute(
  element: Element,
  name: string,
  value: string
): void {
  const saved = originalChrome.get(element) ?? {};
  if (!(name in saved)) saved[name] = element.getAttribute(name);
  originalChrome.set(element, saved);
  element.setAttribute(name, value);
}

let manifestUrl: string | undefined;

function logoDataUrl(kit: BrandKit): string | undefined {
  const logo =
    kit.logos.appIcon512 ??
    kit.logos.appIcon192 ??
    kit.logos.favicon ??
    kit.logos.icon;
  if (logo?.dataUrl) return logo.dataUrl;
  if (logo?.svg) return `data:image/svg+xml,${encodeURIComponent(logo.svg)}`;
  return undefined;
}

/** `<meta name=theme-color>`, the web app manifest, the touch icon and the description. */
function applyDocumentChrome(kit: BrandKit): void {
  const head = document.head;

  for (const meta of Array.from(
    head.querySelectorAll(`meta[${CHROME_ATTRIBUTE}]`)
  )) {
    meta.remove();
  }
  // The page's own theme-color would win as the first match; mute it.
  for (const meta of Array.from(
    head.querySelectorAll('meta[name="theme-color"]')
  )) {
    setChromeAttribute(meta, 'media', 'not all');
  }
  for (const [mode, media] of [
    ['light', '(prefers-color-scheme: light)'],
    ['dark', '(prefers-color-scheme: dark)'],
  ] as const) {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.media = media;
    meta.content = kit.themes[mode].background;
    meta.setAttribute(CHROME_ATTRIBUTE, '');
    head.append(meta);
  }

  const description = head.querySelector('meta[name="description"]');
  if (description) {
    const original = originalAttribute(description, 'content') ?? '';
    setChromeAttribute(
      description,
      'content',
      original.replace(/\bMacro\b/g, kit.appName)
    );
  }

  const icon = logoDataUrl(kit);
  const manifest = {
    name: kit.appName,
    short_name: kit.appName,
    start_url: '.',
    display: 'standalone',
    theme_color: kit.themes.light.primary,
    background_color: kit.themes.light.background,
    icons: icon ? [{ src: icon, sizes: 'any' }] : [],
  };
  if (manifestUrl) URL.revokeObjectURL(manifestUrl);
  manifestUrl = URL.createObjectURL(
    new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' })
  );
  const manifestLink = head.querySelector('link[rel="manifest"]');
  if (manifestLink) setChromeAttribute(manifestLink, 'href', manifestUrl);

  const touchIcon = head.querySelector('link[rel="apple-touch-icon"]');
  const touchLogo = kit.logos.appIcon192 ?? kit.logos.appIcon512;
  if (touchIcon && touchLogo?.dataUrl)
    setChromeAttribute(touchIcon, 'href', touchLogo.dataUrl);
}

function restoreDocumentChrome(): void {
  for (const meta of Array.from(
    document.head.querySelectorAll(`meta[${CHROME_ATTRIBUTE}]`)
  )) {
    meta.remove();
  }
  for (const [element, attributes] of originalChrome) {
    for (const [name, value] of Object.entries(attributes)) {
      if (value === null) element.removeAttribute(name);
      else element.setAttribute(name, value);
    }
  }
  originalChrome.clear();
  if (manifestUrl) URL.revokeObjectURL(manifestUrl);
  manifestUrl = undefined;
}

function setPerModeThemes(
  ids: Readonly<Record<ThemeMode, string>>,
  keepPicked = false
): void {
  const keeps = (current: string, mode: ThemeMode) =>
    keepPicked && keepsPickedTheme(current, ids[mode], mode);
  batch(() => {
    const light = lightModeTheme();
    if (light !== ids.light && !keeps(light, 'light'))
      setLightModeTheme(ids.light);
    const dark = darkModeTheme();
    if (dark !== ids.dark && !keeps(dark, 'dark')) setDarkModeTheme(ids.dark);
  });
  // Same id with new tokens (an edit) does not move resolveActiveThemeId.
  applyTheme(resolveActiveThemeId());
}

/**
 * Applies `kit` to the running app without a reload: registers its theme
 * pair and makes them the light and dark themes, then sets fonts, shape,
 * density and button materials, the app name and marks, the favicon (through
 * the identity), manifest and theme-color. Every open split, menu and toast
 * follows, because all of it lives on `<html>`. Applying the original kit
 * restores Macro.
 */
export function applyBrandKit(kit: BrandKit, options: ApplyOptions = {}): void {
  if (isOriginalKit(kit)) {
    restoreOriginalBrand(kit.id, options);
    return;
  }

  const fonts = options.fonts ?? [];
  const uploaded = uploadedLookup(fonts);
  registerKitThemes(kit);
  setPerModeThemes(
    {
      light: brandThemeId(kit.id, 'light'),
      dark: brandThemeId(kit.id, 'dark'),
    },
    options.keepPickedThemes
  );

  ensureKitFontFaces(document, kit);
  const named = new Set(
    [kit.typography.heading, kit.typography.body, kit.typography.mono]
      .filter((ref) => ref.source === 'uploaded')
      .flatMap((ref) => ref.fileIds ?? [])
  );
  fireAndForget(
    registerUploadedFonts(fonts.filter((font) => named.has(font.id))),
    'branding-uploaded-fonts'
  );

  writeStyleSheet(kitStyleSheet(kit, uploaded));
  document.documentElement.dataset.brandKit = kit.id;
  setAppliedIdentity(kitIdentity(kit, uploaded));
  setBrandTextSwap(kit.appName, housePersonaForKit(kit.id)?.name);
  applyDocumentChrome(kit);
  if (options.persist !== false) writeBootSnapshot({ kind: 'kit', kit });
}

/**
 * Rewrites only the kit's stylesheet (fonts, sizes, shape, colours) for a
 * moment's preview, such as the font browser's hovered family: no theme
 * registration, identity, name, chrome or boot snapshot, so it is cheap
 * enough to run on every hover. `applyBrandKit` with the real kit restores
 * the rest; the original kit has no stylesheet and is left alone.
 */
export function showKitStyle(
  kit: BrandKit,
  options: Pick<ApplyOptions, 'fonts'> = {}
): void {
  if (isOriginalKit(kit)) return;
  const fonts = options.fonts ?? [];
  ensureKitFontFaces(document, kit);
  const named = new Set(
    [kit.typography.heading, kit.typography.body, kit.typography.mono]
      .filter((ref) => ref.source === 'uploaded')
      .flatMap((ref) => ref.fileIds ?? [])
  );
  fireAndForget(
    registerUploadedFonts(fonts.filter((font) => named.has(font.id))),
    'branding-uploaded-fonts'
  );
  writeStyleSheet(kitStyleSheet(kit, uploadedLookup(fonts)));
}

/**
 * Shows `kit`'s font for `role` over Original Macro (`kit` is the original
 * with that role's font replaced), writing only that role's font variables;
 * with `role` undefined, takes it back so the app is exactly as it ships.
 * The font browser previews this way before the original is duplicated.
 */
export function showOriginalFontPreview(
  kit: BrandKit,
  role: 'heading' | 'body' | 'mono' | undefined,
  options: Pick<ApplyOptions, 'fonts'> = {}
): void {
  if (!role) {
    writeStyleSheet(undefined);
    return;
  }
  const ref = kit.typography[role];
  const fonts = options.fonts ?? [];
  ensureKitFontFaces(document, kit);
  const named = new Set(ref.source === 'uploaded' ? (ref.fileIds ?? []) : []);
  fireAndForget(
    registerUploadedFonts(fonts.filter((font) => named.has(font.id))),
    'branding-uploaded-fonts'
  );
  writeStyleSheet(fontPreviewStyleSheet(role, ref, uploadedLookup(fonts)));
}

/**
 * Adds every uploaded face to the page, so lists can show each in its own
 * family (the font browser's rows). Each face is added once.
 */
export async function registerAllUploadedFonts(
  fonts: readonly UploadedFont[]
): Promise<void> {
  await registerUploadedFonts(fonts);
}

/** Hands the app back its own identity: Macro Light / Macro Dark, fonts, name and mark. */
export function restoreOriginalBrand(
  originalKitId = ORIGINAL_KIT_ID,
  options: Pick<ApplyOptions, 'persist' | 'keepPickedThemes'> = {}
): void {
  setPerModeThemes(ORIGINAL_THEME_IDS, options.keepPickedThemes);
  writeStyleSheet(undefined);
  delete document.documentElement.dataset.brandKit;
  setAppliedIdentity(undefined);
  setBrandTextSwap(undefined);
  restoreDocumentChrome();
  if (options.persist !== false) {
    writeBootSnapshot({ kind: 'original', kitId: originalKitId });
  }
}
