/**
 * Werkbank's dock rules, pure: how big its icons are for the page's width,
 * which modules fit and which wait in the "more" tray, and how far the
 * pointer's magnification scales each icon. The magnification is a scale
 * (`transform: scale`) of the icon alone, never a filter and never a change
 * of the layout.
 */

/** Space between two dock slots, in pixels. */
export const DOCK_GAP = 10;
/** Padding inside the dock's shelf, left and right. */
export const DOCK_PAD = 14;
/** The divider between the modules and the windows put away. */
export const DOCK_DIVIDER = 19;
/** The page's margin on each side of the dock. */
export const DOCK_MARGIN = 20;
export const DOCK_MIN_SIZE = 34;
/** The smallest icon under a coarse pointer (a touch target). */
export const DOCK_TOUCH_SIZE = 44;
export const DOCK_MAX_SIZE = 52;
/** The icon size steps the dock tries, largest first. */
const SIZE_STEP = 2;

/** The largest scale of an icon, with the pointer right over it. */
export const MAGNIFY_MAX = 1.34;
/** The distance in pixels at which the magnification has faded away. */
export const MAGNIFY_RADIUS = 84;

export type DockLayout = {
  /** The icon's side, in pixels. */
  size: number;
  /** How many modules the shelf holds; the rest go to the tray. */
  capacity: number;
};

/** The shelf's width for `slots` slots of `size` plus the divider. */
export function dockWidth(slots: number, size: number): number {
  if (slots <= 0) return 2 * DOCK_PAD;
  return 2 * DOCK_PAD + slots * size + (slots - 1) * DOCK_GAP + DOCK_DIVIDER;
}

/**
 * The icon size and how many modules fit on a page `width` wide. The
 * shelf holds the modules, the windows put away (`minimized`) and the stack
 * of all windows. It takes the largest size at which every module fits;
 * when none does, the smallest size and as many as fit beside the tray's
 * button.
 */
export function dockLayout(
  width: number,
  modules: number,
  minimized: number,
  minSize: number = DOCK_MIN_SIZE
): DockLayout {
  const room = width - 2 * DOCK_MARGIN;
  const fixed = minimized + 1;
  for (let size = DOCK_MAX_SIZE; size >= minSize; size -= SIZE_STEP) {
    if (dockWidth(modules + fixed, size) <= room) {
      return { size, capacity: modules };
    }
  }
  let capacity = 0;
  while (
    capacity < modules &&
    dockWidth(capacity + 1 + 1 + fixed, minSize) <= room
  ) {
    capacity += 1;
  }
  return { size: minSize, capacity: Math.max(1, capacity) };
}

/** The modules on the shelf, and those in the tray. */
export function dockSplit(
  ids: readonly string[],
  capacity: number
): { shown: string[]; more: string[] } {
  if (ids.length <= capacity) return { shown: [...ids], more: [] };
  return { shown: ids.slice(0, capacity), more: ids.slice(capacity) };
}

/**
 * The scale of an icon `distance` pixels from the pointer: the largest right
 * under it, falling off as a cosine to 1 at the radius.
 */
export function magnifyScale(
  distance: number,
  max: number = MAGNIFY_MAX,
  radius: number = MAGNIFY_RADIUS
): number {
  const far = Math.abs(distance);
  if (far >= radius) return 1;
  return 1 + (max - 1) * (0.5 + 0.5 * Math.cos((Math.PI * far) / radius));
}

/** Every icon's scale for a pointer at `pointerX` (1 for all without one). */
export function dockScales(
  centers: readonly number[],
  pointerX: number | undefined
): number[] {
  if (pointerX === undefined) return centers.map(() => 1);
  return centers.map((center) => magnifyScale(center - pointerX));
}
