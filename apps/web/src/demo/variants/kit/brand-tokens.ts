/**
 * The custom properties a UI kit's root sets for its brand (`brand.ts`
 * fills them) and a floating frame copies onto its own root
 * (`float/frame-surface.ts`), so the windows' chrome (`float/float.css`)
 * wears the kit's accent, fonts and radius. Kept apart from `brand.ts` so
 * the frame reads the names without the Branding Studio store.
 */
export const KIT_BRAND_TOKENS = [
  '--kit-accent',
  '--kit-on-accent',
  '--kit-font-body',
  '--kit-font-heading',
  '--kit-radius',
] as const;

export type KitBrandToken = (typeof KIT_BRAND_TOKENS)[number];
