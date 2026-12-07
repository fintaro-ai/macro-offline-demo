import { setThemeMode } from '@theme/signals/themeSignals';
import { applyTheme, resolveActiveThemeId } from '@theme/utils/themeUtils';
import { isOriginalKit } from './app-theme';
import { pickedKitAppearance, THEME_MODE_KEY } from './brand-defaults';
import type { BrandKit } from './types';

/**
 * Someone picked `kit`: a branded kit shows in light unless a mode was
 * chosen; going back to Original Macro gives back the system's scheme when
 * that light was only the demo's choice (`brand-defaults.ts`).
 */
export function followPickedKitAppearance(kit: BrandKit): void {
  const mode = pickedKitAppearance(isOriginalKit(kit));
  if (!mode) return;
  setThemeMode(mode);
  if (mode === 'system') {
    try {
      // Unset, as on a first visit, so a later branded kit may choose again.
      localStorage.removeItem(THEME_MODE_KEY);
    } catch {
      // The signal already follows the system.
    }
  }
  applyTheme(resolveActiveThemeId());
}
