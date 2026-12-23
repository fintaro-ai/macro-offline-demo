/**
 * What the visitor sees of the agent: where its cursor is, whether it is
 * pressing, and what it says. The overlay (`ui/cursor.tsx`) renders this
 * state; the driver moves it.
 */
import { createStore } from 'solid-js/store';
import { detach } from '../../runtime/timing';
import type { StepEnv } from '../core/runner';
import {
  type FlightOptions,
  flightPoint,
  leanDegrees,
  planFlight,
} from '../fx/motion';
import { publishAgentAttention } from './attention';
import type { Point, PointerKind } from './events';

export type StageState = {
  visible: boolean;
  x: number;
  y: number;
  kind: PointerKind;
  /** Counts presses; each one plays the ripple once. */
  presses: number;
  /** The narration beside the cursor. */
  bubble: string | undefined;
  /** A short remark under the narration, e.g. a skipped step. */
  note: string | undefined;
  /**
   * One short line beside the element the agent acts on: what it does there
   * and why (`fx/callout.tsx`). Set by a step that carries one.
   */
  callout: string | undefined;
  /** The element the cursor works on or points at, in window coordinates. */
  focus: FocusRect | undefined;
  /** Characters are being typed. */
  typing: boolean;
  /** Whether the cursor only points at `focus` or is about to press it. */
  intent: FocusIntent;
  /** The cursor is on its way. */
  moving: boolean;
  /** How far the pointer leans into its way, in degrees. */
  lean: number;
  /** The pointer or finger is down: between press and release. */
  pressing: boolean;
  /** The agent is working out what was asked. */
  thinking: boolean;
  /** What the agent waits for, in the visitor's language. */
  waiting: string | undefined;
  /** The run ended well; the cursor says so before it leaves. */
  done: boolean;
  /** Counts wrong keys; each one plays a small shake once. */
  slips: number;
};

export type FocusRect = { x: number; y: number; width: number; height: number };

export type FocusIntent = 'point' | 'press';

export type MoveOptions = FlightOptions & {
  /** Instead of the time the way would take, at speed 1. */
  durationMs?: number;
};

export type Stage = {
  state: StageState;
  /** Shows the cursor where it last was, or at its start position. */
  show: (kind: PointerKind) => void;
  hide: () => void;
  /**
   * Flies the cursor to `point` as a hand moves. A flight that begins while
   * another is under way takes over from where the cursor is; the earlier
   * one then resolves without having arrived.
   */
  moveTo: (point: Point, env: StepEnv, options?: MoveOptions) => Promise<void>;
  /** Starts a flight nobody waits for (the cursor lifting off at a request). */
  glide: (point: Point, options?: MoveOptions) => void;
  /** Counts a press: its ripple plays once. */
  press: () => void;
  /** The pointer goes down (true) and up again (false). */
  hold: (down: boolean) => void;
  say: (text: string | undefined) => void;
  note: (text: string | undefined) => void;
  /** Shows the step's callout beside its target; undefined takes it away. */
  explain: (text: string | undefined) => void;
  /** Marks what the cursor works on; undefined once it is done there. */
  focus: (element: Element | undefined, intent?: FocusIntent) => void;
  /** The element `state.focus` was measured on, for effects that follow it. */
  focused: () => Element | undefined;
  typing: (typing: boolean) => void;
  think: (thinking: boolean) => void;
  /** Says what the agent waits for; undefined once it is there. */
  wait: (what: string | undefined) => void;
  finish: (done: boolean) => void;
  /** A wrong key was typed: the cursor flinches once. */
  slip: () => void;
  /** Something visible happened that the stage did not do itself (a typed key). */
  touch: () => void;
  /** When the agent last did something visible, as `performance.now()`. */
  activeAt: () => number;
};

const FRAME_FALLBACK_MS = 40;
/** A frame that took longer than this says nothing about the cursor's speed. */
const LONGEST_LEAN_FRAME_MS = 80;
/** How much of the newest frame's lean shows at once: the rest follows. */
const LEAN_FOLLOW = 0.35;

/** The next animation frame, or a short timer on a page that gets none. */
export function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, FRAME_FALLBACK_MS);
    const frame = requestAnimationFrame(done);
    function done() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      resolve();
    }
  });
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** What a flight reads while it is under way. */
type Clock = {
  speed: () => number;
  instant: () => boolean;
  aborted: () => boolean;
};

export function createStage(): Stage {
  const [state, setState] = createStore<StageState>({
    visible: false,
    x: 0,
    y: 0,
    kind: 'mouse',
    presses: 0,
    bubble: undefined,
    note: undefined,
    callout: undefined,
    focus: undefined,
    typing: false,
    intent: 'point',
    moving: false,
    lean: 0,
    pressing: false,
    thinking: false,
    waiting: undefined,
    done: false,
    slips: 0,
  });

  let focused: Element | undefined;
  /** The flight under way; a newer one takes its number and with it the cursor. */
  let flightNumber = 0;
  let activeAt = performance.now();

  const touch = () => {
    activeAt = performance.now();
  };

  const show = (kind: PointerKind) => {
    touch();
    publishAgentAttention({ active: true });
    if (state.visible) {
      setState({ kind, done: false });
      return;
    }
    // Starts near the bottom centre, where the controls are.
    setState({
      visible: true,
      kind,
      done: false,
      x: Math.round(window.innerWidth / 2),
      y: Math.round(window.innerHeight * 0.72),
    });
  };

  /** Lands exactly, on whole pixels: the arrow is crisp at rest. */
  const land = (point: Point) => {
    touch();
    setState({
      x: Math.round(point.x),
      y: Math.round(point.y),
      moving: false,
      lean: 0,
    });
  };

  /** Flies to `point`; false when another flight took over or the clock stopped it. */
  const fly = async (
    point: Point,
    clock: Clock,
    options: MoveOptions
  ): Promise<boolean> => {
    const number = ++flightNumber;
    const from = { x: state.x, y: state.y };
    const length = Math.hypot(point.x - from.x, point.y - from.y);
    if (clock.instant() || prefersReducedMotion() || length < 2) {
      land(point);
      return true;
    }

    const flight = planFlight(from, point, options);
    const flightMs = options.durationMs ?? flight.durationMs;
    const started = performance.now();
    let last = { at: started, x: from.x };
    setState('moving', true);

    while (true) {
      await nextFrame();
      if (number !== flightNumber) return false;
      if (clock.aborted()) {
        setState({ moving: false, lean: 0 });
        return false;
      }

      const now = performance.now();
      const progress = clock.instant()
        ? 1
        : Math.min((now - started) / (flightMs / clock.speed()), 1);
      if (progress >= 1) {
        land(point);
        return true;
      }

      const at = flightPoint(flight, progress);
      const elapsed = now - last.at;
      const lean =
        elapsed < LONGEST_LEAN_FRAME_MS
          ? state.lean +
            (leanDegrees(at.x - last.x, elapsed) - state.lean) * LEAN_FOLLOW
          : state.lean;
      last = { at: now, x: at.x };
      touch();
      setState({ x: at.x, y: at.y, lean });
    }
  };

  const moveTo = async (
    point: Point,
    env: StepEnv,
    options: MoveOptions = {}
  ) => {
    await fly(
      point,
      {
        speed: env.speed,
        instant: env.instant,
        aborted: () => env.signal.aborted,
      },
      options
    );
    if (env.signal.aborted) throw new DOMException('aborted', 'AbortError');
  };

  const glide = (point: Point, options: MoveOptions = {}) => {
    const flying = fly(
      point,
      { speed: () => 1, instant: () => false, aborted: () => !state.visible },
      options
    );
    detach(flying, 'the live agent cursor lifting off');
  };

  return {
    state,
    show,
    hide: () => {
      focused = undefined;
      publishAgentAttention({ active: false, target: undefined });
      flightNumber += 1;
      setState({
        visible: false,
        bubble: undefined,
        note: undefined,
        callout: undefined,
        focus: undefined,
        typing: false,
        moving: false,
        lean: 0,
        pressing: false,
        thinking: false,
        waiting: undefined,
        done: false,
      });
    },
    moveTo,
    glide,
    press: () => {
      touch();
      setState('presses', (count) => count + 1);
    },
    hold: (down) => {
      touch();
      setState('pressing', down);
    },
    say: (text) => {
      touch();
      setState({ bubble: text, note: undefined });
    },
    note: (text) => setState('note', text),
    explain: (text) => setState('callout', text),
    focus: (element, intent = 'point') => {
      focused = element;
      publishAgentAttention({ target: element });
      const rect = element?.getBoundingClientRect();
      setState({
        intent,
        focus: rect && {
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height,
        },
      });
    },
    focused: () => focused,
    typing: (typing) => {
      touch();
      setState('typing', typing);
    },
    think: (thinking) => {
      touch();
      setState('thinking', thinking);
    },
    wait: (what) => setState('waiting', what),
    finish: (done) => setState('done', done),
    slip: () => {
      touch();
      setState('slips', (count) => count + 1);
    },
    touch,
    activeAt: () => activeAt,
  };
}
