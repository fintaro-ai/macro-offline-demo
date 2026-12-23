/**
 * The demo controls docked beside the live app (`DockedPanel`, panel.tsx):
 * where the column sits, how wide or high it may be, what it remembers and
 * how a look card applies to the preview. Pure functions and a little
 * storage, so the rules are tested without a page (`dock.test.ts`).
 *
 * On a mouse device wide enough the column sits on the right and the app
 * narrows to the room left of it. Narrower windows and touch devices get a
 * bottom sheet instead: the app keeps its width and gives up height, so
 * nothing is squeezed sideways.
 */
import { z } from 'zod';
import type { DemoFocusMode } from '../focus/mode';
import type { GalleryBrand, GalleryCard, GalleryTheme } from '../gallery/cards';
import { DEMO_STORAGE_PREFIX } from '../store/meta';
import type { DemoLogoVariant } from '../studio/engine/logo-request';

export type DockPlacement = 'side' | 'bottom';

/** The narrowest and widest column, in px. */
export const DOCK_MIN_WIDTH = 320;
export const DOCK_MAX_WIDTH = 720;
/** The width of the app that must stay beside the column, in px. */
export const DOCK_APP_MIN_WIDTH = 720;
export const DOCK_DEFAULT_WIDTH = 416;
/** Arrow keys on the handle move this far; Shift moves the large step. */
export const DOCK_KEY_STEP = 24;
export const DOCK_KEY_STEP_LARGE = 96;

/** Windows narrower than this get the bottom sheet, wide ones the column. */
export const DOCK_SIDE_MIN_VIEWPORT = 1100;

/** The sheet's height as a share of the window. */
export const DOCK_MIN_HEIGHT_RATIO = 0.3;
export const DOCK_MAX_HEIGHT_RATIO = 0.75;
export const DOCK_DEFAULT_HEIGHT_RATIO = 0.5;

export type Viewport = { width: number; height: number };

/** Where the dock sits for this device and window. */
export function dockPlacement(input: {
  touch: boolean;
  viewportWidth: number;
}): DockPlacement {
  return input.touch || input.viewportWidth < DOCK_SIDE_MIN_VIEWPORT
    ? 'bottom'
    : 'side';
}

function round(value: number): number {
  return Math.round(value);
}

/** The widest the column may be so the app keeps its room. */
export function dockMaxWidth(viewportWidth: number): number {
  return Math.max(
    DOCK_MIN_WIDTH,
    Math.min(DOCK_MAX_WIDTH, viewportWidth - DOCK_APP_MIN_WIDTH)
  );
}

export function clampDockWidth(width: number, viewportWidth: number): number {
  if (!Number.isFinite(width)) return DOCK_DEFAULT_WIDTH;
  return round(
    Math.min(dockMaxWidth(viewportWidth), Math.max(DOCK_MIN_WIDTH, width))
  );
}

export function dockMinHeight(viewportHeight: number): number {
  return round(viewportHeight * DOCK_MIN_HEIGHT_RATIO);
}

export function dockMaxHeight(viewportHeight: number): number {
  return round(viewportHeight * DOCK_MAX_HEIGHT_RATIO);
}

export function defaultDockHeight(viewportHeight: number): number {
  return round(viewportHeight * DOCK_DEFAULT_HEIGHT_RATIO);
}

export function clampDockHeight(
  height: number,
  viewportHeight: number
): number {
  if (!Number.isFinite(height)) return defaultDockHeight(viewportHeight);
  return Math.min(
    dockMaxHeight(viewportHeight),
    Math.max(dockMinHeight(viewportHeight), round(height))
  );
}

/** A key on the handle: the new size, or undefined when the key is not its. */
export function dockKeyResize(input: {
  key: string;
  shift: boolean;
  placement: DockPlacement;
  size: number;
  min: number;
  max: number;
  fallback: number;
}): number | undefined {
  const step = input.shift ? DOCK_KEY_STEP_LARGE : DOCK_KEY_STEP;
  // The column grows leftwards and the sheet upwards: the arrow that moves
  // the edge away from the app's side makes the dock bigger.
  const grow = input.placement === 'side' ? 'ArrowLeft' : 'ArrowUp';
  const shrink = input.placement === 'side' ? 'ArrowRight' : 'ArrowDown';
  let next: number | undefined;
  if (input.key === grow) next = input.size + step;
  else if (input.key === shrink) next = input.size - step;
  else if (input.key === 'Home') next = input.min;
  else if (input.key === 'End') next = input.max;
  else if (input.key === 'Enter') next = input.fallback;
  if (next === undefined) return undefined;
  return Math.min(input.max, Math.max(input.min, round(next)));
}

/** The size a drag to `pointer` gives: the distance from the window's edge. */
export function dockDragSize(input: {
  placement: DockPlacement;
  pointer: number;
  viewport: Viewport;
}): number {
  return input.placement === 'side'
    ? input.viewport.width - input.pointer
    : input.viewport.height - input.pointer;
}

/* ---- remembered size ---------------------------------------------------- */

export const DOCK_STORAGE_KEY = `${DEMO_STORAGE_PREFIX}dock`;

const sizeSchema = z.object({
  width: z.number().finite().optional().catch(undefined),
  height: z.number().finite().optional().catch(undefined),
});

export type DockSize = { width?: number; height?: number };

/** What the viewer set last; a per-viewer convenience, read defensively. */
export function readDockSize(): DockSize {
  try {
    const raw = localStorage.getItem(DOCK_STORAGE_KEY);
    if (!raw) return {};
    const parsed = sizeSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

export function writeDockSize(patch: DockSize): void {
  try {
    localStorage.setItem(
      DOCK_STORAGE_KEY,
      JSON.stringify({ ...readDockSize(), ...patch })
    );
  } catch {
    // Without storage the dock opens at its default size next time.
  }
}

/* ---- surviving the soft reload ------------------------------------------ */

export const DOCK_RESTORE_KEY = `${DEMO_STORAGE_PREFIX}dock-restore`;

/** How long a record waits for the reloaded page to pick it up. */
export const DOCK_RESTORE_MS = 60_000;

export type DockTab = 'overview' | 'options';

/**
 * What a look that reloads the page carries over: the dock itself, the tab,
 * how far the list had scrolled and which card was applied.
 */
export type DockRestore = {
  at: number;
  tab: DockTab;
  scroll: number;
  active?: string;
};

const restoreSchema = z.object({
  at: z.number().finite(),
  tab: z.enum(['overview', 'options']).catch('overview'),
  scroll: z.number().finite().catch(0),
  active: z.string().optional().catch(undefined),
  tabId: z.string().catch(''),
});

const TAB_NAME_PREFIX = 'macro-demo-tab:';

/**
 * A name for this tab that survives its reloads (`window.name` does), so a
 * record is only picked up by the tab that wrote it. Empty when the tab
 * already has a name of someone else's.
 */
function tabId(): string {
  try {
    if (window.name.startsWith(TAB_NAME_PREFIX)) return window.name;
    if (window.name !== '') return '';
    window.name = `${TAB_NAME_PREFIX}${crypto.randomUUID()}`;
    return window.name;
  } catch {
    return '';
  }
}

/**
 * Kept in localStorage: a look that switches the world wipes sessionStorage
 * on the way (`applyPendingWipe`), but keeps the demo's own keys. The tab id
 * keeps another tab from docking.
 */
export function writeDockRestore(restore: DockRestore): void {
  try {
    localStorage.setItem(
      DOCK_RESTORE_KEY,
      JSON.stringify({ ...restore, tabId: tabId() })
    );
  } catch {
    // The reloaded page opens without the dock.
  }
}

/** The record a recent soft reload left, without removing it. */
export function readDockRestore(
  now: number = Date.now()
): DockRestore | undefined {
  try {
    const raw = localStorage.getItem(DOCK_RESTORE_KEY);
    if (!raw) return undefined;
    const parsed = restoreSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return undefined;
    if (parsed.data.tabId !== tabId()) return undefined;
    const age = now - parsed.data.at;
    if (age < 0 || age > DOCK_RESTORE_MS) return undefined;
    const { tabId: _tab, ...restore } = parsed.data;
    return restore;
  } catch {
    return undefined;
  }
}

/**
 * The same record in memory, for the moves that remount the controls (the
 * dialog becoming the column or the sheet, and the other way round) and for
 * the page after a soft reload: the new surface takes it once and opens on
 * the same tab, scrolled to the same place.
 */
let handoff: DockRestore | undefined;

export function setDockHandoff(restore: DockRestore | undefined): void {
  handoff = restore;
}

export function takeDockHandoff(): DockRestore | undefined {
  const taken = handoff;
  handoff = undefined;
  return taken;
}

export function clearDockRestore(): void {
  try {
    localStorage.removeItem(DOCK_RESTORE_KEY);
  } catch {
    // Nothing stored, nothing to clear.
  }
}

/* ---- which look is on screen, and how another one applies --------------- */

/** What the preview shows right now, in the gallery's own terms. */
export type LookState = {
  ui: string;
  brand: GalleryBrand | undefined;
  theme: GalleryTheme;
  logo: DemoLogoVariant;
  focus: DemoFocusMode;
  /** The id of the world pack this page booted with. */
  world: string;
  /** Whether the workspace theme covers Macro's interface. */
  shell: boolean;
};

/** How a click on a look card reaches the preview. */
export type LookApply = 'active' | 'live' | 'reload';

/**
 * Whether the card is what the preview shows: the same interface, brand and
 * colour mode, and, where the card is about them, the logo header and the
 * start. An onboarding card is never the page already on screen, and no card
 * is while the workspace theme is on: a card shows the look without it.
 */
export function lookIsActive(card: GalleryCard, state: LookState): boolean {
  if (state.shell || card.start !== 'signed-in') return false;
  if (card.ui !== state.ui) return false;
  if (card.brand !== state.brand) return false;
  if (card.theme !== state.theme) return false;
  if (card.focus !== state.focus) return false;
  if (card.logo !== undefined && card.logo !== state.logo) return false;
  return true;
}

/**
 * How a look applies. Only the brand and the colour mode switch in place:
 * the interface (kit or Macro), the start, the focus mode, the logo header
 * and the workspace theme are read at boot, and another world pack needs
 * another cast of people, so those reload the page. `worldOf` names the pack
 * a brand opens.
 */
export function lookApplyMode(
  card: GalleryCard,
  state: LookState,
  worldOf: (brand: GalleryBrand) => string
): LookApply {
  if (lookIsActive(card, state)) return 'active';
  if (state.shell || card.ui !== state.ui) return 'reload';
  if (card.start !== 'signed-in' || card.focus !== state.focus) return 'reload';
  if (card.logo !== undefined && card.logo !== state.logo) return 'reload';
  // A kit lays out its own frame and reads its brand at boot too.
  if (card.ui !== 'macro') return 'reload';
  if (state.brand === undefined) return 'reload';
  if (worldOf(card.brand) !== state.world) return 'reload';
  return 'live';
}
