/**
 * Keeps the place an agent writes at on screen. A form grows question by
 * question and a grid row by row, so after a while the writing is below the
 * fold (or, on a phone, right of it) and nobody watches an agent where they
 * cannot see it. The follower scrolls the element's own scrollers, one axis at
 * a time, in one step to a calm resting place (a smooth scroll lags the
 * cursors drawn over it), rarely, and never within a few seconds of the
 * visitor's own scrolling.
 *
 * `followShift` is the pure part (where does the box sit against the visible
 * area); `createFollower` reads the page.
 */
import type { Rect } from '../../../types';

/** The part of the window the writing may use: room for the header above, the dock and the bottom bar below. */
export type FollowArea = {
  top: number;
  bottom: number;
  left: number;
  right: number;
};

export type FollowShift = { x: number; y: number };

/** Where a box that left the area comes to rest, as a share of the area's height. */
const REST = 0.32;
/** Room kept above a box taller than the area. */
const TALL_GAP = 24;

/**
 * How far to scroll (down and right are positive) so `box` is inside `area`:
 * nothing while it is, else enough to bring it to a calm place.
 */
export function followShift(box: Rect, area: FollowArea): FollowShift {
  const bottom = box.top + box.height;
  const right = box.left + box.width;
  const areaHeight = area.bottom - area.top;
  const areaWidth = area.right - area.left;
  let y = 0;
  if (areaHeight > 0 && (box.top < area.top || bottom > area.bottom)) {
    const tall = box.height > areaHeight * 0.7;
    y = Math.round(
      box.top - (area.top + (tall ? TALL_GAP : areaHeight * REST))
    );
  }
  let x = 0;
  if (areaWidth > 0 && (box.left < area.left || right > area.right)) {
    x =
      box.width > areaWidth
        ? Math.round(box.left - area.left)
        : Math.round(box.left + box.width / 2 - (area.left + areaWidth / 2));
  }
  return { x, y };
}

/** How long the page stays where the visitor scrolled it. */
export const VISITOR_SCROLL_HOLD_MS = 5_000;
/** A scroll that was just made is still on its way. */
export const FOLLOW_SETTLE_MS = 350;
const TOP_MARGIN = 96;
const BOTTOM_MARGIN = 190;
const BOTTOM_MARGIN_TOUCH = 240;
const SIDE_MARGIN = 12;

/** The nearest ancestor that scrolls along one axis. */
export function scrollAncestor(
  element: Element,
  axis: 'x' | 'y'
): HTMLElement | undefined {
  for (
    let node: HTMLElement | null = element.parentElement;
    node;
    node = node.parentElement
  ) {
    const style = getComputedStyle(node);
    const overflow = axis === 'y' ? style.overflowY : style.overflowX;
    const room =
      axis === 'y'
        ? node.scrollHeight > node.clientHeight + 1
        : node.scrollWidth > node.clientWidth + 1;
    if ((overflow === 'auto' || overflow === 'scroll') && room) return node;
  }
  return undefined;
}

export type FollowOptions = {
  /** Width at the left of the scroller that stays covered (a grid's sticky columns). */
  leftInset?: number;
};

export type Follower = {
  follow: (element: Element | undefined, options?: FollowOptions) => void;
  dispose: () => void;
};

function clipped(scroller: HTMLElement | undefined): DOMRect | undefined {
  return scroller?.getBoundingClientRect();
}

/** The follower of one adapter; `dispose` it at `finish`. */
export function createFollower(env: {
  touch: boolean;
  signal: AbortSignal;
}): Follower {
  const listening = new AbortController();
  let visitorScrolledAt = Number.NEGATIVE_INFINITY;
  let followedAt = Number.NEGATIVE_INFINITY;
  // Only the visitor's own wheel or finger counts: a script's scroll fires neither.
  const note = (event: Event) => {
    if (event.isTrusted) visitorScrolledAt = performance.now();
  };
  if (typeof window !== 'undefined') {
    for (const type of ['wheel', 'touchmove']) {
      window.addEventListener(type, note, {
        capture: true,
        passive: true,
        signal: listening.signal,
      });
    }
  }
  return {
    follow(element, options = {}) {
      if (!element || env.signal.aborted) return;
      const now = performance.now();
      if (now - visitorScrolledAt < VISITOR_SCROLL_HOLD_MS) return;
      if (now - followedAt < FOLLOW_SETTLE_MS) return;
      const box = element.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return;
      const scrollerY = scrollAncestor(element, 'y');
      const scrollerX = scrollAncestor(element, 'x');
      const frameY = clipped(scrollerY);
      const frameX = clipped(scrollerX);
      const area: FollowArea = {
        top: Math.max(TOP_MARGIN, frameY?.top ?? 0),
        bottom: Math.min(
          window.innerHeight -
            (env.touch ? BOTTOM_MARGIN_TOUCH : BOTTOM_MARGIN),
          frameY?.bottom ?? window.innerHeight
        ),
        left: Math.max(
          SIDE_MARGIN,
          (frameX?.left ?? 0) + (options.leftInset ?? 0)
        ),
        right: Math.min(
          window.innerWidth - SIDE_MARGIN,
          frameX?.right ?? window.innerWidth
        ),
      };
      const shift = followShift(box, area);
      if (shift.y === 0 && shift.x === 0) return;
      followedAt = now;
      if (shift.y !== 0 && scrollerY) {
        scrollerY.scrollBy({ top: shift.y, behavior: 'auto' });
      }
      if (shift.x !== 0 && scrollerX) {
        scrollerX.scrollBy({ left: shift.x, behavior: 'auto' });
      }
    },
    dispose() {
      listening.abort();
    },
  };
}
