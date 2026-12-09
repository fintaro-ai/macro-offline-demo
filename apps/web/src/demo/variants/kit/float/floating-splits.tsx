/**
 * Macro's split panes as floating windows, inside a chromeless variant frame
 * loaded with `?demo-layout=float` (`demoFrameFloating`). `SplitLayout.tsx`
 * renders this in place of `TiledSplits`, with the same props and the same
 * children: one keyed `<For>` of absolutely placed `[data-split-pane]`
 * wrappers, so raising, moving, minimizing or maximizing a window never
 * moves its pane to another parent and remounts it.
 *
 * - Macro's split manager owns which windows exist and what they show; the
 *   arrangement (box, state, stacking) is `float-store.ts`'s, keyed by pane.
 * - It reports an unbounded area, so Macro always has room for another
 *   split: a new pane (a Shift-click, `VARIANT_VIEW` with `split`, an
 *   `open` op) is a new window, cascaded from the one in front.
 * - A press anywhere in a window raises it and makes its split active;
 *   Macro activating a split (keyboard, a new pane, dedupe) raises its
 *   window, and restores it when minimized.
 * - The title bar drags a window (`pointer.ts`), its edges and corners
 *   resize it, and a drag to an edge or corner snaps it, with a ghost of
 *   the zone. How much a pointer may do follows the page's width
 *   (`dragPolicy`): free on desktops, halves only on wide tablets, nothing
 *   below.
 * - Every change moves by transform (`motion.ts`), never scaling a window
 *   while its view lays out: a stand-in (the chrome over an empty body)
 *   makes the flight or the size change, and the window waits unseen in
 *   its box and shows as the stand-in lands. A new window flies out of the
 *   launcher entry it was opened from (its stand-in flies at once, before
 *   Macro has made the pane), minimize flies into it,
 *   maximize, snap and arrange FLIP, close drops away, the overview scales
 *   every window into a grid, and "show desktop" slides them off the desk.
 * - A put-away window (minimized, or during "show desktop") stays mounted,
 *   hidden and inert, under `PaneHiddenContext`, so its views hold their
 *   live updates as parked panes do.
 * - Undo and redo step through arrangements (`float-store.ts` history);
 *   which windows exist is Macro's and is not undone.
 * - A kit's own views open as windows too (`native` op: a Macro pane at
 *   `/wt-native/<view>`, `native-window.ts`), and a saved arrangement comes
 *   back with `restore-layout` once the panes the frame started with are
 *   there (`restoreArrangement`), without motion or an undo step.
 * - A window opens by an append at the very end of the desk: the stand-in,
 *   the ghost and the overview live in a layer that is the desk's first
 *   child, and each window is followed by a hidden tail. The app's
 *   stylesheet has positional rules (`:last-child`, and sibling rules
 *   Chrome treats as backward-positional) that make it restyle every
 *   window of the desk on an insertion before another child, or a whole
 *   window's view when its `:last-child` flips: thousands of elements, tens
 *   of ms per open.
 * - A window's own state attributes are `data-float-*`, not `data-active`
 *   or `data-state`: the app's stylesheet has group rules on those
 *   (`:where(.group)[data-active] *`) that make Chrome restyle every
 *   descendant of an element whose attribute changes, whatever its class.
 * - The frame is see-through with the page's colour scheme
 *   (`frame-surface.ts`), and the page drives the windows over
 *   `VARIANT_WINDOW` / `VARIANT_WINDOWS` (`float-bridge.ts`).
 */
import { t } from '@app/lib/i18n';
import {
  formatPanePath,
  type PaneId,
  useSplitRouter,
} from '@app/lib/split-router';
import { sidebarContent } from '@components/app/app-sidebar/sidebar';
import { SplitLayoutContext } from '@components/app/split-layout/context';
import { paneOf, splitOf } from '@components/app/split-layout/split-ids';
import type { TiledSplitsProps } from '@components/app/split-layout/TiledSplits';
import { PaneHiddenContext } from '@core/context/pane-visibility';
import { fireAndForget } from '@core/util/fireAndForget';
import { onElementConnect } from '@core/util/onElementConnect';
import { Telemetry } from '@macro-inc/observability';
import { createElementSize } from '@solid-primitives/resize-observer';
import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  For,
  type JSX,
  on,
  onCleanup,
  Show,
  untrack,
  useContext,
} from 'solid-js';
import { demoDriveSearch } from '../../../drive-types';
import { chromeLoaderOf } from '../../chromes';
import { VARIANT_FRAME_PARAM } from '../../frame-env';
import {
  VARIANT_LOCATION,
  type VariantRect,
  type VariantSavedWindow,
  type VariantWindowInfo,
} from '../../frame-messages';
import { nativeViewOf, nativeWindowHref } from '../native-window';
import { localWindowTitle } from '../window-title';
import {
  createWindowsReporter,
  type FloatActions,
  listenForWindowOps,
  moduleOfContent,
  navItemOf,
  postToPage,
} from './float-bridge';
import { FloatResizeHandles, kitChrome } from './float-chrome';
import {
  applyArrangement,
  arrange,
  depthOf,
  EMPTY_FLOAT,
  EMPTY_HISTORY,
  type FloatHistory,
  type FloatState,
  fitPolicy,
  frontPane,
  isParked,
  magnetBoxes,
  maximize,
  minimize,
  overviewBoxes,
  place,
  raise,
  reconcile,
  record,
  redo,
  restore,
  restoreArrangement,
  setDesktop,
  setOverview,
  setRect,
  show,
  snap,
  snappedPeers,
  toggleMaximize,
  undo,
  unfit,
} from './float-store';
import { installFrameSurface } from './frame-surface';
import {
  awayOffset,
  type DragPolicy,
  dragPolicy,
  moveRect,
  type Point,
  type Rect,
  type ResizeEdge,
  resizeRect,
  type Size,
  type SnapZone,
  sameRect,
  snapRect,
  toFraction,
  unsnapRect,
} from './geometry';
import {
  closeOut,
  DURATION,
  EASING,
  fade,
  flip,
  flipTransform,
  flyFrom,
  flyTo,
  type Motion,
  moveBetween,
  popIn,
  reducedMotion,
  revealAfter,
  slideTransform,
} from './motion';
import { type Gesture, type TrackOptions, trackPointer } from './pointer';
import { dragZoneFor, type Guides, magnetMove, magnetResize } from './snap';
import './float.css';

/**
 * The area reported to Macro: large enough that every new split fits, so
 * Shift-clicks and `open` ops make windows instead of replacing a pane.
 */
const UNBOUNDED_AREA = 1_000_000;

/** A launcher box the page sent stays meant for the next new window this long. */
const OPEN_FROM_TTL_MS = 3000;

/**
 * The stand-in pane id of the window an open draws at once, before Macro has
 * made the pane (`opening`); never a real pane id.
 */
const OPENING_PANE = '\u0000opening';

/**
 * A stand-in making a window's flight or FLIP (its chrome over an empty
 * body), while the window itself waits unseen in its final box: a view
 * never lays out under a scale (`motion.ts`).
 */
type Flight = {
  id: number;
  kind: 'fly' | 'flip';
  from: Rect;
  to: Rect;
  title: string;
  duration: number;
};

/** A closing window that is still there after this was kept by Macro. */
const CLOSE_KEPT_MS = 700;

/** The size of the default launcher box a window flies into. */
const LAUNCHER_FALLBACK = 48;

/**
 * How long a saved arrangement waits for the panes it was saved with; after
 * that it is put back over the panes there are.
 */
const RESTORE_WAIT_MS = 4000;

const sameSize = (a: Size, b: Size) =>
  a.width === b.width && a.height === b.height;

const rectStyle = (rect: Rect, z: number): JSX.CSSProperties => ({
  left: `${rect.left}px`,
  top: `${rect.top}px`,
  width: `${rect.width}px`,
  height: `${rect.height}px`,
  'z-index': String(z + 1),
});

/** Writes a box straight to a window while a resize follows the pointer. */
function applyRect(element: HTMLElement, rect: Rect) {
  element.style.left = `${rect.left}px`;
  element.style.top = `${rect.top}px`;
  element.style.width = `${rect.width}px`;
  element.style.height = `${rect.height}px`;
}

/** Ctrl or Cmd held: a drag moves and resizes freely, without magnets or neighbour zones. */
const bypassMagnet = (event: PointerEvent) => event.ctrlKey || event.metaKey;

/** The kit whose frame this is (`?demo-variant-frame=<kit>`). */
function frameKit(): string {
  return new URLSearchParams(location.search).get(VARIANT_FRAME_PARAM) ?? '';
}

/** The width of the page around the frame: it decides what a pointer may do. */
function pageWidth(): number {
  try {
    return window.parent.innerWidth || window.innerWidth;
  } catch {
    return window.innerWidth;
  }
}

/** Macro's open menus and dialogs, which float above every window. */
const OVERLAY_SELECTOR = '[role="dialog"], [role="alertdialog"], [role="menu"]';

/**
 * Closes Macro's open menus and dialogs before the overview scales the
 * windows: a menu portaled to the body would float over the inert grid,
 * and fixed-position content inside a window is misplaced while the
 * transform runs. Each overlay hears the Escape its layer listens for.
 */
function closeOverlays() {
  const overlays = document.querySelectorAll(OVERLAY_SELECTOR);
  for (const overlay of [...overlays].reverse())
    overlay.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      })
    );
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && focused !== document.body)
    focused.blur();
}

/** A window that is shown on the desk (not put away). */
const shownIn = (state: FloatState, pane: string) =>
  Boolean(state.wins[pane]) && !isParked(state, pane);

export type FloatingSplitsProps = TiledSplitsProps & {
  /**
   * Whether this desk's layer is the one shown (desktop tabs park the
   * others). Only the live desk drives the frame surface and talks to the
   * page; a parked one keeps its windows mounted. Live when left out.
   */
  live?: Accessor<boolean>;
};

export default function FloatingSplits(props: FloatingSplitsProps) {
  const live = () => props.live?.() ?? true;
  const manager = useContext(SplitLayoutContext)?.manager;
  const router = useSplitRouter();
  const kit = frameKit();
  /** The kit's own title bar (`chromes.ts`), else the default. */
  const Chrome = kitChrome(chromeLoaderOf(kit));
  const [root, setRoot] = createSignal<HTMLDivElement>();
  const size = createElementSize(root);
  const desk = createMemo<Size>(
    () => ({ width: size.width ?? 0, height: size.height ?? 0 }),
    { width: 0, height: 0 },
    { equals: sameSize }
  );
  const [float, setRawFloat] = createSignal<FloatState>(EMPTY_FLOAT);
  const [ghost, setGhost] = createSignal<Rect>();
  /** The lines a dragged or resized edge is pulled onto (`snap.ts`). */
  const [guides, setGuides] = createSignal<Guides>({});
  const [dragging, setDragging] = createSignal(false);
  let history: FloatHistory = EMPTY_HISTORY;

  // What a pointer may do follows the page's width, and so do the windows:
  // on a tablet each one fills the desk (or, from 1024 px, takes a half),
  // and resize zones show only where a window can be resized.
  const [policy, setPolicy] = createSignal<DragPolicy>(dragPolicy(pageWidth()));
  const freeDrag = () => policy() === 'free';
  /** Every arrangement passes `fitPolicy`, so a tablet never shows a free window. */
  const setFloat = (next: FloatState | ((state: FloatState) => FloatState)) =>
    setRawFloat((state) =>
      fitPolicy(
        typeof next === 'function' ? next(state) : next,
        untrack(policy),
        untrack(desk)
      )
    );
  const readPolicy = () => {
    const next = dragPolicy(pageWidth());
    if (next === untrack(policy)) return;
    setPolicy(next);
    setRawFloat((state) => fitPolicy(state, next, untrack(desk)));
  };
  /** The policy at the page's width now (a gesture reads it as it starts). */
  const readPolicyNow = (): DragPolicy => {
    readPolicy();
    return policy();
  };
  window.addEventListener('resize', readPolicy);
  onCleanup(() => window.removeEventListener('resize', readPolicy));

  /** The window gesture under way, so a closing pane or unmount ends it. */
  let gesture: { pane: string; stop: () => void } | undefined;
  let disposed = false;

  /** Each pane's window element, for motion. */
  const elements = new Map<string, HTMLElement>();
  /** Leaving motions still running (minimize, close, away), by pane. */
  const leaving = new Map<string, Motion>();
  /** The launcher box each window was last opened from or sent to. */
  const launchers = new Map<string, Rect>();
  /** Windows whose next change moves itself (a drop, a cancelled drag). */
  const still = new Set<string>();
  /** Windows closing, so a second close waits for the first. */
  const closing = new Set<string>();
  /** The launcher box of an open that has not made its window yet. */
  let openFrom: { rect: Rect; at: number } | undefined;
  /**
   * The window an open draws at once, flying out of its launcher box, while
   * Macro makes the pane (which takes a few hundred milliseconds): the pane's
   * window then takes over from where the stand-in is drawn.
   */
  const [opening, setOpening] = createSignal<{
    rect: Rect;
    from?: Rect;
    title: string;
    at: number;
  }>();
  let openingElement: HTMLElement | undefined;
  let openingTimer: ReturnType<typeof setTimeout> | undefined;
  /** The panes there were when the stand-in went up. */
  let openingBefore = new Set<string>();
  const clearOpening = () => {
    clearTimeout(openingTimer);
    openingTimer = undefined;
    openingElement = undefined;
    setOpening(undefined);
  };
  /** The open made no new window (Macro showed one it had): the stand-in goes. */
  const dropOpening = () => {
    const element = openingElement;
    if (!element) {
      clearOpening();
      return;
    }
    openingElement = undefined;
    clearTimeout(openingTimer);
    fireAndForget(
      (async () => {
        await fade(element, 1, 0, { hold: true }).finished;
        if (!openingElement) setOpening(undefined);
      })(),
      'kit.float.opening'
    );
  };
  onCleanup(() => clearTimeout(openingTimer));
  const [flights, setFlights] = createSignal<Flight[]>([]);
  let flightSeq = 0;
  /** A stand-in flies `pane`'s window from `from` to `to` (none when reduced). */
  const launchFlight = (
    pane: string,
    kind: Flight['kind'],
    from: Rect,
    to: Rect,
    duration: number
  ) => {
    if (reducedMotion()) return;
    flightSeq += 1;
    const flight = {
      id: flightSeq,
      kind,
      from,
      to,
      title: titleOf(pane),
      duration,
    };
    setFlights((list) => [...list, flight]);
  };
  const landFlight = (id: number) =>
    setFlights((list) => list.filter((flight) => flight.id !== id));
  /**
   * A window moves from `before` to its box `after`: by FLIP when its size
   * stays, else a stand-in reshapes while the window waits unseen.
   */
  const reshape = (
    pane: string,
    element: HTMLElement,
    before: Rect,
    after: Rect,
    duration: number = DURATION.flip
  ) => {
    if (before.width === after.width && before.height === after.height) {
      flip(element, before, after, { duration });
      return;
    }
    launchFlight(pane, 'flip', before, after, duration);
    revealAfter(element, duration);
  };
  /** A saved arrangement waiting for its panes and a sized desk. */
  let pendingRestore:
    | {
        windows: VariantSavedWindow[];
        order: number[] | undefined;
        focused: number;
        at: number;
      }
    | undefined;
  /** The fallback that forces a waiting restore after `RESTORE_WAIT_MS`. */
  let restoreTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(restoreTimer));

  createEffect(() =>
    props.onArea({
      width: UNBOUNDED_AREA,
      height: UNBOUNDED_AREA,
      gutter: props.gutter,
    })
  );

  createEffect(() => {
    const element = root();
    if (!element || !live()) return;
    onCleanup(installFrameSurface(element, frameKit()));
  });

  // Macro's panes and the desk are the outside world here: follow them.
  createEffect(
    on([() => props.panes(), desk], ([panes, area]) => {
      if (area.width <= 0 || area.height <= 0) return;
      setFloat((state) => reconcile(state, panes.map(String), area));
      tryRestore();
    })
  );
  // The frame resizes with the page: read the page's width again.
  createEffect(on(desk, readPolicy, { defer: true }));

  const activePane = () => {
    const id = manager?.activeSplitId();
    return id === undefined ? undefined : String(paneOf(id));
  };
  // Macro activated a split (keyboard, a new pane, an open it deduped):
  // its window comes to the front, out of the launcher if minimized.
  createEffect(
    on(activePane, (pane) => {
      if (!pane) return;
      if (openingBefore.has(pane) && untrack(opening)) dropOpening();
      setFloat((state) => show(state, pane, untrack(desk)));
    })
  );

  /** The desk's top-left corner in the frame's viewport. */
  const deskOrigin = (): Point => {
    const box = root()?.getBoundingClientRect();
    return { x: box?.left ?? 0, y: box?.top ?? 0 };
  };
  const deskPoint = (event: PointerEvent): Point => {
    const origin = deskOrigin();
    return { x: event.clientX - origin.x, y: event.clientY - origin.y };
  };
  /** A box the page sent in the frame's pixels, on the desk. */
  const onDesk = (rect: VariantRect): Rect => {
    const origin = deskOrigin();
    return { ...rect, left: rect.left - origin.x, top: rect.top - origin.y };
  };
  /** Where a window flies when the page never told its launcher entry. */
  const launcherOf = (pane: string): Rect =>
    launchers.get(pane) ?? {
      left: -LAUNCHER_FALLBACK,
      top: untrack(desk).height / 2 - LAUNCHER_FALLBACK / 2,
      width: LAUNCHER_FALLBACK,
      height: LAUNCHER_FALLBACK,
    };

  const arrangeSpan = (op: string) => {
    const span = Telemetry.span(`${kit || 'kit'}.window_arrange`);
    span.setAttr('arrange.op', op);
    span.setAttr('window.count', untrack(float).order.length);
    span.end();
  };

  /**
   * Changes the arrangement. `undoable` changes go on the undo stack; `op`
   * names the change on a `window_arrange` span.
   */
  const update = (
    change: (state: FloatState, area: Size) => FloatState,
    options: { undoable?: boolean; op?: string } = {}
  ) => {
    const before = untrack(float);
    const after = change(before, untrack(desk));
    if (after === before) return;
    setFloat(after);
    if (options.undoable) history = record(history, before, after);
    if (options.op) arrangeSpan(options.op);
  };

  const activate = (pane: string) => {
    setFloat((state) => raise(state, pane));
    manager?.activateSplit(splitOf(pane as PaneId));
  };
  /** After the active window went away or down, the next one takes focus. */
  const activateFront = (state: FloatState) => {
    const front = frontPane(state);
    if (front) manager?.activateSplit(splitOf(front as PaneId));
  };
  /** An undo or redo that put the active window away moves focus on. */
  const keepActiveShown = (state: FloatState) => {
    const pane = activePane();
    if (pane && isParked(state, pane)) activateFront(state);
  };

  const stopLeaving = (pane: string) => {
    leaving.get(pane)?.cancel();
    leaving.delete(pane);
    elements.get(pane)?.removeAttribute('data-leaving');
  };
  /** Keeps a put-away window drawn while `motion` takes it off the desk. */
  const leave = (pane: string, element: HTMLElement, motion: Motion) => {
    stopLeaving(pane);
    element.setAttribute('data-leaving', '');
    leaving.set(pane, motion);
    fireAndForget(settleLeave(pane, element, motion), 'kit.float.motion');
  };
  async function settleLeave(
    pane: string,
    element: HTMLElement,
    motion: Motion
  ) {
    await motion.finished;
    if (leaving.get(pane) !== motion) return;
    leaving.delete(pane);
    element.removeAttribute('data-leaving');
    motion.cancel();
  }

  let settled = false;
  let lastDesk: Size = { width: 0, height: 0 };

  /** The overview's resting transform of a window, or 'none'. */
  const overviewTransform = (
    state: FloatState,
    boxes: Record<string, Rect>,
    pane: string
  ) => {
    const win = state.wins[pane];
    const box = boxes[pane];
    return state.overview && win && box ? flipTransform(box, win.rect) : 'none';
  };

  const animateOverview = (prev: FloatState, next: FloatState, area: Size) => {
    const before = prev.overview ? overviewBoxes(prev, area) : {};
    const after = next.overview ? overviewBoxes(next, area) : {};
    const staying = prev.overview && next.overview;
    for (const pane of next.order) {
      const element = elements.get(pane);
      if (!element) continue;
      const to = overviewTransform(next, after, pane);
      // An op while the overview stays on (a new pane, maximize, arrange)
      // moves the window from its old grid box to its new one.
      if (staying) {
        const box = before[pane];
        const rect = next.wins[pane]?.rect;
        const opened = !box || !rect;
        // From its old grid box, drawn over the box the window has now.
        const from = opened ? to : flipTransform(box, rect);
        if (opened || from !== to)
          moveBetween(element, from, to, {
            opacity: opened ? [0, 1] : [1, 1],
          });
        continue;
      }
      stopLeaving(pane);
      const from = overviewTransform(prev, before, pane);
      const wasShown = prev.overview || shownIn(prev, pane);
      const nowShown = next.overview || shownIn(next, pane);
      if (wasShown && !nowShown)
        leave(
          pane,
          element,
          moveBetween(element, from, from, {
            opacity: [1, 0],
            duration: DURATION.drop,
            hold: true,
          })
        );
      else
        moveBetween(element, from, to, {
          opacity: wasShown ? [1, 1] : [0, 1],
          duration: DURATION.overview,
        });
    }
  };

  /** Moves every window from how `prev` drew it to how `next` does. */
  const animate = (prev: FloatState, next: FloatState) => {
    const area = untrack(desk);
    const resized = !sameSize(area, lastDesk);
    lastDesk = area;
    const first = !settled;
    if (next.order.length > 0) settled = true;
    if (!live()) {
      still.clear();
      return;
    }
    if (prev.overview || next.overview) {
      animateOverview(prev, next, area);
      still.clear();
      return;
    }
    for (const pane of next.order) {
      const element = elements.get(pane);
      const after = next.wins[pane];
      if (!element || !after) continue;
      if (still.has(pane)) continue;
      const before = prev.wins[pane];
      if (!before) {
        if (first) continue;
        const from = openFrom;
        openFrom = undefined;
        const fresh =
          from !== undefined && performance.now() - from.at < OPEN_FROM_TTL_MS;
        if (fresh) launchers.set(pane, from.rect);
        const standIn = takeOpening();
        if (standIn) {
          // The stand-in finishes its flight; the window shows as it lands.
          revealAfter(element, standIn.left);
          continue;
        }
        if (fresh) {
          launchFlight(pane, 'fly', from.rect, after.rect, DURATION.open);
          revealAfter(element, DURATION.open);
        } else popIn(element);
        continue;
      }
      const wasShown = shownIn(prev, pane);
      const nowShown = shownIn(next, pane);
      if (wasShown && !nowShown) {
        if (next.desktop && !prev.desktop) {
          const offset = slideTransform(awayOffset(before.rect, area));
          leave(
            pane,
            element,
            moveBetween(element, 'none', offset, {
              opacity: [1, 0],
              duration: DURATION.awayOut,
              easing: EASING.in,
              hold: true,
            })
          );
        } else
          leave(pane, element, flyTo(element, before.rect, launcherOf(pane)));
        continue;
      }
      if (!wasShown && nowShown) {
        stopLeaving(pane);
        if (prev.desktop && !next.desktop && before.state !== 'min') {
          const offset = slideTransform(awayOffset(after.rect, area));
          moveBetween(element, offset, 'none', {
            opacity: [0, 1],
            duration: DURATION.awayBack,
            easing: EASING.out,
          });
        } else {
          launchFlight(
            pane,
            'fly',
            launcherOf(pane),
            after.rect,
            DURATION.restore
          );
          revealAfter(element, DURATION.restore);
        }
        continue;
      }
      if (nowShown && !resized && !sameRect(before.rect, after.rect))
        reshape(pane, element, before.rect, after.rect);
    }
    still.clear();
  };

  // The arrangement drawn last: each change animates from it.
  let drawn = untrack(float);
  createEffect(
    on(float, (next) => {
      const prev = drawn;
      drawn = next;
      if (prev !== next) animate(prev, next);
    })
  );

  /** Changes that move one window themselves, then FLIP it from `from`. */
  const moveStill = (
    pane: string,
    change: (state: FloatState, area: Size) => FloatState,
    options: { undoable?: boolean; op?: string; before?: FloatState } = {}
  ) => {
    const before = options.before ?? untrack(float);
    const after = change(untrack(float), untrack(desk));
    // The motion effect runs inside `setFloat` and skips this window.
    still.add(pane);
    setFloat(after);
    still.delete(pane);
    if (options.undoable) history = record(history, before, after);
    if (options.op) arrangeSpan(options.op);
  };

  /**
   * Follows one window gesture, remembered so a pane that closes mid-way, or
   * the desk unmounting, ends it instead of leaving its listeners behind.
   */
  const follow = (
    pane: string,
    down: PointerEvent,
    target: Element,
    steps: Gesture,
    options?: TrackOptions
  ) => {
    gesture?.stop();
    const own = { pane, stop: () => {} };
    const settle = () => {
      if (gesture === own) gesture = undefined;
    };
    gesture = own;
    own.stop = trackPointer(
      down,
      target,
      {
        start: steps.start,
        move: steps.move,
        end: (delta, event) => {
          settle();
          steps.end(delta, event);
        },
        cancel: () => {
          settle();
          if (!disposed) steps.cancel();
        },
      },
      options
    );
  };
  onCleanup(() => {
    disposed = true;
    gesture?.stop();
  });

  const startMove = (pane: string, event: PointerEvent) => {
    if (event.button !== 0 || untrack(float).overview) return;
    const policy = untrack(readPolicyNow);
    const element = elements.get(pane);
    const target = event.currentTarget as Element | null;
    if (policy === 'none' || !element || !target) return;
    const area = untrack(desk);
    const before = untrack(float);
    let start = before.wins[pane]?.rect;
    if (!start) return;
    let candidate = start;
    let zone: SnapZone | undefined;
    // What the drag lines up with: the other windows as they are now.
    const peers = magnetBoxes(before, pane);
    const snapped = snappedPeers(before, pane);
    // The window comes out of a maximize or snap with this point of its
    // title under the pointer; `move` then adds the whole delta from here.
    const grab = deskPoint(event);
    follow(pane, event, target, {
      start: () => {
        activate(pane);
        const win = untrack(float).wins[pane];
        // A maximized or snapped window comes out at its free size, under
        // the pointer, when the policy lets it move freely.
        if (
          policy === 'free' &&
          win &&
          (win.state === 'max' || win.snap !== 'none')
        ) {
          const free = unsnapRect(
            win.restore ?? win.rect,
            win.rect,
            grab,
            area
          );
          moveStill(pane, (state, size) => setRect(state, pane, free, size));
          start = free;
          candidate = free;
        }
        setDragging(true);
      },
      move: (delta, moved) => {
        if (!start) return;
        candidate = moveRect(start, delta, area);
        // Ctrl or Cmd turns off every pull but the desk's own edge zones:
        // the zones beside snapped windows and the magnets.
        const bypass = bypassMagnet(moved);
        zone = dragZoneFor(
          policy,
          deskPoint(moved),
          area,
          bypass ? [] : snapped
        );
        // A zone owns the drop; otherwise a free drag's edges are pulled
        // onto the desk's and the other windows' lines.
        if (!zone && policy === 'free' && !bypass) {
          const pulled = magnetMove(candidate, peers, area);
          candidate = pulled.rect;
          setGuides(pulled.guides);
        } else {
          setGuides({});
        }
        element.style.transform = `translate(${candidate.left - start.left}px, ${candidate.top - start.top}px)`;
        setGhost(zone ? snapRect(zone, area) : undefined);
      },
      end: () => {
        setDragging(false);
        setGhost(undefined);
        setGuides({});
        element.style.transform = '';
        if (zone) {
          const dropped = zone;
          moveStill(pane, (state, size) => snap(state, pane, dropped, size), {
            undoable: true,
            op: 'snap',
            before,
          });
          const placed = untrack(float).wins[pane]?.rect;
          if (placed) reshape(pane, element, candidate, placed, DURATION.drop);
          return;
        }
        if (policy === 'free') {
          moveStill(
            pane,
            (state, size) => setRect(state, pane, candidate, size),
            { undoable: true, before }
          );
          return;
        }
        // Halves only: a drop outside a zone puts the window back.
        const home = untrack(float).wins[pane]?.rect;
        if (home) reshape(pane, element, candidate, home, DURATION.drop);
      },
      cancel: () => {
        setDragging(false);
        setGhost(undefined);
        setGuides({});
        element.style.transform = '';
        // Only the arrangement goes back: a pane opened or closed during
        // the drag stays as Macro left it.
        moveStill(pane, (state, size) => applyArrangement(state, before, size));
        const home = before.wins[pane]?.rect;
        if (home) reshape(pane, element, candidate, home, DURATION.drop);
      },
    });
  };

  const startResize = (pane: string, edge: ResizeEdge, event: PointerEvent) => {
    if (event.button !== 0 || untrack(readPolicyNow) !== 'free') return;
    const element = elements.get(pane);
    const target = event.currentTarget as Element | null;
    const before = untrack(float);
    const start = before.wins[pane]?.rect;
    if (!element || !target || !start || before.overview) return;
    event.preventDefault();
    event.stopPropagation();
    const area = untrack(desk);
    const peers = magnetBoxes(before, pane);
    let rect = start;
    follow(
      pane,
      event,
      target,
      {
        start: () => {
          activate(pane);
          setDragging(true);
        },
        move: (delta, moved) => {
          rect = resizeRect(start, edge, delta, area, {
            keepAspect: moved.shiftKey,
            fromCenter: moved.altKey,
          });
          // Shift keeps the proportions and Alt grows around the centre:
          // neither leaves an edge to pull onto a line.
          if (moved.shiftKey || moved.altKey || bypassMagnet(moved)) {
            setGuides({});
          } else {
            const pulled = magnetResize(rect, edge, peers, area);
            rect = pulled.rect;
            setGuides(pulled.guides);
          }
          applyRect(element, rect);
        },
        end: () => {
          setDragging(false);
          setGuides({});
          moveStill(pane, (state, size) => setRect(state, pane, rect, size), {
            undoable: true,
            before,
          });
        },
        cancel: () => {
          setDragging(false);
          setGuides({});
          applyRect(element, start);
        },
      },
      { threshold: 0 }
    );
  };

  /** Remembers the launcher entry a window belongs to, when the page sent it. */
  const noteLauncher = (pane: string, from: VariantRect | undefined) => {
    if (from) launchers.set(pane, onDesk(from));
  };
  /**
   * An open that makes a new window: remembers its launcher box, and draws
   * the window at once where it will land (`opening`), flying out of that
   * box, so the press answers before Macro has made the pane.
   */
  const noteOpenFrom = (from: VariantRect | undefined, title = ''): boolean => {
    const at = performance.now();
    const launcher = from ? onDesk(from) : undefined;
    openFrom = launcher ? { rect: launcher, at } : undefined;
    const area = untrack(desk);
    if (area.width <= 0 || area.height <= 0 || untrack(float).overview)
      return false;
    const probe = fitPolicy(
      place(untrack(float), OPENING_PANE, area),
      untrack(policy),
      area
    );
    const rect = probe.wins[OPENING_PANE]?.rect;
    if (!rect) return false;
    clearTimeout(openingTimer);
    openingBefore = new Set(untrack(() => props.panes()).map(String));
    setOpening({ rect, from: launcher, title, at });
    // An open Macro never answers with a pane does not leave it standing.
    openingTimer = setTimeout(dropOpening, OPEN_FROM_TTL_MS);
    return true;
  };
  /**
   * Starts an open once the frame that draws its stand-in is painted.
   * Macro makes the pane in one long task, and a stand-in drawn in the same
   * task would only show after it: painted first, its flight runs on the
   * compositor while Macro works, so the press answers within a frame.
   */
  const openAfterStandIn = (raised: boolean, start: () => void) => {
    if (!raised) {
      start();
      return;
    }
    requestAnimationFrame(() =>
      setTimeout(() => {
        if (!disposed) start();
      }, 0)
    );
  };
  /**
   * The new pane's window takes over from the stand-in: how much of its
   * flight is left. The stand-in lands, then fades as the window shows.
   */
  const takeOpening = (): { left: number } | undefined => {
    const standing = untrack(opening);
    const element = openingElement;
    if (!standing || !element) {
      clearOpening();
      return undefined;
    }
    clearTimeout(openingTimer);
    openingElement = undefined;
    const flown = performance.now() - standing.at;
    const left = Math.min(DURATION.open, Math.max(0, DURATION.open - flown));
    openingTimer = setTimeout(() => {
      openingTimer = undefined;
      fireAndForget(
        (async () => {
          await fade(element, 1, 0, { hold: true }).finished;
          if (untrack(opening) === standing) setOpening(undefined);
        })(),
        'kit.float.opening'
      );
    }, left);
    return { left };
  };

  const closeWindow = (pane: string) => {
    if (!canClose() || closing.has(pane)) return;
    const element = elements.get(pane);
    const handle = manager?.getSplit(splitOf(pane as PaneId));
    if (!handle) return;
    if (!element) {
      handle.close();
      return;
    }
    closing.add(pane);
    element.inert = true;
    fireAndForget(
      closeAfterMotion(pane, element, closeOut(element)),
      'kit.float.close'
    );
  };
  async function closeAfterMotion(
    pane: string,
    element: HTMLElement,
    motion: Motion
  ) {
    await motion.finished;
    manager?.getSplit(splitOf(pane as PaneId))?.close();
    // Macro may keep the pane (a leave guard asks first): show it again.
    await new Promise((resolve) => setTimeout(resolve, CLOSE_KEPT_MS));
    closing.delete(pane);
    if (
      !untrack(() => props.panes())
        .map(String)
        .includes(pane)
    )
      return;
    motion.cancel();
    element.inert = untrack(() => isParked(float(), pane) || float().overview);
  }

  const actions: FloatActions = {
    open: (viewId, newWindow, from) => {
      const own = untrack(snapshot).windows.find(
        (win) => win.viewId === viewId
      );
      if (own && !newWindow) {
        noteLauncher(own.pane, from);
        update((state, area) =>
          show(setOverview(state, false), own.pane, area)
        );
        activate(own.pane);
        return;
      }
      const item = navItemOf(viewId);
      if (!item || !manager) return;
      const splits = manager;
      openAfterStandIn(noteOpenFrom(from, item.label), () =>
        splits.openWithSplit(sidebarContent(item.id, item.params), {
          preferNewSplit: true,
          replaceWhenFull: false,
          allowDuplicate: newWindow,
          search: demoDriveSearch(item.id),
          mergeHistory: false,
          referredFrom: 'sidebar',
        })
      );
    },
    route: (path, newWindow, from) => {
      const pane = activePane();
      const target =
        newWindow || !pane
          ? { newPane: true as const, source: pane as PaneId | undefined }
          : { pane: pane as PaneId };
      const raised = 'newPane' in target && noteOpenFrom(from);
      openAfterStandIn(raised, () =>
        fireAndForget(router.open(path, target), 'kit.float.route')
      );
    },
    focus: (pane, from) => {
      noteLauncher(pane, from);
      update((state, area) => show(setOverview(state, false), pane, area));
      activate(pane);
    },
    minimize: (pane, from) => {
      noteLauncher(pane, from);
      const wasActive = activePane() === pane;
      update((state) => minimize(state, pane), { undoable: true });
      if (wasActive) activateFront(untrack(float));
    },
    restore: (pane, from) => {
      noteLauncher(pane, from);
      update((state, area) => restore(state, pane, area), { undoable: true });
      activate(pane);
    },
    maximize: (pane) => {
      update((state, area) => maximize(state, pane, area), {
        undoable: true,
        op: 'maximize',
      });
      activate(pane);
    },
    close: closeWindow,
    snap: (pane, zone) => {
      update((state, area) => snap(state, pane, zone, area), {
        undoable: true,
        op: 'snap',
      });
      activate(pane);
    },
    overview: (on) => {
      if (on && !untrack(float).overview) closeOverlays();
      update((state) => setOverview(state, on), {
        op: on ? 'overview' : undefined,
      });
    },
    desktop: (on) =>
      update((state) => setDesktop(state, on), {
        op: on ? 'desktop' : undefined,
      }),
    arrange: (mode) =>
      update((state, area) => arrange(state, mode, area), {
        undoable: true,
        op: `arrange.${mode}`,
      }),
    undo: () => {
      const step = undo(history, untrack(float), untrack(desk));
      if (!step) return;
      history = step.history;
      setFloat(step.state);
      keepActiveShown(step.state);
      arrangeSpan('undo');
    },
    redo: () => {
      const step = redo(history, untrack(float), untrack(desk));
      if (!step) return;
      history = step.history;
      setFloat(step.state);
      keepActiveShown(step.state);
      arrangeSpan('redo');
    },
    native: (view, from) => {
      const own = untrack(snapshot).windows.find((win) => win.native === view);
      if (own) {
        actions.focus(own.pane, from);
        return;
      }
      const source = activePane() as PaneId | undefined;
      openAfterStandIn(noteOpenFrom(from), () =>
        fireAndForget(
          router.open(nativeWindowHref(view), { newPane: true, source }),
          'kit.float.native'
        )
      );
    },
    restoreLayout: (windows, order, focused) => {
      clearTimeout(restoreTimer);
      restoreTimer = undefined;
      pendingRestore = { windows, order, focused, at: performance.now() };
      tryRestore();
      if (pendingRestore)
        restoreTimer = setTimeout(
          () => tryRestore({ force: true }),
          RESTORE_WAIT_MS
        );
    },
  };

  const canClose = () => (manager?.getVisibleSplitCount() ?? 0) > 1;

  /**
   * Puts a waiting saved arrangement back once the frame shows as many panes
   * as were saved (or when `force`d after `RESTORE_WAIT_MS`), with no
   * motion and no undo step; the saved active window becomes Macro's active
   * split.
   */
  function tryRestore(options: { force?: boolean } = {}) {
    const saved = pendingRestore;
    const area = untrack(desk);
    if (!saved || area.width <= 0 || area.height <= 0) return;
    const panes = untrack(() => props.panes()).map(String);
    if (panes.length < saved.windows.length && !options.force) return;
    pendingRestore = undefined;
    clearTimeout(restoreTimer);
    restoreTimer = undefined;
    const before = untrack(float);
    const after = restoreArrangement(
      before,
      panes,
      saved.windows,
      saved.order,
      area
    );
    // The motion effect skips these windows and clears the set itself: run
    // from the panes effect, `setFloat` only lands once that effect is done.
    if (after !== before) for (const pane of panes) still.add(pane);
    setFloat(after);
    arrangeSpan('restore');
    const focused = panes[saved.focused] ?? frontPane(after);
    if (focused) manager?.activateSplit(splitOf(focused as PaneId));
  }

  // The overview leaves on Escape here too: the page hears it as well
  // (`frame-nav.tsx`) and turns it off again, which changes nothing.
  createEffect(() => {
    if (!live() || !float().overview) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      actions.overview(false);
    };
    window.addEventListener('keydown', onKey);
    onCleanup(() => window.removeEventListener('keydown', onKey));
  });

  // The module each pane shows, or last showed: a thread opened in Mail's
  // window keeps it Mail's window.
  const modules = new Map<string, string>();
  const snapshot = createMemo(() => {
    const state = float();
    const area = desk();
    const active = activePane();
    const windows: VariantWindowInfo[] = [];
    for (const pane of props.panes().map(String)) {
      const win = state.wins[pane];
      if (!win) continue;
      const handle = manager?.getSplit(splitOf(pane as PaneId));
      const viewId = moduleOfContent(handle?.content()) ?? modules.get(pane);
      if (viewId) modules.set(pane, viewId);
      const route = router.entry(pane as PaneId)?.location.route;
      const href = route ? formatPanePath(router.routes, route) : '';
      const info: VariantWindowInfo = {
        pane,
        title: localWindowTitle(handle?.displayName() ?? ''),
        href,
        rect: toFraction(win.rect, area),
        state: win.state,
        snap: win.snap,
        active: pane === active,
        z: depthOf(state, pane),
      };
      if (win.restore) info.restore = toFraction(win.restore, area);
      if (win.fit) {
        const before = unfit(win, area);
        info.unfit = {
          rect: toFraction(before.rect, area),
          state: before.state,
          snap: before.snap,
        };
        if (before.restore)
          info.unfit.restore = toFraction(before.restore, area);
      }
      const native = nativeViewOf(href);
      if (native) info.native = native;
      else if (viewId) info.viewId = viewId;
      windows.push(info);
    }
    for (const pane of modules.keys())
      if (!state.wins[pane]) modules.delete(pane);
    return state.desktop
      ? { windows, overview: state.overview, desktop: true }
      : { windows, overview: state.overview };
  });

  const reporter = createWindowsReporter(postToPage);
  onCleanup(reporter.stop);
  // The front window's route is the frame's location (`VARIANT_LOCATION`):
  // the page names the frame after it and restarts there.
  let location = '';
  createEffect(() => {
    if (!live()) return;
    const current = snapshot();
    reporter.report(current);
    const href = current.windows.find((win) => win.active)?.href;
    if (href && href !== location) {
      location = href;
      postToPage({ type: VARIANT_LOCATION, path: href });
    }
  });
  // A parked desk forgets what it told the page: the live one reports over
  // it, and this one reports in full once it is live again.
  createEffect(
    on(live, (isLive) => {
      if (isLive) return;
      reporter.stop();
      location = '';
    })
  );
  createEffect(() => {
    if (!live()) return;
    // An op's answer goes to the page at once, not with the next frame.
    onCleanup(listenForWindowOps(actions, reporter.flush));
  });
  onCleanup(() => {
    for (const motion of leaving.values()) motion.cancel();
    leaving.clear();
  });

  const boxes = createMemo(() =>
    float().overview ? overviewBoxes(float(), desk()) : undefined
  );
  const titleOf = (pane: string) =>
    localWindowTitle(
      manager?.getSplit(splitOf(pane as PaneId))?.displayName() ?? ''
    );

  return (
    <div
      ref={setRoot}
      class="kit-float-desk"
      data-kit-float-desk=""
      data-dragging={dragging() ? '' : undefined}
      data-overview={float().overview ? '' : undefined}
      data-desktop={float().desktop ? '' : undefined}
      data-policy={policy()}
    >
      {/* The overlays live in a layer that is always the desk's first
          child, and each window is followed by a tiny tail: a window opens
          by an append at the very end, and nothing comes or goes in front of
          the windows, so app rules on sibling positions never restyle a
          whole window's view (see the module doc). */}
      <div class="kit-float-layer" data-kit-float-layer="">
        <Show when={float().overview}>
          <div class="kit-float-overview-dim" aria-hidden="true" />
        </Show>
        <Show when={opening()} keyed>
          {(standing) => (
            <div
              class="kit-float-window kit-float-opening"
              data-kit-float-opening=""
              data-float-active=""
              aria-hidden="true"
              inert
              style={rectStyle(standing.rect, float().order.length)}
              ref={(element) => {
                openingElement = element;
                const { from, rect } = standing;
                // A ref runs before its element is attached, and Chrome
                // never starts an animation made on a detached element.
                onElementConnect(element, () => {
                  if (from) flyFrom(element, from, rect);
                  else popIn(element);
                });
              }}
            >
              <Chrome
                title={standing.title}
                state="normal"
                active
                canClose={false}
                canMaximize={false}
                onMinimize={() => {}}
                onToggleMaximize={() => {}}
                onClose={() => {}}
              />
              <div class="kit-float-body" />
            </div>
          )}
        </Show>
        <For each={flights()}>
          {(flight) => (
            <div
              class="kit-float-window kit-float-proxy"
              data-kit-float-proxy=""
              aria-hidden="true"
              inert
              style={rectStyle(flight.to, float().order.length + 1)}
              ref={(element) =>
                onElementConnect(element, () => {
                  const motion =
                    flight.kind === 'fly'
                      ? flyFrom(element, flight.from, flight.to, {
                          duration: flight.duration,
                        })
                      : flip(element, flight.from, flight.to, {
                          duration: flight.duration,
                        });
                  fireAndForget(
                    (async () => {
                      await motion.finished;
                      await fade(element, 1, 0, {
                        duration: DURATION.fadeIn,
                        hold: true,
                      }).finished;
                      landFlight(flight.id);
                    })(),
                    'kit.float.flight'
                  );
                })
              }
            >
              <Chrome
                title={flight.title}
                state="normal"
                active={false}
                canClose={false}
                canMaximize={false}
                onMinimize={() => {}}
                onToggleMaximize={() => {}}
                onClose={() => {}}
              />
              <div class="kit-float-body" />
            </div>
          )}
        </For>
        <Show when={ghost()}>
          {(rect) => (
            <div
              class="kit-float-ghost"
              data-kit-float-ghost=""
              aria-hidden="true"
              style={rectStyle(rect(), 9000)}
              ref={(element) =>
                onElementConnect(element, () =>
                  fade(element, 0, 1, { duration: DURATION.ghost })
                )
              }
            />
          )}
        </Show>
        <Show when={guides().x !== undefined}>
          <div
            class="kit-float-guide"
            data-kit-float-guide="x"
            aria-hidden="true"
            style={{
              left: `${guides().x}px`,
              top: '0px',
              width: '1px',
              height: `${desk().height}px`,
              'z-index': '9001',
            }}
          />
        </Show>
        <Show when={guides().y !== undefined}>
          <div
            class="kit-float-guide"
            data-kit-float-guide="y"
            aria-hidden="true"
            style={{
              left: '0px',
              top: `${guides().y}px`,
              width: `${desk().width}px`,
              height: '1px',
              'z-index': '9001',
            }}
          />
        </Show>
        <Show when={boxes()}>
          {(overview) => (
            <div
              class="kit-float-overview"
              role="group"
              aria-label={t('demoVariants.kitWindowOverview')}
              onClick={(event) => {
                if (event.target === event.currentTarget)
                  actions.overview(false);
              }}
            >
              <For each={float().order}>
                {(pane) => {
                  const box = () => overview()[pane];
                  return (
                    <Show when={box()}>
                      {(at) => (
                        <button
                          type="button"
                          class="kit-float-pick"
                          data-kit-float-pick={pane}
                          style={{
                            left: `${at().left}px`,
                            top: `${at().top}px`,
                            width: `${at().width}px`,
                            height: `${at().height}px`,
                          }}
                          onClick={() => actions.focus(pane)}
                        >
                          <span class="kit-float-caption">{titleOf(pane)}</span>
                        </button>
                      )}
                    </Show>
                  );
                }}
              </For>
            </div>
          )}
        </Show>
      </div>
      <For each={props.panes()}>
        {(pane, index) => {
          const id = String(pane);
          const win = () => float().wins[id];
          const parked = () => isParked(float(), id);
          const active = () => activePane() === id;
          const style = (): JSX.CSSProperties => {
            const current = win();
            if (!current) return { display: 'none' };
            const base = rectStyle(current.rect, depthOf(float(), id));
            const box = boxes()?.[id];
            if (!box) return base;
            return { ...base, transform: flipTransform(box, current.rect) };
          };
          return [
            <div
              class="kit-float-window"
              style={style()}
              data-split-pane={pane}
              data-float-window=""
              data-float-state={win()?.state ?? 'normal'}
              data-snap={win()?.snap ?? 'none'}
              data-float-active={active() ? '' : undefined}
              data-parked={parked() ? '' : undefined}
              inert={parked() || float().overview}
              aria-hidden={parked() ? 'true' : undefined}
              ref={(element) => {
                elements.set(id, element);
                // Capture: a view that stops the press still raises its window.
                const onPress = () => activate(id);
                element.addEventListener('pointerdown', onPress, true);
                onCleanup(() => {
                  if (gesture?.pane === id) gesture.stop();
                  element.removeEventListener('pointerdown', onPress, true);
                  if (elements.get(id) === element) elements.delete(id);
                  stopLeaving(id);
                  launchers.delete(id);
                });
              }}
            >
              <Chrome
                title={titleOf(id)}
                state={win()?.state ?? 'normal'}
                active={active()}
                canClose={canClose()}
                canMaximize={
                  freeDrag() ||
                  (policy() === 'halves' && win()?.state !== 'max')
                }
                onMinimize={() => actions.minimize(id)}
                onToggleMaximize={() => {
                  const maximized = win()?.state === 'max';
                  update((state, area) => toggleMaximize(state, id, area), {
                    undoable: true,
                    op: maximized ? undefined : 'maximize',
                  });
                  activate(id);
                }}
                onClose={() => actions.close(id)}
                onTitlePointerDown={(event) => startMove(id, event)}
              />
              <div class="kit-float-body">
                <PaneHiddenContext.Provider value={parked}>
                  {props.children(pane, index)}
                </PaneHiddenContext.Provider>
              </div>
              <Show when={freeDrag() && win()?.state === 'normal'}>
                <FloatResizeHandles
                  onPointerDown={(edge, event) => startResize(id, edge, event)}
                />
              </Show>
            </div>,
            // A tiny last sibling of its own: the next window is appended
            // after it, so no window's `:last-child` ever flips.
            <span class="kit-float-tail" hidden />,
          ];
        }}
      </For>
    </div>
  );
}
