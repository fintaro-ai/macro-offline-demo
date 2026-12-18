/**
 * Brings the theme feature's persisted signals (`themeSignals.ts`) in line
 * with what the installer left in storage: the boot wipe, a link's
 * `?demo-theme=`, `?demo-light-theme=`, `?demo-dark-theme=`, `?demo-mono=`,
 * the branded light default and the kit `bootBrand` seeds.
 *
 * Those writes are meant to land before the theme module reads its keys,
 * but a production build cannot promise that: the startup chunks put code
 * the app shares with the other HTML entries (the theme signals among it)
 * ahead of app-only code, so the theme module has read storage before the
 * installer runs. Without this a first load kept the stale mode, and
 * `?demo-theme=dark` only applied after a reload. Root applies the resolved
 * theme when it mounts and follows the signals afterwards, so setting them
 * here is enough.
 *
 * A key the installer left unset stays unset: its signal goes back to the
 * theme feature's default without writing it, since the demo's branded
 * defaults read an unset mode as "not chosen" (`brand-defaults.ts`).
 */
import { DEFAULT_DARK_THEME, DEFAULT_LIGHT_THEME } from '@theme/constants';
import {
  darkModeTheme,
  lightModeTheme,
  setDarkModeTheme,
  setLightModeTheme,
  setThemeMode,
  setUserThemes,
  type ThemeMode,
  themeMode,
  userThemes,
} from '@theme/signals/themeSignals';
import type { ThemeV3 } from '@theme/types/themeTypes';
import { normalizeThemeColorTokens } from '@theme/utils/themeColorTokens';
import { isThemeV3 } from '@theme/utils/themeValidation';
import { monochromeIcons, setMonochromeIcons } from '@ui/signals/signals';

const USER_THEMES_KEY = 'macro-user-themes';
export const LIGHT_THEME_KEY = 'macro-light-mode-theme';
export const DARK_THEME_KEY = 'macro-dark-mode-theme';
/** `components/ui/signals/signals.ts`'s persisted switch. */
export const MONOCHROME_ICONS_KEY = 'enable-monochrome-icons';
const THEME_MODE_KEY = 'macro-theme-mode';

/** A stored JSON value: missing (`null`), unreadable (`undefined`) or the value. */
function readStored(key: string): unknown {
  const raw = localStorage.getItem(key);
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/**
 * Sets a persisted signal to `next` when it differs; `unset` puts the key
 * back to missing after the setter wrote it.
 */
function follow<T>(
  key: string,
  current: T,
  next: T,
  set: (value: T) => void,
  unset = false
): void {
  if (JSON.stringify(current) !== JSON.stringify(next)) set(next);
  if (unset) localStorage.removeItem(key);
}

function storedThemes(value: unknown): ThemeV3[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isThemeV3).map((theme) => ({
    ...theme,
    colorTokens: normalizeThemeColorTokens(theme.colorTokens, theme.mode),
  }));
}

/** Re-reads the theme feature's mode, per-mode themes, user themes and monochrome icons. */
export function resyncThemeSignals(): void {
  try {
    const themes = readStored(USER_THEMES_KEY);
    follow(
      USER_THEMES_KEY,
      userThemes(),
      storedThemes(themes),
      setUserThemes,
      themes === null
    );

    const light = readStored(LIGHT_THEME_KEY);
    follow(
      LIGHT_THEME_KEY,
      lightModeTheme(),
      typeof light === 'string' ? light : DEFAULT_LIGHT_THEME,
      setLightModeTheme,
      light === null
    );
    const dark = readStored(DARK_THEME_KEY);
    follow(
      DARK_THEME_KEY,
      darkModeTheme(),
      typeof dark === 'string' ? dark : DEFAULT_DARK_THEME,
      setDarkModeTheme,
      dark === null
    );

    const mode = readStored(THEME_MODE_KEY);
    const known: ThemeMode =
      mode === 'light' || mode === 'dark' || mode === 'system'
        ? mode
        : 'system';
    // An unset mode follows the system, as on a first visit.
    if (known !== themeMode()) setThemeMode(known);
    if (mode === null) localStorage.removeItem(THEME_MODE_KEY);

    const mono = readStored(MONOCHROME_ICONS_KEY);
    follow(
      MONOCHROME_ICONS_KEY,
      monochromeIcons(),
      mono === true,
      setMonochromeIcons,
      mono === null
    );
  } catch {
    // Without storage the signals keep what the theme module read.
  }
}
