/**
 * What the presence layer decides without a page: the colours agents wear,
 * which line a chip says, and where the control dock sits so that it covers
 * neither the Demo button, the agent's call window, the phone dock nor the
 * place an agent is writing (the pattern of `../agent/fx/keep-clear.ts`).
 */
import { type Box, overlapArea, type Size } from '../agent/fx/geometry';
import type { AgentState } from './session';
import type { AgentColor } from './types';

/** An agent's colour: the strong one for dots, carets and flags, the soft one for selections. */
export type AgentPalette = { solid: string; soft: string; ink: string };

/**
 * Mid-saturation colours that read on the light and the dark theme alike,
 * with white text on the strong one (flags, the cursor's name).
 */
export const AGENT_PALETTES: Record<AgentColor, AgentPalette> = {
  blue: { solid: '#2f6fed', soft: 'rgba(47, 111, 237, 0.22)', ink: '#ffffff' },
  green: { solid: '#1f9d55', soft: 'rgba(31, 157, 85, 0.22)', ink: '#ffffff' },
  orange: {
    solid: '#d9731a',
    soft: 'rgba(217, 115, 26, 0.24)',
    ink: '#ffffff',
  },
  violet: {
    solid: '#7c4dde',
    soft: 'rgba(124, 77, 222, 0.22)',
    ink: '#ffffff',
  },
  rose: { solid: '#d63a6a', soft: 'rgba(214, 58, 106, 0.22)', ink: '#ffffff' },
  teal: { solid: '#0f8a8a', soft: 'rgba(15, 138, 138, 0.22)', ink: '#ffffff' },
};

/** Which sentence a chip says. */
export type ChipLine =
  | { kind: 'status'; status: string }
  | { kind: 'writing' | 'working' | 'waiting' | 'done' | 'paused' };

/**
 * The chip's line: what the agent says it does while it works, else the state
 * it is in; a paused run says so for every agent that has not finished.
 */
export function chipLine(agent: AgentState, paused: boolean): ChipLine {
  if (agent.activity === 'done') return { kind: 'done' };
  // An agent the visitor holds alone reads as paused too.
  if (paused || agent.held) return { kind: 'paused' };
  if (agent.activity === 'writing') return { kind: 'writing' };
  if (agent.activity === 'working' && agent.status) {
    return { kind: 'status', status: agent.status };
  }
  return { kind: agent.activity };
}

/** Where the dock can sit, in the order it is tried. */
export type DockAnchor =
  | 'bottom-center'
  | 'top-center'
  | 'bottom-left'
  | 'top-right';

export type DockPlacement = { anchor: DockAnchor; box: Box };

/** The gap to the window's edge, and to what must stay free. */
const EDGE = 12;

/** The anchors by device: a phone keeps above its dock and away from the top bar. */
const DESKTOP_ORDER: readonly DockAnchor[] = [
  'bottom-center',
  // Before the top: the header with its title is what the visitor reads, the sidebar's foot is not.
  'bottom-left',
  'top-center',
  'top-right',
];
/** On a phone the header's title and islands sit at the top, so the dock goes above the bottom chrome first. */
const TOUCH_ORDER: readonly DockAnchor[] = ['bottom-center', 'top-center'];

/** The box a dock of `size` takes at `anchor`. */
export function dockBox(
  anchor: DockAnchor,
  size: Size,
  viewport: Size,
  clear: { bottom: number; top: number }
): Box {
  const centered = Math.round((viewport.width - size.width) / 2);
  const bottom = viewport.height - size.height - EDGE - clear.bottom;
  const top = EDGE + clear.top;
  switch (anchor) {
    case 'bottom-center':
      return { ...size, left: centered, top: bottom };
    case 'top-center':
      return { ...size, left: centered, top };
    case 'bottom-left':
      return { ...size, left: EDGE, top: bottom };
    case 'top-right':
      return { ...size, left: viewport.width - size.width - EDGE, top };
  }
}

function coveredBy(box: Box, obstacles: readonly Box[]): number {
  return obstacles.reduce(
    (sum, obstacle) => sum + overlapArea(box, obstacle),
    0
  );
}

export type PlaceDockInput = {
  viewport: Size;
  size: Size;
  /** What must stay uncovered: the Demo button, the call window, the dock, the writing place. */
  obstacles: readonly Box[];
  touch: boolean;
  /** How far the phone's dock and what floats above it reach up from the bottom edge. */
  bottomChrome: number;
  /** Safe area at the top. */
  topInset: number;
  /** Where the dock sits now; it stays while nothing covers. */
  current?: DockAnchor;
};

/**
 * The first anchor whose box covers nothing; else the one that covers least.
 * A dock that sits clear keeps its place, so it does not jump about while the
 * writing moves.
 */
export function placeDock(input: PlaceDockInput): DockPlacement {
  const order = input.touch ? TOUCH_ORDER : DESKTOP_ORDER;
  const clear = { bottom: input.bottomChrome, top: input.topInset };
  const boxes = order.map((anchor) => ({
    anchor,
    box: dockBox(anchor, input.size, input.viewport, clear),
  }));
  const stay = boxes.find((each) => each.anchor === input.current);
  if (stay && coveredBy(stay.box, input.obstacles) === 0) return stay;

  let best = boxes[0] as DockPlacement;
  let bestCover = Number.POSITIVE_INFINITY;
  for (const each of boxes) {
    const cover = coveredBy(each.box, input.obstacles);
    if (cover === 0) return each;
    if (cover < bestCover) {
      best = each;
      bestCover = cover;
    }
  }
  return best;
}

/** The corner the plain page's Demo button appears in (`../ui/hot-corner.ts`), as a box to keep clear. */
export function hotCornerBox(viewport: Size, size: number): Box {
  return {
    left: viewport.width - size,
    top: viewport.height - size,
    width: size,
    height: size,
  };
}

/** The width a name flag takes, estimated from its name (11px type, padding included). */
export function flagWidth(name: string): number {
  return Math.ceil(name.length * 7 + 16);
}

/**
 * The name flag sits above a caret, or below it at the top of the window; a
 * caret that asks for `after` gets it behind the caret while the window has
 * room for it there.
 */
export function flagSide(
  rect: Box,
  want: 'above' | 'after' = 'above',
  room?: { viewportWidth: number; name: string }
): 'above' | 'below' | 'after' {
  if (
    want === 'after' &&
    room &&
    rect.left + rect.width + 4 + flagWidth(room.name) <= room.viewportWidth - 8
  ) {
    return 'after';
  }
  return rect.top < 28 ? 'below' : 'above';
}
