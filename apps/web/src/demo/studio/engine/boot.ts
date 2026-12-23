import type { ThemeV3 } from '@theme/types/themeTypes';
import { housePersonaForKit } from '../../agent/persona/persona';
import { readSidebarCollapsed } from '../../url-state/carry';
import { ensureKitFontFaces } from '../fonts/font-faces';
import { PRESET_REVISIONS } from '../presets/revisions';
import {
  bootShellColors,
  isOriginalKit,
  keepsPickedTheme,
  kitAppThemes,
  ORIGINAL_THEME_IDS,
} from './app-theme';
import { brandMarkSvg, setAppliedIdentity } from './identity';
import { kitIdentity, kitStyleSheet } from './kit-style';
import { readBootSnapshot } from './persistence';
import { setBrandTextSwap } from './text-swap';
import type { BrandKit, ThemeMode } from './types';

// The theme feature's persisted keys (features/theme/signals/themeSignals.ts),
// JSON-serialised by makePersisted. Boot writes them before that module reads
// them, so the app's first theme is already the kit's.
const USER_THEMES_KEY = 'macro-user-themes';
const LIGHT_THEME_KEY = 'macro-light-mode-theme';
const DARK_THEME_KEY = 'macro-dark-mode-theme';
const THEME_MODE_KEY = 'macro-theme-mode';
const HTML_COLOR_KEY = 'html-color-theme';

const STYLE_ID = 'brand-kit-style';

function readJson(key: string): unknown {
  const raw = localStorage.getItem(key);
  if (raw === null) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function activeMode(): ThemeMode {
  const stored = readJson(THEME_MODE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

/**
 * A snapshot of a bundled preset from before its current revision (a kit
 * picked before the demo was updated): its colours, name or fonts may be
 * stale. An edited preset carries the time of the edit, so it stays.
 */
export function isOutdatedPreset(
  kit: Pick<BrandKit, 'id' | 'updatedAt'>
): boolean {
  const revision = PRESET_REVISIONS[kit.id];
  return revision !== undefined && kit.updatedAt < revision;
}

/** Points a mode at `id` unless the person picked another theme for it (`keepsPickedTheme`). */
function seedModeTheme(key: string, id: string, mode: ThemeMode): void {
  if (keepsPickedTheme(readJson(key), id, mode)) return;
  localStorage.setItem(key, JSON.stringify(id));
}

function seedUserThemes(themes: readonly ThemeV3[]): void {
  const stored = readJson(USER_THEMES_KEY);
  const ids = new Set(themes.map((theme) => theme.id));
  const kept = Array.isArray(stored)
    ? stored.filter(
        (theme: unknown) =>
          typeof theme === 'object' &&
          theme !== null &&
          'id' in theme &&
          typeof theme.id === 'string' &&
          !ids.has(theme.id)
      )
    : [];
  localStorage.setItem(USER_THEMES_KEY, JSON.stringify([...kept, ...themes]));
}

function paintBootShell(kit: BrandKit, mode: ThemeMode): void {
  const colors = bootShellColors(kit.themes[mode]);
  localStorage.setItem(HTML_COLOR_KEY, JSON.stringify(colors));

  // index.html already painted the shell from the previous load's colours.
  const shell = document.getElementById('boot-shell');
  if (!shell) return;
  document.body.style.backgroundColor = colors.color;
  shell.style.setProperty('--bs-page', colors.color);
  shell.style.setProperty('--bs-panel', colors.panel);
  shell.style.setProperty('--bs-ink', colors.ink);

  const mark = shell.querySelector('.bs-mark');
  if (mark) {
    mark.outerHTML = brandMarkSvg(kitIdentity(kit)).replace(
      '<svg ',
      '<svg class="bs-mark" '
    );
  }
}

/**
 * Holds the width of the sidebar the app is about to open. index.html chose it
 * from storage before the link's parameters ran, which may fold the sidebar
 * (`?s=`) or bring the wide one back (`?demo-reset`); a page it marked with
 * neither draws no sidebar of this kind and stays as painted.
 */
function settleBootSidebar(): void {
  const shell = document.getElementById('boot-shell');
  if (shell?.dataset.sidebar === undefined) return;
  shell.dataset.sidebar = readSidebarCollapsed() ? 'folded' : 'wide';
}

/**
 * Applies the active kit before the app's modules run: seeds the theme
 * feature's stored themes and per-mode ids, sets fonts and shape, the app
 * name and mark, and repaints the boot shell, so the first frame the app
 * draws is already branded. The demo installer calls it. Without a kit picked
 * in the Branding Studio the app stays Original Macro, as it ships. Never
 * throws: a failure leaves the app as Macro, and the studio applies the kit
 * once it loads. A snapshot of an outdated preset is not painted either: the
 * app starts as Macro and the studio applies the preset's current revision
 * once the presets load, instead of the old colours and name. With or without
 * a kit it settles the boot shell's sidebar width.
 */
export function bootBrand(): void {
  try {
    settleBootSidebar();
    const snapshot = readBootSnapshot();
    const kit = snapshot?.kind === 'kit' ? snapshot.kit : undefined;

    if (!kit || isOriginalKit(kit) || isOutdatedPreset(kit)) {
      seedModeTheme(LIGHT_THEME_KEY, ORIGINAL_THEME_IDS.light, 'light');
      seedModeTheme(DARK_THEME_KEY, ORIGINAL_THEME_IDS.dark, 'dark');
      return;
    }

    const themes = kitAppThemes(kit);
    seedUserThemes([themes.light, themes.dark]);
    seedModeTheme(LIGHT_THEME_KEY, themes.light.id, 'light');
    seedModeTheme(DARK_THEME_KEY, themes.dark.id, 'dark');

    ensureKitFontFaces(document, kit);
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = kitStyleSheet(kit);
    document.head.append(style);
    document.documentElement.dataset.brandKit = kit.id;

    setAppliedIdentity(kitIdentity(kit));
    setBrandTextSwap(kit.appName, housePersonaForKit(kit.id)?.name);
    paintBootShell(kit, activeMode());
  } catch (error) {
    console.warn('[branding] could not apply the brand at boot', error);
  }
}
