/**
 * `?demo-theme=light|dark|system` in a link: the colour mode the demo opens
 * in, for the app's theme setting (Settings > Appearance > "Active theme")
 * and with it the applied kit's light or dark theme, which boot seeds for
 * both modes (`boot.ts`). The installer reads it after the boot wipe (which
 * clears the theme setting) and before the branded default
 * (`brand-defaults.ts`). A link's mode counts as the visitor's choice: a
 * branded boot keeps it, and an Original Macro boot does not give it back.
 * An unknown value changes nothing.
 *
 * Beside it, the rest of Settings > Appearance the address carries:
 * `?demo-light-theme=<theme>` and `?demo-dark-theme=<theme>` name a built-in
 * theme per mode (`ember`, `macro-light`; a kit's own and custom themes do
 * not travel), and `?demo-mono=1|0` turns monochrome icons on or off.
 *
 * The parameters stay in the address, which the URL sync keeps equal to the
 * page (`../../url-state/`): each is stored only when it differs from what
 * is stored, so a reload changes nothing. `resyncThemeSignals` runs after.
 */
import { DEFAULT_THEMES } from '@theme/constants';
import {
  DEMO_DARK_THEME_KEY,
  DEMO_LIGHT_THEME_KEY,
  DEMO_MONO_KEY,
  switchParam,
  themeIdFromParam,
} from '../../url-state/params';
import { BRAND_LIGHT_DEFAULT_KEY, THEME_MODE_KEY } from './brand-defaults';
import {
  DARK_THEME_KEY,
  LIGHT_THEME_KEY,
  MONOCHROME_ICONS_KEY,
} from './theme-resync';

export const DEMO_THEME_PARAM = 'demo-theme';

export type DemoThemeRequest = 'light' | 'dark' | 'system';

/** Words a link may carry, in the languages the user writes. */
const NAMED: Record<string, DemoThemeRequest> = {
  light: 'light',
  hell: 'light',
  dark: 'dark',
  dunkel: 'dark',
  system: 'system',
  auto: 'system',
};

/** The mode a link's value names, or undefined for an unusable value. */
export function themeRequest(
  value: string | null | undefined
): DemoThemeRequest | undefined {
  const text = value?.trim().toLowerCase();
  return text ? NAMED[text] : undefined;
}

const BUILT_IN_THEME_IDS = DEFAULT_THEMES.map((theme) => theme.id);

/** Writes `value` as JSON under `key` unless it is already stored. */
function storeIfDifferent(key: string, value: unknown): void {
  const json = JSON.stringify(value);
  if (localStorage.getItem(key) !== json) localStorage.setItem(key, json);
}

/** Stores the link's mode as the theme feature persists it, when it differs. */
export function applyThemeBootParam(): void {
  const params = new URLSearchParams(location.search);
  try {
    if (params.has(DEMO_THEME_PARAM)) {
      const mode = themeRequest(params.get(DEMO_THEME_PARAM));
      if (mode) {
        storeIfDifferent(THEME_MODE_KEY, mode);
        localStorage.removeItem(BRAND_LIGHT_DEFAULT_KEY);
      }
    }
    applyAppearanceParams(params);
  } catch {
    // Without storage the app follows the system's scheme.
  }
}

/** The per-mode themes and monochrome icons a link names. */
function applyAppearanceParams(params: URLSearchParams): void {
  const light = themeIdFromParam(
    params.get(DEMO_LIGHT_THEME_KEY),
    BUILT_IN_THEME_IDS
  );
  if (light) storeIfDifferent(LIGHT_THEME_KEY, light);
  const dark = themeIdFromParam(
    params.get(DEMO_DARK_THEME_KEY),
    BUILT_IN_THEME_IDS
  );
  if (dark) storeIfDifferent(DARK_THEME_KEY, dark);
  const mono = switchParam(params.get(DEMO_MONO_KEY));
  if (mono !== undefined) storeIfDifferent(MONOCHROME_ICONS_KEY, mono);
}
