/**
 * Lotse's catalog: its one own view, and its look where no brand is applied
 * (or followed). Every launcher entry that is not one of its own views is a
 * Macro module, shown in the live frame.
 */
import type { TranslationKey } from '@app/lib/i18n';
import type { KitOwnLook } from '../kit/brand';
import type { GlyphName } from './icons';

/** One of the kit's own views, drawn over Macro's API. */
export type LotseView = {
  /** Never a Macro module id: it starts with the kit's id. */
  id: string;
  nameKey: TranslationKey;
  icon: GlyphName;
};

/** The id of the Today board, the kit's one own view. */
export const TODAY_VIEW_ID = 'lotse-today';

export const NATIVE_VIEWS: readonly LotseView[] = [
  { id: TODAY_VIEW_ID, nameKey: 'demoVariants.lotseToday', icon: 'today' },
];

/** The kit's own view `id`, if it is one. */
export function nativeView(id: string): LotseView | undefined {
  return NATIVE_VIEWS.find((view) => view.id === id);
}

/** Whether `id` is a Macro module (lives in the frame). */
export function isLive(id: string): boolean {
  return nativeView(id) === undefined;
}

/**
 * The kit's own accent and radius, as `--kit-*` tokens on its root and in
 * the frame (`kitBrandTokens`). A soft teal on cool graphite; an applied
 * Branding Studio kit lends its accent and fonts instead.
 */
export const OWN_LOOK: KitOwnLook = {
  accent: '#2a7f84',
  onAccent: '#ffffff',
  radius: 12,
};
