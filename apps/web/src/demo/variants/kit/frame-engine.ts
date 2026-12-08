/**
 * The page side of a UI kit's one live frame (`live-frame.tsx`): what the
 * page knows of it and how it talks to it, kit-agnostic. A kit's shell owns
 * the arrangement (which module it wants in the frame) and calls in here;
 * the engine owns the frame:
 *
 * - **Hold until alive.** A press, route or command sent before the frame's
 *   bridge is alive (its first `VARIANT_NAV`) is held; the latest one wins
 *   and goes out with that first report.
 * - **Switches.** `show` presses a module (`VARIANT_VIEW`, or a route with
 *   `VARIANT_ROUTE`) and waits for the frame to report it. The span
 *   `<spanPrefix>.tab_switch` (`tab.id`, `tab.kind`, `tab.from`,
 *   `tab.outcome`) runs from the press to that report, or 5 s (`timeout`);
 *   `instant` records a switch with nothing to wait for.
 * - **Asked routes.** A route sent or held that the frame has not reported
 *   yet, so a restart keeps it.
 * - **Idle preload.** Once the frame is ready, every other live module
 *   loads its code at idle, one at a time.
 * - **Reload and restart.** A frame whose document went away (`pagehide`,
 *   `LiveFrame`'s `onReload`) loses its readiness and starts again at its
 *   first module; crossing the phone width starts a new frame in the other
 *   layout where the old one was, or was asked, to be (`restartRoute`).
 *
 * - **Windows.** A floating frame (`?demo-layout=float`) takes window
 *   operations (`window`, `VARIANT_WINDOW`). Before its bridge is alive they
 *   queue in order, apart from the held navigation, and go out after it;
 *   the frame reports its windows (`VARIANT_WINDOWS`), kept as
 *   `state.windows` and read with `windows()`.
 */
import { Telemetry } from '@macro-inc/observability';
import { batch, createSignal } from 'solid-js';
import { createStore, reconcile } from 'solid-js/store';
import {
  VARIANT_COMMAND,
  VARIANT_ROUTE,
  VARIANT_VIEW,
  VARIANT_WINDOW,
  type VariantCommand,
  type VariantNavMessage,
  type VariantWindowInfo,
  type VariantWindowOp,
  type VariantWindowsMessage,
  type VariantWindowTrace,
} from '../frame-messages';
import type { FramePost } from './live-frame';

/** A window op held until the bridge is alive, with its trace. */
type HeldWindowOp = { op: VariantWindowOp; trace?: VariantWindowTrace };

/** A switch the frame has not reported by now ends as timed out. */
export const SWITCH_LIMIT_MS = 5000;

/** Where and how the live frame loads: a new value loads a new frame. */
export type FrameStart = {
  route: string;
  phone: boolean;
  cause: 'start' | 'layout';
};

/** What the page knows of the live frame, never saved. */
export type FrameState = {
  /** The frame's last report; set once its bridge is alive. */
  nav?: VariantNavMessage;
  painted: boolean;
  ready: boolean;
  location: string;
  /** The module a switch waits for the frame to show. */
  pending?: string;
  /** A floating frame's last window report. */
  windows?: VariantWindowsMessage;
};

/** What the engine knows of a frame when the window crosses 700 px. */
export type FrameRestart = {
  /** The module the kit shows: the new frame starts there. */
  tab: string;
  /** The module the old frame shows, or was last told to show. */
  frameAt: string;
  /** No switch is waiting for the old frame and none is held for it. */
  settled: boolean;
  /** The route the old frame last reported. */
  location: string;
  /** A route the old frame was asked to open and has not reported yet. */
  askedRoute?: string;
  /** The module's own address. */
  href: string;
};

/**
 * The route a new frame starts at after the window crossed the phone width.
 * A route asked and not yet reported wins; the old frame's own route counts
 * only once it has settled on the module, since while a switch is in flight
 * it still names the module being left. Otherwise the module's own address.
 */
export function restartRoute(frame: FrameRestart): string {
  if (frame.askedRoute) return frame.askedRoute;
  if (frame.settled && frame.frameAt === frame.tab && frame.location)
    return frame.location;
  return frame.href;
}

/** Runs `run` when the browser is idle; returns a cancel. */
export function whenIdle(run: () => void): () => void {
  if (typeof requestIdleCallback === 'function') {
    const handle = requestIdleCallback(run, { timeout: 2000 });
    return () => cancelIdleCallback(handle);
  }
  const timer = setTimeout(run, 200);
  return () => clearTimeout(timer);
}

/** Whether a message for the frame asks it to open a route. */
function isRouteMessage(message: object): message is { path: string } {
  return (
    'type' in message &&
    message.type === VARIANT_ROUTE &&
    'path' in message &&
    typeof message.path === 'string'
  );
}

function isViewMessage(message: object): boolean {
  return 'type' in message && message.type === VARIANT_VIEW;
}

export type FrameEngineOptions = {
  /** The kit's span prefix, e.g. `warmthunder`. */
  spanPrefix: string;
  /** The module the first frame starts at. */
  startAt: string;
  /** Its route. */
  route: string;
  /** Whether the first frame takes the phone layout. */
  phone: boolean;
  /** Whether a module lives in the frame (not one of the kit's own views). */
  isLive: (id: string) => boolean;
  /** The kind a switch span records (`tab.kind`). */
  kindOf: (id: string) => string;
  /** The live modules in order, for the idle preload. */
  liveIds: () => readonly string[];
  /** Schedules idle work; `whenIdle` unless a test passes its own. */
  idle?: (run: () => void) => () => void;
};

export type FrameEngine = {
  /** What the page knows of the frame (reactive). */
  readonly state: FrameState;
  /** Where the current frame loads (reactive); a new value is a new frame. */
  start: () => FrameStart;
  /** The module the frame shows, or was last told to (not reactive). */
  at: () => string;
  /** No switch is waiting for the frame and nothing is held for it. */
  settled: () => boolean;
  /** Takes the function that posts to the current frame. */
  connect: (post: FramePost) => void;
  /**
   * Posts to the frame, or holds the message until its bridge is alive.
   * With `to`, a switch to that module starts once it is posted.
   */
  send: (message: object, to?: string, from?: string) => void;
  /**
   * Presses `id` in the frame (or opens `route` there), unless the frame
   * shows it already; true when it pressed.
   */
  show: (id: string, route?: string) => boolean;
  /** Opens Macro's own search or New menu in the frame. */
  command: (command: VariantCommand) => void;
  /**
   * Asks a floating frame for a window operation. Until its bridge is alive
   * the ops queue in order and go out after the held navigation. `trace`
   * goes in the message envelope beside the op, never inside it.
   */
  window: (
    op: VariantWindowOp,
    options?: { trace?: VariantWindowTrace }
  ) => void;
  /** A floating frame's windows, back to front (reactive). */
  windows: () => VariantWindowInfo[];
  /** The frame's window report (`VARIANT_WINDOWS`); an older one is dropped. */
  windowsReport: (report: VariantWindowsMessage) => void;
  /** Loads a live module's code in the frame, without showing it. */
  preload: (id: string) => void;
  /** Records a switch with nothing to wait for (a kit view, or the frame's own). */
  instant: (id: string, from: string) => void;
  /** The frame moved to `id` by itself. */
  follow: (id: string) => void;
  /** The frame's report (`VARIANT_NAV`); the first one flushes what is held. */
  nav: (nav: VariantNavMessage) => void;
  /** The frame's route (`VARIANT_LOCATION`). */
  location: (path: string) => void;
  /** The frame's first view has drawn (`VARIANT_PAINTED`). */
  painted: () => void;
  /** The frame has settled (`FRAME_READY`): the idle preload starts. */
  ready: () => void;
  /**
   * The frame's document went away and loads its first address again. The
   * kit presses its module once more afterwards.
   */
  reload: () => void;
  /**
   * A new frame in the other layout, where the old one was (asked) to be;
   * `route` starts it elsewhere (a window desktop's saved windows).
   */
  restart: (phone: boolean, tab: string, href: string, route?: string) => void;
  /** Ends what is running; the kit unmounts. */
  dispose: () => void;
};

export function createFrameEngine(options: FrameEngineOptions): FrameEngine {
  const idle = options.idle ?? whenIdle;
  const [state, setState] = createStore<FrameState>({
    painted: false,
    ready: false,
    location: '',
  });
  const [start, setStart] = createSignal<FrameStart>({
    route: options.route,
    phone: options.phone,
    cause: 'start',
  });

  /** The module the current frame was started at. */
  let startAt = options.startAt;
  /** The module the frame shows, or was last told to. */
  let frameAt = options.startAt;
  let post: FramePost | undefined;
  /** A message asked before the bridge was alive; the latest wins. */
  let held: { message: object; to?: string; from?: string } | undefined;
  /** Window ops asked before the bridge was alive, in order. */
  let heldWindowOps: HeldWindowOp[] = [];
  /** A route sent or held for the frame that it has not reported yet. */
  let askedRoute: string | undefined;
  let switchSpan: ReturnType<typeof Telemetry.span> | undefined;
  let switchTimer: ReturnType<typeof setTimeout> | undefined;
  let cancelIdle: (() => void) | undefined;

  const openSwitchSpan = (id: string, from: string | undefined) => {
    const span = Telemetry.span(`${options.spanPrefix}.tab_switch`);
    span.setAttr('tab.id', id);
    span.setAttr('tab.kind', options.kindOf(id));
    span.setAttr('tab.from', from ?? 'none');
    return span;
  };
  const endSwitch = (outcome: string) => {
    clearTimeout(switchTimer);
    if (switchSpan) {
      switchSpan.setAttr('tab.outcome', outcome);
      switchSpan.end();
      switchSpan = undefined;
    }
    if (state.pending !== undefined) setState('pending', undefined);
  };
  /** A switch the frame has to carry out: ends when it reports the module. */
  const startSwitch = (id: string, from: string | undefined) => {
    endSwitch('replaced');
    switchSpan = openSwitchSpan(id, from);
    setState('pending', id);
    switchTimer = setTimeout(() => {
      switchSpan?.setAttr('timeout', true);
      endSwitch('timeout');
    }, SWITCH_LIMIT_MS);
  };

  const send = (message: object, to?: string, from?: string) => {
    if (isRouteMessage(message)) askedRoute = message.path;
    else if (isViewMessage(message)) askedRoute = undefined;
    if (!post || !state.nav) {
      held = { message, to, from };
      return;
    }
    post(message);
    if (to) startSwitch(to, from);
  };
  const sendWindow = (
    op: VariantWindowOp,
    windowOptions: { trace?: VariantWindowTrace } = {}
  ) => {
    const { trace } = windowOptions;
    if (!post || !state.nav) {
      heldWindowOps.push({ op, trace });
      return;
    }
    post(
      trace
        ? { type: VARIANT_WINDOW, ...op, trace }
        : { type: VARIANT_WINDOW, ...op }
    );
  };
  /** The held navigation first, then the window ops in the order asked. */
  const flushHeld = () => {
    const waiting = held;
    held = undefined;
    if (waiting) send(waiting.message, waiting.to, waiting.from);
    const ops = heldWindowOps;
    heldWindowOps = [];
    for (const each of ops) sendWindow(each.op, { trace: each.trace });
  };

  const preload = (id: string) => {
    if (!post || !state.nav || id === frameAt || !options.isLive(id)) return;
    post({ type: VARIANT_VIEW, viewId: id, preload: true });
  };
  const stopPreload = () => {
    cancelIdle?.();
    cancelIdle = undefined;
  };
  const preloadAll = () => {
    stopPreload();
    const queue = options.liveIds().filter((id) => id !== frameAt);
    const step = () => {
      const id = queue.shift();
      if (!id) return;
      preload(id);
      cancelIdle = idle(step);
    };
    cancelIdle = idle(step);
  };

  /** Forgets everything the current frame told or was told. */
  const forget = (outcome: string) => {
    setState({
      nav: undefined,
      painted: false,
      ready: false,
      windows: undefined,
    });
    endSwitch(outcome);
    held = undefined;
    heldWindowOps = [];
    askedRoute = undefined;
    stopPreload();
  };

  return {
    state,
    start,
    at: () => frameAt,
    settled: () => state.pending === undefined && held === undefined,
    connect: (next) => {
      post = next;
    },
    send,
    show: (id, route) => {
      if (id === frameAt) return false;
      const from = frameAt;
      frameAt = id;
      send(
        route
          ? { type: VARIANT_ROUTE, path: route }
          : { type: VARIANT_VIEW, viewId: id },
        id,
        from
      );
      return true;
    },
    command: (command) => send({ type: VARIANT_COMMAND, command }),
    window: sendWindow,
    windows: () =>
      [...(state.windows?.windows ?? [])].sort((a, b) => a.z - b.z),
    windowsReport: (report) => {
      const last = state.windows;
      if (last && report.seq <= last.seq) return;
      setState('windows', reconcile(report));
    },
    preload,
    instant: (id, from) => {
      endSwitch('replaced');
      const span = openSwitchSpan(id, from);
      span.setAttr('tab.outcome', options.isLive(id) ? 'cached' : 'native');
      span.end();
    },
    follow: (id) => {
      frameAt = id;
    },
    nav: (nav) => {
      const first = state.nav === undefined;
      setState('nav', reconcile(nav));
      if (first) flushHeld();
      if (state.pending && nav.active === state.pending) endSwitch('shown');
    },
    location: (path) => {
      setState('location', path);
      if (state.pending === undefined) askedRoute = undefined;
    },
    painted: () => setState('painted', true),
    ready: () => {
      setState('ready', true);
      preloadAll();
    },
    reload: () => {
      forget('reload');
      frameAt = startAt;
    },
    restart: (phone, tab, href, startRoute) => {
      const route =
        startRoute ??
        restartRoute({
          tab,
          frameAt,
          settled: state.pending === undefined && held === undefined,
          location: state.location,
          askedRoute,
          href,
        });
      batch(() => {
        forget('remount');
        post = undefined;
        startAt = tab;
        frameAt = tab;
        setStart({ route, phone, cause: 'layout' });
      });
    },
    dispose: () => {
      stopPreload();
      endSwitch('gone');
    },
  };
}
