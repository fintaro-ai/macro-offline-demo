/**
 * The custom properties a UI kit's root sets for its brand (`brand.ts`
 * fills them) and a floating frame copies onto its own root
 * (`float/frame-surface.ts`), so the windows' chrome (`float/float.css`)
 * wears the kit's accent, fonts and radius. Kept apart from `brand.ts` so
 * the frame reads the names without the Branding Studio store.
 *
 * `--kit-accent` is the brand's lead colour (its primary: ink-dark in a
 * light Kira or Fintaro), for filled buttons and solid marks. The colour
 * a visitor sees is `--kit-highlight` (the brand's accent: Kira's gold,
 * Fintaro's sky blue) with `--kit-on-highlight` as the text on it: kits
 * use it as a fill, a tint or a bar (the active window, the selected
 * item, badges), never as text on the page's paper, where a light accent
 * has no contrast. `--kit-focus` is the brand's focus colour for rings.
 */
export const KIT_BRAND_TOKENS = [
  '--kit-accent',
  '--kit-on-accent',
  '--kit-highlight',
  '--kit-on-highlight',
  '--kit-focus',
  '--kit-font-body',
  '--kit-font-heading',
  '--kit-radius',
] as const;

export type KitBrandToken = (typeof KIT_BRAND_TOKENS)[number];
