/**
 * The UI kit variants the demo offers. A variant is another interface built
 * on Macro (see `warmthunder/README.md`); this list names them for the
 * route, `?demo-ui` links and the demo controls. Plain data, so the panel can
 * list them without loading one; `shells.ts` says which shell, kit and
 * layout draws each.
 */
import type { TranslationKey } from '@app/lib/i18n';

export type VariantInfo = {
  id: string;
  nameKey: TranslationKey;
  hintKey: TranslationKey;
};

export const VARIANTS: readonly VariantInfo[] = [
  {
    id: 'warmthunder',
    nameKey: 'demoVariants.panelWarmthunder',
    hintKey: 'demoVariants.panelWarmthunderHint',
  },
  {
    id: 'warmthunder-tabs',
    nameKey: 'demoVariants.panelWarmthunderTabs',
    hintKey: 'demoVariants.panelWarmthunderTabsHint',
  },
  {
    id: 'kulisse',
    nameKey: 'demoVariants.panelKulisse',
    hintKey: 'demoVariants.panelKulisseHint',
  },
  {
    id: 'lotse',
    nameKey: 'demoVariants.panelLotse',
    hintKey: 'demoVariants.panelLotseHint',
  },
  {
    id: 'fensterbank',
    nameKey: 'demoVariants.panelFensterbank',
    hintKey: 'demoVariants.panelFensterbankHint',
  },
  {
    id: 'werkbank',
    nameKey: 'demoVariants.panelWerkbank',
    hintKey: 'demoVariants.panelWerkbankHint',
  },
  {
    id: 'zweiklang',
    nameKey: 'demoVariants.panelZweiklang',
    hintKey: 'demoVariants.panelZweiklangHint',
  },
  {
    id: 'uix',
    nameKey: 'demoVariants.panelUix',
    hintKey: 'demoVariants.panelUixHint',
  },
];

export function variantRoutePath(id: string): string {
  return `/variants/${id}`;
}

export function isVariant(id: string | undefined): boolean {
  return VARIANTS.some((variant) => variant.id === id);
}
