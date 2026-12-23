// The show's 3D figure: a canvas that floats over the page, follows the work
// with its eyes and speaks the line on stage. Its pose is computed once per
// frame (`../core/figure-pose.ts`) and drawn with WebGL
// (`../figure/renderer.ts`); without WebGL the persona's picture stands in.
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { detach } from '../../../runtime/timing';
import { appliedIdentity } from '../../../studio/engine/identity';
import { usePersona } from '../../persona/context';
import { avatarLetter } from '../../persona/persona';
import { PersonaAvatar } from '../../persona/persona-avatar';
import { prefersReducedMotion } from '../../runtime/stage';
import { useLiveAgent } from '../../ui/context';
import { ARRIVED, arrivalAt } from '../core/arrival';
import {
  aimedPose,
  type FigurePose,
  followPose,
  STILL_POSE,
} from '../core/figure-pose';
import {
  type CoachSide,
  drawnScale,
  FIGURE_SIZE,
  type FigurePlace,
  figurePlace,
  followPlace,
} from '../core/figure-spot';
import { mouthAt } from '../core/speech';
import { chestMark } from '../figure/chest-mark';
import { createFigureRenderer, type FigureRenderer } from '../figure/renderer';
import { RECORDING } from '../recording';
import { isSpeaking, passLine, showState } from '../state';

/** Where the head is, from the figure's middle, as a share of its height. */
const HEAD_UP = 0.2;
/** A slower frame does not make the figure jump. */
const LONGEST_FRAME_S = 0.1;
/** It breathes: up and down by this much, this often. */
const FLOAT_PX = 5;
const FLOAT_SPEED = 1.6;
/** Draws smaller on a machine that cannot keep up, and never below the last. */
const QUALITIES = [1, 0.8, 0.62, 0.48];
const SLOW_FRAME_MS = 34;
const SLOW_FRAMES = 14;
const LARGEST_PIXEL_RATIO = 2;

/** The way to the words beside it. */
const TOWARDS_COACH: Record<
  CoachSide,
  { reach: { x: number; y: number }; look: { x: number; y: number } }
> = {
  bottom: { reach: { x: -0.97, y: 0.2 }, look: { x: -0.4, y: 0.2 } },
  top: { reach: { x: -0.97, y: -0.2 }, look: { x: -0.4, y: -0.2 } },
  right: { reach: { x: -0.5, y: -0.86 }, look: { x: -0.3, y: -0.4 } },
};

const now = () => performance.now();

export function ShowFigure() {
  const agent = useLiveAgent();
  const persona = usePersona();
  const cursor = agent.stage.state;
  const [flat, setFlat] = createSignal(false);
  let floating!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let shadow!: HTMLSpanElement;

  const view = () => ({ width: window.innerWidth, height: window.innerHeight });
  const running = () => agent.state.run?.status === 'running';
  const still = prefersReducedMotion();

  const start = now();
  let last = start;
  const goalNow = () => figurePlace(showState.spot, view(), showState.yours);
  let place: FigurePlace = goalNow();
  let pose: FigurePose = STILL_POSE;
  let gestureId = -1;
  let gestureSince = start;
  let slow = 0;
  let quality = 0;
  /** How long it has stood still in all, for a film. */
  let heldMs = 0;

  /** The way from the figure's head to `point`, as a direction and a gaze. */
  const towards = (point: { x: number; y: number }) => {
    const head = {
      x: place.x,
      y: place.y - FIGURE_SIZE.height * place.scale * HEAD_UP,
    };
    const x = point.x - head.x;
    const y = head.y - point.y;
    const length = Math.hypot(x, y) || 1;
    const { width, height } = view();
    return {
      reach: { x: x / length, y: y / length },
      look: {
        x: Math.max(Math.min((x / width) * 2.2, 1), -1),
        y: Math.max(Math.min((y / height) * 1.8, 1), -1),
      },
    };
  };

  /** What it looks at: the marked element, else the cursor, else the viewer. */
  const attention = () => {
    if (showState.spot === 'card') {
      return { reach: { x: -0.97, y: 0.24 }, look: { x: -0.16, y: 0.04 } };
    }
    if (showState.spot === 'coach') {
      return TOWARDS_COACH[showState.yours ?? 'bottom'];
    }
    if (!cursor.visible)
      return { reach: { x: -1, y: 0 }, look: { x: 0, y: 0 } };
    const { focus } = cursor;
    return towards(
      focus
        ? { x: focus.x + focus.width / 2, y: focus.y + focus.height / 2 }
        : cursor
    );
  };

  const resize = (scale: number) => {
    const ratio = Math.min(window.devicePixelRatio || 1, LARGEST_PIXEL_RATIO);
    const share = RECORDING ? 1 : QUALITIES[quality];
    const width = Math.round(FIGURE_SIZE.width * scale * ratio * share);
    const height = Math.round(FIGURE_SIZE.height * scale * ratio * share);
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
  };

  const settleQuality = (frameMs: number) => {
    if (RECORDING) return;
    slow = frameMs > SLOW_FRAME_MS ? slow + 1 : Math.max(slow - 1, 0);
    if (slow < SLOW_FRAMES || quality === QUALITIES.length - 1) return;
    quality += 1;
    slow = 0;
  };

  const drawWith = (renderer: FigureRenderer) => {
    const at = now();
    const frameMs = at - last;
    last = at;
    // The film leaves this time out: the figure would seem to hop.
    if (RECORDING && showState.unseen) {
      heldMs += frameMs;
      gestureSince += frameMs;
      return;
    }
    const seconds = Math.min(frameMs / 1000, LONGEST_FRAME_S);
    const time = (at - start - heldMs) / 1000;
    settleQuality(frameMs);

    // A voice speaks at its own pace, however fast the agent works.
    const pace = showState.voiced ? 1 : agent.state.speed;
    if (running()) passLine(seconds * 1000 * pace);
    if (showState.gestureId !== gestureId) {
      gestureId = showState.gestureId;
      gestureSince = at;
    }

    const goal = goalNow();
    const next = still ? goal : followPlace(place, goal, seconds);
    const width = Math.max(window.innerWidth, 1);
    const drift = {
      x: seconds > 0 ? (next.x - place.x) / seconds / width : 0,
      y: seconds > 0 ? (next.y - place.y) / seconds / width : 0,
    };
    place = next;

    const { line, saidMs } = showState;
    const speaking = isSpeaking() && running();
    const mouth =
      line && speaking ? mouthAt(line.text, saidMs, line.ms, line.track) : 0;
    if (!still) {
      pose = followPose(
        pose,
        aimedPose({
          time,
          gesture: showState.gesture,
          since: (at - gestureSince) / 1000,
          speaking,
          mouth,
          drift,
          ...attention(),
        }),
        seconds
      );
    }

    const arrival = still ? ARRIVED : arrivalAt(at - start);
    const rise = still ? 0 : Math.sin(time * FLOAT_SPEED) * FLOAT_PX;
    resize(drawnScale(place.scale, goal.scale));
    const x = place.x - FIGURE_SIZE.width / 2;
    const y =
      place.y -
      FIGURE_SIZE.height / 2 +
      rise * place.scale +
      arrival.below * window.innerHeight;
    floating.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${place.scale.toFixed(4)})`;
    shadow.style.transform = `translateY(${(-rise).toFixed(2)}px) scale(${(1 - rise * 0.018).toFixed(3)})`;
    renderer.draw(still ? STILL_POSE : pose, arrival, time);
  };

  onMount(() => {
    const made = createFigureRenderer(canvas);
    if (made.isErr()) {
      console.warn('[demo] the show has no 3D figure:', made.error.detail);
      setFlat(true);
    }
    // Without the 3D figure the picture still has to float, and the line to pass.
    const renderer: FigureRenderer = made.unwrapOr({
      draw: () => undefined,
      wear: () => undefined,
      dispose: () => undefined,
    });
    const dress = async () => {
      const mark = await chestMark(appliedIdentity(), avatarLetter(persona()));
      if (mark) renderer.wear(mark);
    };
    detach(dress(), 'the mark on the figure');
    let frame = requestAnimationFrame(function step() {
      drawWith(renderer);
      frame = requestAnimationFrame(step);
    });
    onCleanup(() => {
      cancelAnimationFrame(frame);
      renderer.dispose();
    });
  });

  return (
    <div
      ref={floating}
      data-demo-show-figure={showState.gesture}
      aria-hidden="true"
      class="absolute top-0 left-0"
      style={{
        width: `${FIGURE_SIZE.width}px`,
        height: `${FIGURE_SIZE.height}px`,
      }}
    >
      <span ref={shadow} class="demo-show-figure-shadow" />
      <canvas
        ref={canvas}
        class="absolute inset-0 size-full"
        classList={{ invisible: flat() }}
      />
      <Show when={flat()}>
        <PersonaAvatar class="absolute top-1/2 left-1/2 size-28 -translate-1/2 text-5xl shadow-overlay" />
      </Show>
    </div>
  );
}
