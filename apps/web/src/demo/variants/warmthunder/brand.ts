/**
 * What Warmthunder takes from the active Branding Studio kit, and who its
 * assistant is: the kit-wide mapping (`../kit/brand.ts`) under Warmthunder's
 * names. Warmthunder keeps its own name, layout, wallpapers and shapes; a
 * brand other than Original Macro lends it the lead colour, the colour on
 * it, the fonts and the mark (the launcher's brand button), so a Kira or
 * Fintaro demo shows the desktop in that brand. Under Original Macro the
 * kit's own accent and Inter stay.
 *
 * `brandStyle` sets Warmthunder's own variables and the kit-wide `--kit-*`
 * tokens, which the floating frame copies onto its windows' chrome.
 */
import {
  type KitBrand,
  type KitBrandSource,
  kitAssistant,
  kitBrand,
  kitBrandTokens,
} from '../kit/brand';

export type WtBrand = KitBrand;
export type WtBrandKit = KitBrandSource;

/** What the kit lends Warmthunder in `mode`; undefined for Original Macro. */
export const warmthunderBrand = kitBrand;

/** The desktop's assistant under the kit `kitId`. */
export const warmthunderAssistant = kitAssistant;

/**
 * The custom properties the shell's root takes: the brand's when one is
 * applied and followed, else the kit's own accent setting, plus the
 * `--kit-*` tokens the windows wear (with the window radius `radius`).
 */
export function brandStyle(
  brand: WtBrand | undefined,
  ownAccent: string,
  radius?: number
): Record<string, string> {
  const tokens = kitBrandTokens(brand, { accent: ownAccent, radius });
  if (!brand) return { '--accent': ownAccent, ...tokens };
  return {
    '--accent': brand.accent,
    '--accent-ink': brand.onAccent,
    '--wt-font-body': brand.bodyFont,
    '--wt-font-heading': brand.headingFont,
    ...tokens,
  };
}
