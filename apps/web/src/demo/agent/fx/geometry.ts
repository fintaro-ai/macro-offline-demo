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

/** A point in window coordinates: the cursor, the caret. */
export type Point = { x: number; y: number };

/**
 * A highlight never marks more than this share of the window's area or this
 * share of its height: what is larger (a pane, a column, an editor) gets the
 * small ring at the cursor instead. Width alone says nothing: a list row or
 * a phone's field spans the window and is still one thing.
 */
const MARK_MAX_AREA = 0.12;
const MARK_MAX_HEIGHT = 0.4;
/** The ring that stands in for a target too large to frame. */
export const FOCUS_RING = 36;

/** The part of `box` inside the window; undefined when none is. */
export function visiblePart(box: Box, viewport: Size): Box | undefined {
  const left = Math.max(box.left, 0);
  const top = Math.max(box.top, 0);
  const width = Math.min(right(box), viewport.width) - left;
  const height = Math.min(bottom(box), viewport.height) - top;
  if (width <= 0 || height <= 0) return undefined;
  return { left, top, width, height };
}

/**
 * Whether framing `box` would mark too much of the window to say what the
 * agent works on. Only the part inside the window counts.
 */
export function oversized(box: Box, viewport: Size): boolean {
  const shown = visiblePart(box, viewport);
  if (!shown) return false;
  return (
    shown.width * shown.height >
      viewport.width * viewport.height * MARK_MAX_AREA ||
    shown.height > viewport.height * MARK_MAX_HEIGHT
  );
}

/** What a highlight marks: the target's box, or a ring where the work is. */
export type FocusMark = Box & { ring: boolean };

/**
 * What the spotlight or the pulse marks for a target: its box while that is
 * small enough to say something, else a small ring at `anchor` (the cursor
 * resting on it, the caret) when that lies on the target, or at the middle
 * of its visible part. Undefined when nothing of it is in the window.
 */
export function focusMark(
  target: Box,
  viewport: Size,
  anchor?: Point
): FocusMark | undefined {
  const shown = visiblePart(target, viewport);
  if (!shown) return undefined;
  if (!oversized(target, viewport)) return { ...target, ring: false };

  const onTarget =
    anchor !== undefined &&
    anchor.x >= shown.left &&
    anchor.x <= right(shown) &&
    anchor.y >= shown.top &&
    anchor.y <= bottom(shown);
  const centre = onTarget
    ? anchor
    : { x: shown.left + shown.width / 2, y: shown.top + shown.height / 2 };
  return {
    left: centre.x - FOCUS_RING / 2,
    top: centre.y - FOCUS_RING / 2,
    width: FOCUS_RING,
    height: FOCUS_RING,
    ring: true,
  };
}

/**
 * The spotlight's cut-out: the element's box with room around it, grown to a
 * minimum size around its centre and kept inside the window. The part of an
 * element outside the window is left out. A ring (`focusMark`) is a circle.
 */
export function cutoutBox(
  target: Box,
  viewport: Size,
  ring = false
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
  const corner = ring ? Number.POSITIVE_INFINITY : CUTOUT_RADIUS;
  const radius = Math.min(corner, box.width / 2, box.height / 2);
  return { ...box, radius };
}

/**
 * The spotlight's cut-out for a target, from `focusMark`: around the target
 * when it is small enough, a circle at the anchor when it is not.
 */
export function focusCutout(
  target: Box,
  viewport: Size,
  anchor?: Point
): (Box & { radius: number; ring: boolean }) | undefined {
  const mark = focusMark(target, viewport, anchor);
  if (!mark) return undefined;
  return { ...cutoutBox(mark, viewport, mark.ring), ring: mark.ring };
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

/** The room a callout keeps from what it explains. */
const CALLOUT_GAP = 10;

export type CalloutSide = 'below' | 'after' | 'above' | 'before';

export type CalloutPlacement = { left: number; top: number; side: CalloutSide };

/**
 * Where the callout bubble goes: next to the cut-out, in the window, never
 * over it. Below first, then above, after and before; of the places that
 * fit, the one that covers least of what must stay readable (the verb
 * label, the cursor and its name tag, the bubble). A bubble beside the
 * target lines up with its top edge, one above or below it with its leading
 * edge, sliding along it to stay in the window. `blocked` is what it may
 * never lie on, like the target: the caption bar, the agent's controls and
 * the phone's dock. Undefined when no side has room: the callout then stays
 * away rather than covering the target or them.
 */
export function calloutPlacement(
  cutout: Box,
  callout: Size,
  viewport: Size,
  avoid: readonly Box[],
  blocked: readonly Box[] = []
): CalloutPlacement | undefined {
  const along = (left: number) =>
    clamp(left, WINDOW_EDGE, viewport.width - WINDOW_EDGE - callout.width);
  const beside = (top: number) =>
    clamp(top, WINDOW_EDGE, viewport.height - WINDOW_EDGE - callout.height);
  const options: CalloutPlacement[] = [
    {
      side: 'below',
      left: along(cutout.left),
      top: bottom(cutout) + CALLOUT_GAP,
    },
    {
      side: 'above',
      left: along(cutout.left),
      top: cutout.top - CALLOUT_GAP - callout.height,
    },
    {
      side: 'after',
      left: right(cutout) + CALLOUT_GAP,
      top: beside(cutout.top),
    },
    {
      side: 'before',
      left: cutout.left - CALLOUT_GAP - callout.width,
      top: beside(cutout.top),
    },
  ];

  const fits = (place: CalloutPlacement) => {
    const box = { left: place.left, top: place.top, ...callout };
    return (
      place.left >= WINDOW_EDGE &&
      place.top >= WINDOW_EDGE &&
      right(box) <= viewport.width - WINDOW_EDGE &&
      bottom(box) <= viewport.height - WINDOW_EDGE &&
      overlapArea(box, cutout) === 0 &&
      coveredArea(box, blocked) === 0
    );
  };

  let best: CalloutPlacement | undefined;
  let least = Number.POSITIVE_INFINITY;
  for (const place of options.filter(fits)) {
    const area = coveredArea(
      { left: place.left, top: place.top, ...callout },
      avoid
    );
    if (area < least) {
      best = place;
      least = area;
    }
  }
  return best;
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

/** Something on the page the finished run's bar may cover only at a price. */
export type Obstacle = {
  box: Box;
  /**
   * What a covered pixel of it costs: `KEEP_CLEAR` for what must stay usable
   * (the control the run worked on, a composer, a primary action), 1 for any
   * other control.
   */
  weight: number;
};

/** The weight of what the bar must not cover while the other side is free of it. */
export const KEEP_CLEAR = 10_000;

/** What the boxes cover of the obstacles, each covered pixel at its weight. */
export function obstruction(
  boxes: readonly Box[],
  obstacles: readonly Obstacle[]
): number {
  let cost = 0;
  for (const box of boxes) {
    for (const obstacle of obstacles) {
      cost += overlapArea(box, obstacle.box) * obstacle.weight;
    }
  }
  return cost;
}

/**
 * The side of the window a finished run docks at: its bar and, while it is
 * open, the summary beside it. Home is the bottom edge, and the dock stays
 * there whatever ordinary controls it covers. It leaves only while something
 * that must stay usable lies under it there (the run's last control, a
 * composer, a primary action): then it takes the side that covers less,
 * where every other control counts too, and returns as soon as the bottom
 * is free again.
 */
export function dockSide(
  current: CaptionSide,
  zones: Record<CaptionSide, readonly Box[]>,
  obstacles: readonly Obstacle[]
): CaptionSide {
  const needed = obstacles.filter((entry) => entry.weight >= KEEP_CLEAR);
  if (obstruction(zones[CAPTION_HOME], needed) === 0) return CAPTION_HOME;

  const other: CaptionSide = current === 'top' ? 'bottom' : 'top';
  const here = obstruction(zones[current], obstacles);
  return obstruction(zones[other], obstacles) < here ? other : current;
}

/**
 * Where the finished run's bar and summary lie on each side: the bar at the
 * window's edge (inside `insets`), the summary between it and the page,
 * both centred. Without a summary only the bar counts.
 */
export function dockZones(
  bar: Size,
  summary: Size | undefined,
  viewport: Size,
  insets: { top: number; bottom: number },
  gap: number
): Record<CaptionSide, Box[]> {
  // Only the size is read: a measured box may come with a place of its own.
  const centred = (size: Size, top: number): Box => ({
    left: (viewport.width - size.width) / 2,
    top,
    width: size.width,
    height: size.height,
  });
  const barTop = insets.top;
  const barBottom = viewport.height - insets.bottom - bar.height;

  const top = [centred(bar, barTop)];
  const bottom = [centred(bar, barBottom)];
  if (summary) {
    top.push(centred(summary, barTop + bar.height + gap));
    bottom.push(centred(summary, barBottom - gap - summary.height));
  }
  return { top, bottom };
}
