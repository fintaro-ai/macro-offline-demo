// What moves with the agent's cursor beyond its arrow: a trail while it
// flies fast, a ring that closes in before a press, a dot under the press,
// a caret with a soft pulse where text is typed, and the ghost of a dragged
// item. The arrow, its name tag and the ripple are `ui/cursor.tsx`.
import { createEffect, createMemo, For, on, Show } from 'solid-js';
import type { Box } from './geometry';
import { trailStrength } from './motion';

const TRAIL_DOTS = 5;
/** Every dot follows this many frames behind the one before it. */
const TRAIL_SPACING = 2;
/** A frame that took longer than this was a pause, not a fast move. */
const LONGEST_MOVE_FRAME_MS = 80;

type Sample = { x: number; y: number; at: number };

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Dots behind a fast cursor, placed from where it was a few frames ago. */
function Trail(props: { x: number; y: number; resting: boolean }) {
  const dots: HTMLSpanElement[] = [];
  const samples: Sample[] = [];

  createEffect(
    on(
      () => [props.x, props.y] as const,
      ([x, y]) => {
        const now = performance.now();
        const previous = samples[0];
        samples.unshift({ x, y, at: now });
        samples.length = Math.min(
          samples.length,
          TRAIL_DOTS * TRAIL_SPACING + 1
        );
        if (!previous) return;

        const elapsed = now - previous.at;
        const moved = Math.hypot(x - previous.x, y - previous.y);
        const fast = elapsed > 0 && elapsed < LONGEST_MOVE_FRAME_MS;
        const strength = fast ? trailStrength(moved / elapsed) : 0;

        for (const [index, dot] of dots.entries()) {
          const sample = samples[(index + 1) * TRAIL_SPACING];
          const fade = 0.45 - index * 0.08;
          dot.style.opacity = sample ? String(strength * fade) : '0';
          if (!sample) continue;
          const size = 1 - index * 0.13;
          dot.style.transform = `translate3d(${sample.x}px, ${sample.y}px, 0) scale(${size})`;
        }
      }
    )
  );

  // A cursor at rest sends no more positions: its trail leaves by itself.
  createEffect(
    on(
      () => props.resting,
      (resting) => {
        if (!resting) return;
        samples.length = 0;
        for (const dot of dots) dot.style.opacity = '0';
      }
    )
  );

  return (
    <For each={Array.from({ length: TRAIL_DOTS })}>
      {() => (
        <span
          ref={(element) => dots.push(element)}
          class="demo-fx-trail pointer-events-none fixed -top-1.5 -left-1.5 size-3 rounded-full bg-accent"
        />
      )}
    </For>
  );
}

/** A copy of the dragged item, without ids that would exist twice. */
function ghostOf(element: Element): Node {
  const copy = element.cloneNode(true);
  if (copy instanceof Element) {
    copy.removeAttribute('id');
    for (const part of copy.querySelectorAll('[id]'))
      part.removeAttribute('id');
  }
  return copy;
}

export function CursorFx(props: {
  x: number;
  y: number;
  kind: 'mouse' | 'touch';
  presses: number;
  /** The cursor rests on something it is about to press. */
  aiming: boolean;
  resting: boolean;
  /** Where the next typed character appears. */
  caret: Box | undefined;
  carried: Element | undefined;
  /** Where the dragged item lay. */
  carriedFrom: Box | undefined;
}) {
  const pressed = () => (props.presses > 0 ? [props.presses] : []);
  const ghost = createMemo(() => props.carried && ghostOf(props.carried));

  return (
    <>
      <Show when={props.kind === 'mouse' && !prefersReducedMotion()}>
        <Trail x={props.x} y={props.y} resting={props.resting} />
      </Show>

      <Show when={ghost() && props.carriedFrom}>
        {(from) => (
          <>
            <div
              class="pointer-events-none fixed top-0 left-0 rounded-lg border-2 border-dashed border-accent/60"
              style={{
                width: `${from().width}px`,
                height: `${from().height}px`,
                transform: `translate3d(${from().left}px, ${from().top}px, 0)`,
              }}
            />
            <div
              data-demo-fx-ghost
              class="pointer-events-none fixed top-0 left-0"
              style={{
                transform: `translate3d(${props.x + 10}px, ${props.y + 12}px, 0)`,
              }}
            >
              <div
                class="demo-fx-ghost overflow-hidden rounded-lg bg-surface shadow-control"
                style={{
                  width: `${from().width}px`,
                  height: `${from().height}px`,
                }}
              >
                {ghost()}
              </div>
            </div>
          </>
        )}
      </Show>

      <div
        class="pointer-events-none fixed top-0 left-0"
        style={{ transform: `translate3d(${props.x}px, ${props.y}px, 0)` }}
      >
        <Show when={props.aiming}>
          <span
            data-demo-fx-aim
            class="demo-fx-aim absolute top-0 left-0 size-9 rounded-full border-2 border-accent"
          />
        </Show>
        <For each={pressed()}>
          {() => (
            <span class="demo-fx-press absolute top-0 left-0 size-7 rounded-full bg-accent" />
          )}
        </For>
      </div>

      <Show when={props.caret}>
        {(caret) => (
          <div
            data-demo-fx-caret
            class="pointer-events-none fixed top-0 left-0"
            style={{
              transform: `translate3d(${caret().left}px, ${caret().top}px, 0)`,
            }}
          >
            <span
              class="absolute -left-px w-[3px] rounded-full bg-accent"
              style={{ height: `${caret().height}px` }}
            />
            <span
              class="demo-fx-caret-pulse absolute -left-3 size-6 rounded-full bg-accent/40"
              style={{ top: `${caret().height / 2 - 12}px` }}
            />
          </div>
        )}
      </Show>
    </>
  );
}
