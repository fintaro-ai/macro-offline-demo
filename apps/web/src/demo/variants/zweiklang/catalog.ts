/**
 * Zweiklang's catalog: its own views, and its look where no brand is applied
 * (or followed). Every launcher entry that is not one of its own views is a
 * Macro module, shown in the live frame.
 */
import { type TranslationKey, t } from '@app/lib/i18n';
import type { KitOwnLook } from '../kit/brand';
import { moduleMeta } from '../kit/launcher';
import type { GlyphName } from './icons';

/** One of the kit's own views, drawn over Macro's API. */
export type ZweiklangView = {
  /** Never a Macro module id: it starts with the kit's id. */
  id: string;
  nameKey: TranslationKey;
  icon: GlyphName;
};

export const TODAY_VIEW = 'zweiklang-today';
export const NOTES_VIEW = 'zweiklang-notes';
export const ACTIVITY_VIEW = 'zweiklang-activity';

export const NATIVE_VIEWS: readonly ZweiklangView[] = [
  { id: TODAY_VIEW, nameKey: 'demoVariants.zweiklangToday', icon: 'today' },
  { id: NOTES_VIEW, nameKey: 'demoVariants.zweiklangNotes', icon: 'notes' },
  {
    id: ACTIVITY_VIEW,
    nameKey: 'demoVariants.zweiklangActivity',
    icon: 'activity',
  },
];

/** The kit's own view `id`, if it is one. */
export function nativeView(id: string): ZweiklangView | undefined {
  return NATIVE_VIEWS.find((view) => view.id === id);
}

/** Whether `id` is a Macro module (lives in the frame). */
export function isLive(id: string): boolean {
  return nativeView(id) === undefined;
}

/** A tab's name: the kit's own view's, or Macro's name of the module. */
export function entryLabel(id: string): string {
  const view = nativeView(id);
  return view ? t(view.nameKey) : moduleMeta(id).label();
}

/**
 * The kit's own accent and radius, as `--kit-*` tokens on its root and in
 * the frame (`kitBrandTokens`). An applied Branding Studio kit lends its
 * accent and fonts instead.
 */
export const OWN_LOOK: KitOwnLook = {
  accent: '#5b9fb8',
  onAccent: '#0f1418',
  radius: 10,
};
