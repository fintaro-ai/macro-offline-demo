/**
 * What the page shows right now, as the address names it (`params.ts`), and
 * what the plain page would show, so the address leaves out every default.
 * Read inside a tracking scope (`sync.ts`), the signals make it reactive; the
 * brand, the language, the demo tools and the UI kit are re-read on each
 * write (`notify.ts` reports the first two).
 */
import {
  DEFAULT_DARK_THEME,
  DEFAULT_LIGHT_THEME,
  DEFAULT_THEMES,
} from '@theme/constants';
import {
  darkModeTheme,
  lightModeTheme,
  themeMode,
} from '@theme/signals/themeSignals';
import { monochromeIcons } from '@ui/signals/signals';
import { openLesson } from '../agent/runtime/tour-link';
import { demoDesktopTabsRequested } from '../desktop-tabs/state';
import { demoFocusMode } from '../focus/state';
import { choiceParams, kitDefaultHidden } from '../settings/choice';
import { sameHidden } from '../settings/presets';
import { demoChoice } from '../settings/state';
import { readDemoMeta } from '../store/meta';
import { isOriginalKit } from '../studio/engine/app-theme';
import { peekBrandRequest } from '../studio/engine/brand-request';
import { DEFAULT_LOGO_VARIANT } from '../studio/engine/logo-request';
import { demoLogoVariant } from '../studio/engine/logo-variant';
import { ORIGINAL_KIT_ID } from '../studio/engine/original';
import { readBootSnapshot } from '../studio/engine/persistence';
import type { BrandKit } from '../studio/engine/types';
import { DEMO_TOOLS, DEMO_TOOLS_STORAGE_KEY } from '../tools';
import { requestedUiKit } from '../variants/ui-request';
import {
  demoWorkspaceThemeName,
  demoWorkspaceThemeRequested,
} from '../workspace-theme/state';
import {
  compactKit,
  isBundledPreset,
  readCarriedTabs,
  readCarriedThemes,
  readSidebarCollapsed,
} from './carry';
import type { CarriedExtras } from './code';
import type { UrlState } from './params';

export type LiveUrlState = {
  state: UrlState;
  defaults: UrlState;
  /** What only the state code carries (`carry.ts`); absent writes none. */
  extras?: CarriedExtras;
};

const BUILT_IN_THEME_IDS: readonly string[] = DEFAULT_THEMES.map(
  (theme) => theme.id
);

/** The applied kit (a link's kit still waiting for the studio counts), or none for Original Macro. */
function activeKit(): { id: string; kit?: BrandKit } | undefined {
  const snapshot = readBootSnapshot();
  const applied =
    snapshot?.kind === 'kit' && !isOriginalKit(snapshot.kit)
      ? snapshot.kit
      : undefined;
  const requested = peekBrandRequest();
  if (requested !== undefined) {
    if (requested === ORIGINAL_KIT_ID) return undefined;
    return {
      id: requested,
      kit: applied?.id === requested ? applied : undefined,
    };
  }
  return applied ? { id: applied.id, kit: applied } : undefined;
}

/** The demo tools as this browser remembers them (a tour turns them on for one page only). */
function toolsRemembered(): boolean {
  try {
    return localStorage.getItem(DEMO_TOOLS_STORAGE_KEY) === '1';
  } catch {
    return DEMO_TOOLS;
  }
}

/** A built-in theme id the address can name; a kit's or a custom theme is left out. */
function builtInTheme(id: string): string | undefined {
  return BUILT_IN_THEME_IDS.includes(id) ? id : undefined;
}

export function readLiveUrlState(): LiveUrlState {
  const kit = activeKit();
  const branded = kit !== undefined;
  const choice = demoChoice();
  const parts = choiceParams(choice);
  const kitHidden = kitDefaultHidden(
    kit ? { id: kit.id, demo: kit.kit?.demo } : undefined
  );
  const language = readDemoMeta().language;
  const shellOn = demoWorkspaceThemeRequested();

  const state: UrlState = {
    choice: parts,
    brand: kit?.id,
    locale: typeof language === 'string' ? language : undefined,
    theme: themeMode(),
    lightTheme: builtInTheme(lightModeTheme()),
    darkTheme: builtInTheme(darkModeTheme()),
    mono: monochromeIcons() ? true : undefined,
    // The tools are the presenter's: an address keeps `?demo-tools` only when it
    // already named them, so a copied address never turns them on elsewhere.
    tools:
      toolsRemembered() &&
      new URLSearchParams(location.search).has('demo-tools')
        ? true
        : undefined,
    focus: demoFocusMode(),
    ui: requestedUiKit(),
    // Only a kit has a logo to place.
    logo: branded ? demoLogoVariant() : undefined,
    desktopTabs: demoDesktopTabsRequested() ? true : undefined,
    workspaceShell: shellOn
      ? { on: true, name: demoWorkspaceThemeName() || undefined }
      : undefined,
    lesson: openLesson(),
  };
  // A painted kit's own themes are its defaults (they never travel), so
  // Macro's, picked by hand there, are written. A kit still waiting for the
  // studio (a link's, an outdated preset's) shows Macro's for now, which
  // stay defaults, so they are not pinned before the kit arrives.
  const kitThemes =
    kit !== undefined && document.documentElement.dataset.brandKit === kit.id;
  const defaults: UrlState = {
    choice: sameHidden(choice.hidden, kitHidden) ? parts : undefined,
    // A branded demo opens light, Original Macro follows the system.
    theme: branded ? 'light' : 'system',
    lightTheme: kitThemes ? undefined : DEFAULT_LIGHT_THEME,
    darkTheme: kitThemes ? undefined : DEFAULT_DARK_THEME,
    focus: 'classic',
    logo: DEFAULT_LOGO_VARIANT,
  };
  return { state, defaults, extras: readExtras(kit) };
}

/** The kit's definition when it is not a bundled preset as bundled, and the rest. */
function readExtras(
  kit: { id: string; kit?: BrandKit } | undefined
): CarriedExtras {
  const extras: CarriedExtras = {};
  if (kit?.kit && !isBundledPreset(kit.kit)) {
    extras.kit = compactKit(kit.kit) as unknown as Record<string, unknown>;
  }
  const themes = readCarriedThemes(
    { light: lightModeTheme(), dark: darkModeTheme() },
    BUILT_IN_THEME_IDS
  );
  if (themes) extras.themes = themes;
  if (readSidebarCollapsed()) extras.sidebarCollapsed = true;
  if (demoDesktopTabsRequested()) {
    const tabs = readCarriedTabs();
    if (tabs) extras.tabs = tabs;
  }
  return extras;
}

/** The ids of the built-in themes, for reading `?demo-light-theme=` and `?demo-dark-theme=`. */
export function builtInThemeIds(): readonly string[] {
  return BUILT_IN_THEME_IDS;
}
