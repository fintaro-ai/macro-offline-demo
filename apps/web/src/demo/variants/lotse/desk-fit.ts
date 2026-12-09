/**
 * Whether the desk is wide enough for windows in halves. The window layer
 * allows halves from a page width of `HALVES_DRAG_MIN_WIDTH`, but the
 * launcher and an open pilot panel take their share of the page, so what
 * decides is the desk itself: two windows side by side need `HALF_MIN_WIDTH`
 * each. Pure; the shell passes the page's and the desk's measured widths.
 */
import {
  HALVES_DRAG_MIN_WIDTH,
  MIN_WIDTH,
  SNAP_GAP,
} from '../kit/float/geometry';

/** The narrowest desk that holds two windows of the layer's least width. */
export const DESK_HALVES_MIN_WIDTH = MIN_WIDTH * 2 + SNAP_GAP;

/**
 * Whether windows may take halves: the page is wide enough for the window
 * layer to allow it, and the desk measured (not the page) holds two halves.
 * An unmeasured desk (width 0) holds none.
 */
export function canHalves(pageWidth: number, deskWidth: number): boolean {
  return (
    pageWidth >= HALVES_DRAG_MIN_WIDTH && deskWidth >= DESK_HALVES_MIN_WIDTH
  );
}
