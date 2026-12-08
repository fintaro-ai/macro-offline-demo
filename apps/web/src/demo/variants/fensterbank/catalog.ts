/**
 * Fensterbank's catalog: which Macro modules sit where on its desk, and its
 * look where no brand is applied (or followed). Every launcher entry is a
 * Macro module shown in the live frame; the kit has no views of its own.
 */
import type { KitOwnLook } from '../kit/brand';

/** Every entry lives in the frame. The kit draws no views of its own. */
export function isLive(): boolean {
  return true;
}

/** The modules pinned to the taskbar until the person changes them. */
export const DEFAULT_PINNED: readonly string[] = [
  'home',
  'mail',
  'channels',
  'calendar',
  'tasks',
  'documents',
  'companies',
  'agents',
];

/** The taskbar holds this many pinned modules. */
export const MAX_PINNED = 8;

/** The start menu lists this many recently opened modules. */
export const MAX_RECENT = 5;

/**
 * The modules the plain desktop offers as shortcut tiles, in order; a module
 * the frame does not list is skipped.
 */
export const DESKTOP_TILE_IDS: readonly string[] = [
  'mail',
  'channels',
  'calendar',
  'tasks',
  'documents',
  'agents',
  'companies',
  'contracts',
];

/** How many shortcut tiles the desktop shows at most. */
export const MAX_TILES = 8;

/**
 * The kit's own accent and radius, as `--kit-*` tokens on its root and in
 * the frame (`kitBrandTokens`): one warm accent on a neutral blue-grey. An
 * applied Branding Studio kit lends its accent and fonts instead.
 */
export const OWN_LOOK: KitOwnLook = {
  accent: '#e0902f',
  onAccent: '#1c1404',
  radius: 10,
};
