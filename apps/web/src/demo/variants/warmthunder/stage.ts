/**
 * Where things go on Warmthunder's stage, as pure functions the shell and
 * the tests share. The stage shows one tab, or two side by side; the one
 * live frame takes the pane of the live tab and hides when neither is live.
 * Two live tabs never share the stage: Macro's own split (Shift-click)
 * does that inside the frame.
 */
import { isLive } from './catalog';

/** At or below this width the kit takes its phone layout. */
export const COMPACT_MAX_WIDTH = 700;
/** Below this width the rail shows icons only. */
export const RAIL_COLLAPSE_WIDTH = 1200;
/** Two panes need at least this width. */
export const SPLIT_MIN_WIDTH = 1024;

/**
 * How the navigation shows: the full rail, icons only, the full rail laid
 * over the stage (a tablet's icon rail opened from its brand), not at all
 * (Focus), or the phone's tab bar at the foot of the screen.
 */
export type RailMode = 'expanded' | 'collapsed' | 'overlay' | 'hidden' | 'bar';

export function railMode(
  width: number,
  options: { railCollapsed: boolean; focus: boolean; overlay?: boolean }
): RailMode {
  if (width <= COMPACT_MAX_WIDTH) return 'bar';
  if (options.focus) return 'hidden';
  if (width < RAIL_COLLAPSE_WIDTH)
    return options.overlay ? 'overlay' : 'collapsed';
  return options.railCollapsed ? 'collapsed' : 'expanded';
}

/** Whether the rail shows icons only at this width (a tablet's rail). */
export function railIsTablet(width: number): boolean {
  return width > COMPACT_MAX_WIDTH && width < RAIL_COLLAPSE_WIDTH;
}

export type StageEnv = { width: number; compact: boolean };

/** Whether `a` and `b` may stand side by side here. */
export function canSplit(a: string, b: string, env: StageEnv): boolean {
  if (a === b || env.compact || env.width < SPLIT_MIN_WIDTH) return false;
  return !(isLive(a) && isLive(b));
}

export type PaneArea = 'a' | 'b';

export type StagePanes = {
  primary: string;
  secondary?: string;
  /** The pane the live frame fills, or none when no live tab shows. */
  liveArea: PaneArea | null;
};

/** The panes the stage shows for the state, at this size. */
export function stagePanes(
  state: { active: string; split: string | null },
  env: StageEnv
): StagePanes {
  const secondary =
    state.split && canSplit(state.active, state.split, env)
      ? state.split
      : undefined;
  let liveArea: PaneArea | null = null;
  if (isLive(state.active)) liveArea = 'a';
  else if (secondary && isLive(secondary)) liveArea = 'b';
  return { primary: state.active, secondary, liveArea };
}

/**
 * The arrangement after picking tab `id`: it comes to the front; picked
 * from beside the front tab, the two swap; a split that would make two live
 * panes is dropped.
 */
export function pickTab(
  state: { active: string; split: string | null },
  id: string
): { active: string; split: string | null } {
  if (id === state.active) return state;
  if (id === state.split) return { active: id, split: state.active };
  const split =
    state.split && !(isLive(id) && isLive(state.split)) ? state.split : null;
  return { active: id, split };
}

/**
 * A pane steps back when focus blur is on, the stage shows two panes and it
 * is not the one in focus. A veil over it dims it: nothing filters or
 * transforms the live frame, which would make the browser composite it
 * offscreen.
 */
export function paneDepth(
  area: PaneArea,
  focused: PaneArea,
  split: boolean,
  focusBlur: boolean
): 'back' | undefined {
  return focusBlur && split && area !== focused ? 'back' : undefined;
}

/** What the shell knows about its frame when the window crosses 700 px. */
export type FrameRestart = {
  /** The live tab the stage shows: the new frame starts there. */
  tab: string;
  /** The tab the old frame shows, or was last told to show. */
  frameAt: string;
  /** No switch is waiting for the old frame and none is held for it. */
  settled: boolean;
  /** The route the old frame last reported. */
  location: string;
  /** A route the old frame was asked to open and has not reported yet. */
  askedRoute?: string;
  /** The tab's own address. */
  href: string;
};

/**
 * The route a new frame starts at after the window crossed the phone width.
 * A route asked and not yet reported wins; the old frame's own route counts
 * only once it has settled on the tab, since while a switch is in flight it
 * still names the module being left. Otherwise the tab's own address.
 */
export function restartRoute(frame: FrameRestart): string {
  if (frame.askedRoute) return frame.askedRoute;
  if (frame.settled && frame.frameAt === frame.tab && frame.location)
    return frame.location;
  return frame.href;
}
