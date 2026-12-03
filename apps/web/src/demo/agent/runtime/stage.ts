/**
 * What the visitor sees of the agent: where its cursor is, whether it is
 * pressing, and what it says. The overlay (`ui/cursor.tsx`) renders this
 * state; the driver moves it.
 */
import { createStore } from 'solid-js/store';
import type { StepEnv } from '../core/runner';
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
  /** The element the cursor works on or points at, in window coordinates. */
  focus: FocusRect | undefined;
  /** Characters are being typed. */
  typing: boolean;
};

export type FocusRect = { x: number; y: number; width: number; height: number };

export type Stage = {
  state: StageState;
  /** Shows the cursor where it last was, or at its start position. */
  show: (kind: PointerKind) => void;
  hide: () => void;
  /** Flies the cursor to `point` along a curve. */
  moveTo: (point: Point, env: StepEnv) => Promise<void>;
  press: () => void;
  say: (text: string | undefined) => void;
  note: (text: string | undefined) => void;
  /** Marks what the cursor works on; undefined once it is done there. */
  focus: (element: Element | undefined) => void;
  typing: (typing: boolean) => void;
};

const MIN_FLIGHT_MS = 260;
const MAX_FLIGHT_MS = 1100;
const FLIGHT_MS_PER_PIXEL = 0.6;
/** How far the path bows away from the straight line, as a share of its length. */
const CURVE = 0.14;
const FRAME_FALLBACK_MS = 40;

/** The next animation frame, or a short timer on a page that gets none. */
function nextFrame(): Promise<void> {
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

function easeInOut(progress: number): number {
  return progress < 0.5
    ? 2 * progress * progress
    : 1 - (-2 * progress + 2) ** 2 / 2;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A point on the quadratic curve from `from` over `control` to `to`. */
export function curvePoint(
  from: Point,
  control: Point,
  to: Point,
  progress: number
): Point {
  const rest = 1 - progress;
  return {
    x:
      rest * rest * from.x +
      2 * rest * progress * control.x +
      progress * progress * to.x,
    y:
      rest * rest * from.y +
      2 * rest * progress * control.y +
      progress * progress * to.y,
  };
}

/** The control point: the middle of the line, pushed sideways. */
export function curveControl(from: Point, to: Point): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return {
    x: (from.x + to.x) / 2 - dy * CURVE,
    y: (from.y + to.y) / 2 + dx * CURVE,
  };
}

export function createStage(): Stage {
  const [state, setState] = createStore<StageState>({
    visible: false,
    x: 0,
    y: 0,
    kind: 'mouse',
    presses: 0,
    bubble: undefined,
    note: undefined,
    focus: undefined,
    typing: false,
  });

  const show = (kind: PointerKind) => {
    if (state.visible) {
      setState('kind', kind);
      return;
    }
    // Starts near the bottom centre, where the controls are.
    setState({
      visible: true,
      kind,
      x: window.innerWidth / 2,
      y: window.innerHeight * 0.72,
    });
  };

  const moveTo = async (point: Point, env: StepEnv) => {
    const from = { x: state.x, y: state.y };
    const distance = Math.hypot(point.x - from.x, point.y - from.y);
    const jump = env.instant() || prefersReducedMotion() || distance < 2;
    if (jump) {
      setState({ x: point.x, y: point.y });
      return;
    }

    const control = curveControl(from, point);
    const flight = Math.min(
      Math.max(distance * FLIGHT_MS_PER_PIXEL, MIN_FLIGHT_MS),
      MAX_FLIGHT_MS
    );
    const started = performance.now();

    while (true) {
      await nextFrame();
      if (env.signal.aborted) throw new DOMException('aborted', 'AbortError');

      const duration = flight / env.speed();
      const progress = env.instant()
        ? 1
        : Math.min((performance.now() - started) / duration, 1);
      const at = curvePoint(from, control, point, easeInOut(progress));
      setState({ x: at.x, y: at.y });
      if (progress >= 1) return;
    }
  };

  return {
    state,
    show,
    hide: () =>
      setState({
        visible: false,
        bubble: undefined,
        note: undefined,
        focus: undefined,
        typing: false,
      }),
    moveTo,
    press: () => setState('presses', (count) => count + 1),
    say: (text) => setState({ bubble: text, note: undefined }),
    note: (text) => setState('note', text),
    focus: (element) => {
      const rect = element?.getBoundingClientRect();
      setState(
        'focus',
        rect && {
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height,
        }
      );
    },
    typing: (typing) => setState('typing', typing),
  };
}
