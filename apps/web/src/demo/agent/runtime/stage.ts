/**
 * What the visitor sees of the agent: where its cursor is, whether it is
 * pressing, and what it says. The overlay (`ui/cursor.tsx`) renders this
 * state; the driver moves it.
 */
import { createStore } from 'solid-js/store';
import type { StepEnv } from '../core/runner';
import { flightPoint, planFlight } from '../fx/motion';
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
  /** Whether the cursor only points at `focus` or is about to press it. */
  intent: FocusIntent;
};

export type FocusRect = { x: number; y: number; width: number; height: number };

export type FocusIntent = 'point' | 'press';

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
  focus: (element: Element | undefined, intent?: FocusIntent) => void;
  /** The element `state.focus` was measured on, for effects that follow it. */
  focused: () => Element | undefined;
  typing: (typing: boolean) => void;
};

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

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
    intent: 'point',
  });

  let focused: Element | undefined;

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

    const flight = planFlight(from, point);
    const started = performance.now();

    while (true) {
      await nextFrame();
      if (env.signal.aborted) throw new DOMException('aborted', 'AbortError');

      const duration = flight.durationMs / env.speed();
      const progress = env.instant()
        ? 1
        : Math.min((performance.now() - started) / duration, 1);
      const at = flightPoint(flight, progress);
      setState({ x: at.x, y: at.y });
      if (progress >= 1) return;
    }
  };

  return {
    state,
    show,
    hide: () => {
      focused = undefined;
      setState({
        visible: false,
        bubble: undefined,
        note: undefined,
        focus: undefined,
        typing: false,
      });
    },
    moveTo,
    press: () => setState('presses', (count) => count + 1),
    say: (text) => setState({ bubble: text, note: undefined }),
    note: (text) => setState('note', text),
    focus: (element, intent = 'point') => {
      focused = element;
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
    typing: (typing) => setState('typing', typing),
  };
}
