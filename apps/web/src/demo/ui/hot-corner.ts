/**
 * The hot corner: on the plain demo page (no `?demo-tools`) the Demo button
 * fades in when a mouse enters a small zone at the bottom right and fades out
 * again a moment after the mouse left the zone and the button. The rules here
 * are pure, so they are tested without a page; nothing here imports an app
 * module. The component is `hot-corner-button.tsx`, the button is the launcher's.
 * The GitHub Pages build (`DEMO_PAGES`) pins the same button at rest instead.
 */

/** Side of the square zone at the bottom right corner of the page, in px. */
export const HOT_CORNER_SIZE = 56;

/** How long the button stays after the mouse left the zone and the button. */
export const HOT_CORNER_HIDE_MS = 1500;

/** How long the fade out takes before the button leaves the page. */
export const HOT_CORNER_FADE_MS = 200;

/** Whether a point lies in the zone at the bottom right of the viewport. */
export function inHotCorner(
  x: number,
  y: number,
  width: number,
  height: number,
  size: number = HOT_CORNER_SIZE
): boolean {
  return x >= width - size && x <= width && y >= height - size && y <= height;
}

/** What decides whether this page has a hot corner at all. */
export type HotCornerEnvironment = {
  /** A touch device: phones reach the controls through the More menu. */
  touch: boolean;
  /** A browser under automation (`navigator.webdriver`). */
  automated: boolean;
  /** `?demo-clean`, for screenshots. */
  clean: boolean;
  /** `?demo-shell`, which asks for the demo's own controls under automation. */
  shellRequested: boolean;
  /** The demo shell shows and owns the launcher button (`?demo-tools`). */
  shellVisible: boolean;
};

export function hotCornerAvailable(env: HotCornerEnvironment): boolean {
  if (env.touch || env.clean || env.shellVisible) return false;
  return !env.automated || env.shellRequested;
}

/**
 * How the corner's Demo button shows: `off`, `hover` (the hot corner, every
 * demo build) or `pinned` (at rest, the GitHub Pages build, `DEMO_PAGES`).
 * The same rules decide whether it exists at all.
 */
export type HotCornerMode = 'off' | 'hover' | 'pinned';

export function hotCornerMode(
  env: HotCornerEnvironment,
  pages: boolean
): HotCornerMode {
  if (!hotCornerAvailable(env)) return 'off';
  return pages ? 'pinned' : 'hover';
}

/** `hidden`: no button in the page. `leaving`: fading out. */
export type HotCornerPhase = 'hidden' | 'shown' | 'leaving';

/** Why the button is wanted; it stays while any reason holds. */
export type HotCornerReason =
  /** The mouse is in the zone. */
  | 'zone'
  /** The mouse is on the button. */
  | 'button'
  /** The keyboard focus is on the button. */
  | 'focus'
  /** A quick first press woke it for the second (`LAUNCHER_WAKE_MS`). */
  | 'awake';

export type HotCornerTimers = {
  set: (callback: () => void, ms: number) => unknown;
  clear: (handle: unknown) => void;
};

const BROWSER_TIMERS: HotCornerTimers = {
  set: (callback, ms) => setTimeout(callback, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export type HotCorner = {
  phase: () => HotCornerPhase;
  /** Starts or ends a reason to show the button. */
  hold: (reason: HotCornerReason, held: boolean) => void;
  /** Drops every reason and timer, without a fade. */
  reset: () => void;
};

/**
 * The show and hide timing. The button shows at once when a reason starts;
 * when the last one ends it waits `HOT_CORNER_HIDE_MS`, fades for `fadeMs`
 * (0 when the person prefers reduced motion: it leaves at once) and is gone.
 * A reason that returns while it fades brings it back.
 */
export function createHotCorner(options: {
  onPhase: (phase: HotCornerPhase) => void;
  fadeMs?: () => number;
  hideMs?: number;
  timers?: HotCornerTimers;
}): HotCorner {
  const timers = options.timers ?? BROWSER_TIMERS;
  const hideMs = options.hideMs ?? HOT_CORNER_HIDE_MS;
  const reasons = new Set<HotCornerReason>();
  let phase: HotCornerPhase = 'hidden';
  let timer: unknown;
  let pending = false;

  const set = (next: HotCornerPhase) => {
    if (next === phase) return;
    phase = next;
    options.onPhase(next);
  };
  const stop = () => {
    if (pending) timers.clear(timer);
    pending = false;
  };
  const later = (callback: () => void, ms: number) => {
    pending = true;
    timer = timers.set(() => {
      pending = false;
      callback();
    }, ms);
  };
  const leave = () => {
    const fade = options.fadeMs?.() ?? HOT_CORNER_FADE_MS;
    if (fade <= 0) {
      set('hidden');
      return;
    }
    set('leaving');
    later(() => set('hidden'), fade);
  };

  return {
    phase: () => phase,
    hold: (reason, held) => {
      if (held === reasons.has(reason)) return;
      if (held) reasons.add(reason);
      else reasons.delete(reason);
      if (reasons.size > 0) {
        stop();
        set('shown');
        return;
      }
      if (phase !== 'shown') return;
      stop();
      later(leave, hideMs);
    },
    reset: () => {
      stop();
      reasons.clear();
      set('hidden');
    },
  };
}
