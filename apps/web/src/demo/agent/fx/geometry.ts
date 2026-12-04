/**
 * Where the live agent's effects go on screen: the spotlight's cut-out around
 * the element the agent works on, the verb label beside it, and the side of
 * the window the caption bar takes. Pure: boxes in, boxes out, so the layout
 * is tested without a DOM.
 */

export type Size = { width: number; height: number };

export type Box = Size & { left: number; top: number };

/** The room the cut-out leaves around its element. */
const CUTOUT_PADDING = 6;
/** A cut-out is never smaller than this, so an icon button still reads. */
const CUTOUT_MIN = 40;
/** The cut-out keeps this far from the window's edge, so its frame shows. */
const CUTOUT_EDGE = 4;
const CUTOUT_RADIUS = 12;

const LABEL_GAP = 8;
const WINDOW_EDGE = 8;

export function right(box: Box): number {
  return box.left + box.width;
}

export function bottom(box: Box): number {
  return box.top + box.height;
}

/** The area two boxes share; 0 when they do not touch. */
export function overlapArea(first: Box, second: Box): number {
  const width =
    Math.min(right(first), right(second)) - Math.max(first.left, second.left);
  const height =
    Math.min(bottom(first), bottom(second)) - Math.max(first.top, second.top);
  if (width <= 0 || height <= 0) return 0;
  return width * height;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), Math.max(low, high));
}

/** Two boxes that differ by less than a pixel draw the same. */
export function sameBox(first: Box, second: Box): boolean {
  return (
    Math.abs(first.left - second.left) < 0.5 &&
    Math.abs(first.top - second.top) < 0.5 &&
    Math.abs(first.width - second.width) < 0.5 &&
    Math.abs(first.height - second.height) < 0.5
  );
}

/**
 * The spotlight's cut-out: the element's box with room around it, grown to a
 * minimum size around its centre and kept inside the window. The part of an
 * element outside the window is left out.
 */
export function cutoutBox(
  target: Box,
  viewport: Size
): Box & { radius: number } {
  const width = Math.max(target.width + CUTOUT_PADDING * 2, CUTOUT_MIN);
  const height = Math.max(target.height + CUTOUT_PADDING * 2, CUTOUT_MIN);
  const centreX = target.left + target.width / 2;
  const centreY = target.top + target.height / 2;

  const left = Math.max(centreX - width / 2, CUTOUT_EDGE);
  const top = Math.max(centreY - height / 2, CUTOUT_EDGE);
  const rightEdge = Math.min(centreX + width / 2, viewport.width - CUTOUT_EDGE);
  const bottomEdge = Math.min(
    centreY + height / 2,
    viewport.height - CUTOUT_EDGE
  );

  const box = {
    left,
    top,
    width: Math.max(rightEdge - left, 0),
    height: Math.max(bottomEdge - top, 0),
  };
  const radius = Math.min(CUTOUT_RADIUS, box.width / 2, box.height / 2);
  return { ...box, radius };
}

/**
 * Whether the element fills so much of the window that dimming the rest says
 * nothing: the spotlight then only frames it.
 */
export function fillsWindow(target: Box, viewport: Size): boolean {
  const visible = overlapArea(target, { left: 0, top: 0, ...viewport });
  return visible > viewport.width * viewport.height * 0.5;
}

export type LabelSide = 'above' | 'below' | 'after' | 'before' | 'inside';

export type LabelPlacement = { left: number; top: number; side: LabelSide };

/**
 * Where the verb label goes: outside the cut-out, in the window, and clear of
 * what must stay readable (the cursor's name tag, the bubble). Above the
 * cut-out's leading edge first, then below it, then beside it; when no place
 * is free, the one that covers least. A cut-out that leaves no room around
 * it carries the label inside its top edge.
 */
export function labelPlacement(
  cutout: Box,
  label: Size,
  viewport: Size,
  avoid: readonly Box[]
): LabelPlacement {
  const middle = cutout.top + cutout.height / 2 - label.height / 2;
  const options: LabelPlacement[] = [
    {
      side: 'above',
      left: cutout.left,
      top: cutout.top - LABEL_GAP - label.height,
    },
    { side: 'below', left: cutout.left, top: bottom(cutout) + LABEL_GAP },
    { side: 'after', left: right(cutout) + LABEL_GAP, top: middle },
    {
      side: 'before',
      left: cutout.left - LABEL_GAP - label.width,
      top: middle,
    },
  ];

  const inWindow = (place: LabelPlacement) =>
    place.left >= WINDOW_EDGE &&
    place.top >= WINDOW_EDGE &&
    place.left + label.width <= viewport.width - WINDOW_EDGE &&
    place.top + label.height <= viewport.height - WINDOW_EDGE;

  // A label above or below may slide along the edge to stay in the window.
  const slid = options.map((place) => {
    if (place.side !== 'above' && place.side !== 'below') return place;
    const left = clamp(
      place.left,
      WINDOW_EDGE,
      viewport.width - WINDOW_EDGE - label.width
    );
    return { ...place, left };
  });
  const fitting = slid.filter(inWindow);

  if (fitting.length === 0) {
    return {
      side: 'inside',
      left: clamp(
        cutout.left + LABEL_GAP,
        WINDOW_EDGE,
        viewport.width - WINDOW_EDGE - label.width
      ),
      top: clamp(
        cutout.top + LABEL_GAP,
        WINDOW_EDGE,
        viewport.height - WINDOW_EDGE - label.height
      ),
    };
  }

  const covered = (place: LabelPlacement) => {
    const box = { left: place.left, top: place.top, ...label };
    return avoid.reduce((sum, other) => sum + overlapArea(box, other), 0);
  };

  let best = fitting[0] ?? slid[0];
  let least = Number.POSITIVE_INFINITY;
  for (const place of fitting) {
    const area = covered(place);
    if (area < least) {
      best = place;
      least = area;
    }
  }
  return best ?? { side: 'inside', left: cutout.left, top: cutout.top };
}

export type CaptionSide = 'top' | 'bottom';

/** Where the caption bar is at home: under the action, beside the controls. */
export const CAPTION_HOME: CaptionSide = 'bottom';

/** How much of `zone` the boxes lie under. */
export function coveredArea(zone: Box, boxes: readonly Box[]): number {
  return boxes.reduce((sum, box) => sum + overlapArea(zone, box), 0);
}

/**
 * The side of the window the caption bar takes. It leaves its side at once
 * when it would cover what the agent works on (the cut-out, the bubble, the
 * cursor) and the other side covers less. It returns home only when
 * `homeSettled` says home has been free for a while: a bar that jumped at
 * every step would be harder to read than one that stays away a little
 * longer.
 */
export function captionSide(
  current: CaptionSide,
  zones: Record<CaptionSide, Box>,
  avoid: readonly Box[],
  homeSettled: boolean
): CaptionSide {
  const other: CaptionSide = current === 'top' ? 'bottom' : 'top';
  const here = coveredArea(zones[current], avoid);
  if (here > 0) {
    return coveredArea(zones[other], avoid) < here ? other : current;
  }
  return homeSettled ? CAPTION_HOME : current;
}

/** The box of the caption bar on each side, for `captionSide`. */
export function captionZones(
  bar: Size,
  viewport: Size,
  insets: { top: number; bottom: number }
): Record<CaptionSide, Box> {
  const left = (viewport.width - bar.width) / 2;
  return {
    top: { left, top: insets.top, ...bar },
    bottom: {
      left,
      top: viewport.height - insets.bottom - bar.height,
      ...bar,
    },
  };
}
