/**
 * UIX's catalog: its own views, and its look where no brand is applied
 * (or followed). Every launcher entry that is not one of its own views is a
 * Macro module, shown in the live frame.
 */
import type { TranslationKey } from '@app/lib/i18n';
import type { KitOwnLook } from '../kit/brand';
import type { GlyphName } from './icons';

/** One of the kit's own views, drawn over Macro's API. */
export type UixView = {
  /** Never a Macro module id: it starts with the kit's id. */
  id: string;
  nameKey: TranslationKey;
  icon: GlyphName;
};

export const NATIVE_VIEWS: readonly UixView[] = [
  { id: 'uix-today', nameKey: 'demoVariants.uixToday', icon: 'today' },
];

/** The kit's own view `id`, if it is one. */
export function nativeView(id: string): UixView | undefined {
  return NATIVE_VIEWS.find((view) => view.id === id);
}

/** Whether `id` is a Macro module (lives in the frame). */
export function isLive(id: string): boolean {
  return nativeView(id) === undefined;
}

/**
 * The kit's own accent and radius, as `--kit-*` tokens on its root and in
 * the frame (`kitBrandTokens`). UIX has no colour of its own: under
 * Original Macro the accent is Macro's theme accent; an applied Branding
 * Studio kit lends its accent and fonts instead.
 */
export const OWN_LOOK: KitOwnLook = {
  accent: 'var(--color-accent)',
  onAccent: 'var(--color-accent-contrast)',
  radius: 12,
};
