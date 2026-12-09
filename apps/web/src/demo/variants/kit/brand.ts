/**
 * What a UI kit takes from the active Branding Studio kit, and who its
 * assistant is. A kit keeps its own name, layout and shapes; a brand other
 * than Original Macro lends it the lead colour, the colour on it, the fonts
 * and the mark, so a Kira or Fintaro demo shows the kit in that brand.
 * Under Original Macro the kit's own accent and fonts stay.
 *
 * - **Brand tokens.** A kit's root carries the brand as `--kit-*` custom
 *   properties (`kitBrandTokens`, names in `brand-tokens.ts`), next to its
 *   own variables. A floating frame copies them from its frame element onto
 *   its own root (`float/frame-surface.ts`), so the windows' chrome
 *   (`float/float.css`) wears the kit's accent, radius and fonts.
 * - **The assistant** is the brand's house AI (Kira under the Kira kits,
 *   Fintaro under the Fintaro kits), else Fintaro, the demo's live agent
 *   (`agent/persona/persona.ts`). It is an AI persona, always labelled an
 *   AI, and never wears another brand's colours: the persona carries its
 *   own avatar, and the tokens are the applied kit's.
 *
 * Pure but for `useKitBrand`, which reads the Branding Studio store.
 */
import { type Accessor, createMemo } from 'solid-js';
import { type AgentPersona, personaForKit } from '../../agent/persona/persona';
import { isOriginalKit } from '../../studio/engine/app-theme';
import {
  fontFamilyValue,
  type UploadedFontLookup,
} from '../../studio/engine/kit-style';
import { useBrandStudio } from '../../studio/engine/store';
import type { BrandKit, ThemeMode } from '../../studio/engine/types';
import type { KitBrandToken } from './brand-tokens';

export { KIT_BRAND_TOKENS, type KitBrandToken } from './brand-tokens';

export type KitBrand = {
  kitId: string;
  /** The brand's product name ("Kira"), shown beside the kit's own. */
  appName: string;
  /** The mode's lead colour: the kit's accent. */
  accent: string;
  /** Text and icons on the accent. */
  onAccent: string;
  /** The mode's accent colour: the fill kits tint selected items with. */
  highlight: string;
  /** Text and icons on the highlight. */
  onHighlight: string;
  /** The brand's focus colour, for focus rings. */
  focus: string;
  headingFont: string;
  bodyFont: string;
};

/** The brand fields the mapping reads; a `BrandKit` satisfies it. */
export type KitBrandSource = Pick<
  BrandKit,
  'id' | 'appName' | 'status' | 'themes' | 'typography'
>;

/** What the brand lends a kit in `mode`; undefined for Original Macro. */
export function kitBrand(
  kit: KitBrandSource | undefined,
  mode: ThemeMode,
  uploaded?: UploadedFontLookup
): KitBrand | undefined {
  if (!kit || isOriginalKit(kit)) return undefined;
  const colors = kit.themes[mode];
  return {
    kitId: kit.id,
    appName: kit.appName,
    accent: colors.primary,
    onAccent: colors.onPrimary,
    highlight: colors.accent,
    onHighlight: colors.onAccent,
    focus: colors.focus,
    headingFont: fontFamilyValue(kit.typography.heading, uploaded),
    bodyFont: fontFamilyValue(kit.typography.body, uploaded),
  };
}

/** A kit's assistant under the brand `kitId`: its house AI. */
export function kitAssistant(kitId: string | undefined): AgentPersona {
  return personaForKit(kitId);
}

/** A kit's own look, used where no brand is applied (or followed). */
export type KitOwnLook = {
  accent: string;
  onAccent?: string;
  bodyFont?: string;
  headingFont?: string;
  /** The window radius in pixels. */
  radius?: number;
};

/**
 * The `--kit-*` tokens for a kit root: the brand's colours and fonts when
 * one is applied, else the kit's own look. A token with no value is left
 * out, so a frame keeps Macro's own (its font, its radius).
 */
export function kitBrandTokens(
  brand: KitBrand | undefined,
  own: KitOwnLook
): Partial<Record<KitBrandToken, string>> {
  const tokens: Partial<Record<KitBrandToken, string>> = {
    '--kit-accent': brand?.accent ?? own.accent,
  };
  const onAccent = brand?.onAccent ?? own.onAccent;
  if (onAccent) tokens['--kit-on-accent'] = onAccent;
  // Under no brand the kit's own accent is also its highlight and focus.
  tokens['--kit-highlight'] = brand?.highlight ?? own.accent;
  const onHighlight = brand?.onHighlight ?? own.onAccent;
  if (onHighlight) tokens['--kit-on-highlight'] = onHighlight;
  // Only a brand brings its own focus colour; else the kit's ring is ink.
  if (brand) tokens['--kit-focus'] = brand.focus;
  const body = brand?.bodyFont ?? own.bodyFont;
  if (body) tokens['--kit-font-body'] = body;
  const heading = brand?.headingFont ?? own.headingFont;
  if (heading) tokens['--kit-font-heading'] = heading;
  if (own.radius !== undefined) tokens['--kit-radius'] = `${own.radius}px`;
  return tokens;
}

export type KitBrandState = {
  /** What the applied brand lends now, unless the kit does not follow it. */
  brand: Accessor<KitBrand | undefined>;
  /** The applied brand's name, followed or not (for a settings switch). */
  name: Accessor<string | undefined>;
  /** The kit's assistant under the applied brand. */
  assistant: Accessor<AgentPersona>;
};

/**
 * The applied Branding Studio kit as a kit shell reads it: the brand in the
 * shell's theme while `follow()` is on, its name and the assistant. Needs
 * the `BrandStudioProvider` above.
 */
export function useKitBrand(options: {
  follow: () => boolean;
  theme: () => ThemeMode;
}): KitBrandState {
  const studio = useBrandStudio();
  const uploaded: UploadedFontLookup = (id) =>
    studio.fonts().find((font) => font.id === id);
  const brand = createMemo(() =>
    options.follow()
      ? kitBrand(studio.activeKit(), options.theme(), uploaded)
      : undefined
  );
  return {
    brand,
    name: () => kitBrand(studio.activeKit(), 'light')?.appName,
    assistant: () => kitAssistant(studio.activeKit().id),
  };
}
