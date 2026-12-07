/**
 * What Warmthunder takes from the active Branding Studio kit, and who its
 * assistant is. Warmthunder keeps its own name, layout, wallpapers and
 * shapes; a kit other than Original Macro lends it the lead colour, the
 * colour on it, the fonts and the mark (the rail's brand button), so a Kira
 * or Fintaro demo shows the desktop in that brand. Under Original Macro the
 * kit's own accent and Inter stay. Pure: no DOM, no UI.
 *
 * The assistant is the kit's house AI (Kira under the Kira kits, Fintaro
 * under the Fintaro kits), else Fintaro, the demo's live agent under every
 * other kit (`agent/persona/persona.ts`); it is always labelled an AI.
 */
import { type AgentPersona, personaForKit } from '../../agent/persona/persona';
import { isOriginalKit } from '../../studio/engine/app-theme';
import {
  fontFamilyValue,
  type UploadedFontLookup,
} from '../../studio/engine/kit-style';
import type { BrandKit, ThemeMode } from '../../studio/engine/types';

export type WtBrand = {
  kitId: string;
  /** The kit's product name ("Kira"), shown beside Warmthunder's own. */
  appName: string;
  /** The mode's lead colour: Warmthunder's accent. */
  accent: string;
  /** Text and icons on the accent. */
  onAccent: string;
  headingFont: string;
  bodyFont: string;
};

/** The kit fields the mapping reads; a `BrandKit` satisfies it. */
export type WtBrandKit = Pick<
  BrandKit,
  'id' | 'appName' | 'status' | 'themes' | 'typography'
>;

/** What the kit lends Warmthunder in `mode`; undefined for Original Macro. */
export function warmthunderBrand(
  kit: WtBrandKit | undefined,
  mode: ThemeMode,
  uploaded?: UploadedFontLookup
): WtBrand | undefined {
  if (!kit || isOriginalKit(kit)) return undefined;
  const colors = kit.themes[mode];
  return {
    kitId: kit.id,
    appName: kit.appName,
    accent: colors.primary,
    onAccent: colors.onPrimary,
    headingFont: fontFamilyValue(kit.typography.heading, uploaded),
    bodyFont: fontFamilyValue(kit.typography.body, uploaded),
  };
}

/** The desktop's assistant under the kit `kitId`. */
export function warmthunderAssistant(kitId: string | undefined): AgentPersona {
  return personaForKit(kitId);
}

/**
 * The custom properties the shell's root takes: the brand's when one is
 * applied and followed, else the kit's own accent setting.
 */
export function brandStyle(
  brand: WtBrand | undefined,
  ownAccent: string
): Record<string, string> {
  if (!brand) return { '--accent': ownAccent };
  return {
    '--accent': brand.accent,
    '--accent-ink': brand.onAccent,
    '--wt-font-body': brand.bodyFont,
    '--wt-font-heading': brand.headingFont,
  };
}
