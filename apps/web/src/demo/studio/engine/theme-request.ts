/**
 * `?demo-theme=light|dark|system` in a link: the colour mode the demo opens
 * in, for the app's theme setting (Settings > Appearance > "Active theme")
 * and with it the applied kit's light or dark theme, which boot seeds for
 * both modes (`boot.ts`). The installer reads it after the boot wipe (which
 * clears the theme setting) and before the branded default
 * (`brand-defaults.ts`), and removes it from the URL. A link's mode counts as
 * the visitor's choice: a branded boot keeps it, and an Original Macro boot
 * does not give it back. An unknown value changes nothing.
 */
import { BRAND_LIGHT_DEFAULT_KEY, THEME_MODE_KEY } from './brand-defaults';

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

/** Stores the link's mode as the theme feature persists it, and removes the parameter. */
export function applyThemeBootParam(): void {
  const url = new URL(location.href);
  if (!url.searchParams.has(DEMO_THEME_PARAM)) return;
  const mode = themeRequest(url.searchParams.get(DEMO_THEME_PARAM));
  url.searchParams.delete(DEMO_THEME_PARAM);
  history.replaceState(history.state, '', url.href);
  if (!mode) return;
  try {
    localStorage.setItem(THEME_MODE_KEY, JSON.stringify(mode));
    localStorage.removeItem(BRAND_LIGHT_DEFAULT_KEY);
  } catch {
    // Without storage the app follows the system's scheme.
  }
}
