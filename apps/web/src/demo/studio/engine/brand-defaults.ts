/**
 * A branded demo (a link with `?demo-brand=<kit>`, or a kit picked in the
 * Branding Studio) opens light and in German unless the visitor chose
 * otherwise; Original Macro keeps macro main's defaults (the system's scheme,
 * the browser's language). The installer calls the boot half before any app
 * module reads the theme or the language; the store calls
 * `followPickedKitAppearance` and `offerPickedKitLanguage` when someone picks
 * a kit: the mode changes at once, the language is offered (a switch reloads).
 *
 * - Language: a branded boot whose link names no language, for a visitor who
 *   never picked one (`DemoMeta.language` unset), gets `?demo-locale=de`, so
 *   the boot parameters move it into the German world like any German link.
 * - Appearance: a branded boot with no stored theme mode stores `light` and
 *   remembers that the demo chose it. When the app is Original Macro again and
 *   the mode is still that `light`, the mode goes back to unset (the system's).
 *
 * Frames (the studio's device previews, the booking simulator) are left
 * alone: they share the page's storage and follow it.
 */
import { DEMO_LOCALE_PARAM, DEMO_RESET_PARAM } from '../../lifecycle';
import { DEMO_STORAGE_PREFIX, readDemoMeta } from '../../store/meta';
import { isOriginalKit } from './app-theme';
import { brandRequestId, DEMO_BRAND_PARAM } from './brand-request';
import { ORIGINAL_KIT_ID } from './original';
import { readBootSnapshot } from './persistence';

/** The theme feature's persisted mode (JSON, `features/theme/signals/themeSignals.ts`). */
export const THEME_MODE_KEY = 'macro-theme-mode';
/** The pre-"Active theme" setting the theme feature still migrates; `false` pinned a mode. */
const LEGACY_MATCH_SYSTEM_KEY = 'macro-theme-should-match-system';
/** Set while the stored `light` mode is the demo's choice, not the visitor's. */
export const BRAND_LIGHT_DEFAULT_KEY = `${DEMO_STORAGE_PREFIX}brand-light-default`;

function framed(): boolean {
  return window.parent !== window;
}

/**
 * Whether this boot opens a branded demo: the link's `?demo-brand=` when it
 * has one (read before the installer removes it), else the kit boot applies
 * (a reset clears it with the worlds, so a reset opens Original Macro).
 */
export function bootOpensBranded(): boolean {
  try {
    const params = new URLSearchParams(location.search);
    if (params.has(DEMO_BRAND_PARAM)) {
      const id = brandRequestId(params.get(DEMO_BRAND_PARAM));
      return id !== undefined && id !== ORIGINAL_KIT_ID;
    }
    if (params.has(DEMO_RESET_PARAM)) return false;
    // A reset from the running demo (`resetDemo`) wipes the kit's snapshot
    // after this reads it: that boot opens Original Macro too.
    const wipe = readDemoMeta().pendingWipe;
    if (wipe?.scope === 'all' && !wipe.keepWorlds) return false;
    const snapshot = readBootSnapshot();
    return snapshot?.kind === 'kit' && !isOriginalKit(snapshot.kit);
  } catch {
    return false;
  }
}

/**
 * Before the boot parameters: a branded boot without `?demo-locale`, for a
 * visitor who never chose a language and is not in the German world yet,
 * asks for German.
 */
export function applyBrandedLanguageDefault(branded: boolean): void {
  if (!branded || framed()) return;
  try {
    const url = new URL(location.href);
    if (url.searchParams.has(DEMO_LOCALE_PARAM)) return;
    const meta = readDemoMeta();
    if (meta.language !== undefined || meta.locale === 'de') return;
    url.searchParams.set(DEMO_LOCALE_PARAM, 'de');
    history.replaceState(history.state, '', url.href);
  } catch {
    // Without storage or history the demo keeps the browser's language.
  }
}

/**
 * Whether someone who just picked a kit gets asked to switch to German now:
 * a branded kit, on the page itself, for a visitor who never chose a
 * language and is not in the German world. Without an answer the next boot
 * applies German (`applyBrandedLanguageDefault`).
 */
export function pickedKitLanguageOfferDue(original: boolean): boolean {
  if (original || framed()) return false;
  try {
    const meta = readDemoMeta();
    return meta.language === undefined && meta.locale !== 'de';
  } catch {
    return false;
  }
}

function modeChosen(): boolean {
  return (
    localStorage.getItem(THEME_MODE_KEY) !== null ||
    localStorage.getItem(LEGACY_MATCH_SYSTEM_KEY) === 'false'
  );
}

function demoChoseLight(): boolean {
  return (
    localStorage.getItem(BRAND_LIGHT_DEFAULT_KEY) !== null &&
    localStorage.getItem(THEME_MODE_KEY) === JSON.stringify('light')
  );
}

/**
 * After the boot wipe, before the brand and the theme feature read the mode:
 * a branded boot starts light unless a mode was chosen; an Original Macro boot
 * gives back a `light` only the demo chose.
 */
export function applyBrandedThemeDefault(branded: boolean): void {
  if (framed()) return;
  try {
    if (branded) {
      if (modeChosen()) return;
      localStorage.setItem(THEME_MODE_KEY, JSON.stringify('light'));
      localStorage.setItem(BRAND_LIGHT_DEFAULT_KEY, '1');
      return;
    }
    if (demoChoseLight()) localStorage.removeItem(THEME_MODE_KEY);
    localStorage.removeItem(BRAND_LIGHT_DEFAULT_KEY);
  } catch {
    // Without storage the app follows the system's scheme.
  }
}

/**
 * The appearance a kit someone just picked opens in: `light` for a branded
 * kit when no mode was chosen, `system` for Original Macro when the current
 * `light` was only the demo's choice, else `undefined` (leave the mode).
 * Records or clears the demo's choice to match.
 */
export function pickedKitAppearance(
  original: boolean
): 'light' | 'system' | undefined {
  if (framed()) return undefined;
  try {
    if (!original) {
      if (modeChosen()) return undefined;
      localStorage.setItem(BRAND_LIGHT_DEFAULT_KEY, '1');
      return 'light';
    }
    const restore = demoChoseLight();
    localStorage.removeItem(BRAND_LIGHT_DEFAULT_KEY);
    return restore ? 'system' : undefined;
  } catch {
    return undefined;
  }
}
