// The agent's cursor over the page: a soft, rounded arrow with a name tag in
// the brand colour (a tap ring on touch), the ripple of each press, and the
// speech bubble beside it. What the agent is doing shows in the pointer's
// shape (`fx/pose.ts`, `agent.css`), not only in where it is. Nothing here
// takes pointer events.
import { t } from '@app/lib/i18n';
import CheckIcon from '@icon/system/regular/check.svg';
import { cn } from '@ui';
import {
  createSignal,
  For,
  Match,
  onCleanup,
  onMount,
  Show,
  Switch,
} from 'solid-js';
import { fxCues } from '../fx/cues';
import { type CursorPose, poseOf, tagSide } from '../fx/pose';
import { usePersona } from '../persona/context';
import type { StageState } from '../runtime/stage';
import { StreamedText } from './streamed-text';
import './agent.css';

const BUBBLE_WIDTH = 320;
const EDGE = 12;
const BUBBLE_GAP = 22;
/** Below the cursor the bubble also clears the name tag. */
const BELOW_GAP = 50;

type Size = { width: number; height: number };

function createWindowSize() {
  const read = (): Size => ({
    width: window.innerWidth,
    height: window.innerHeight,
  });
  const [size, setSize] = createSignal(read());
  onMount(() => {
    const update = () => setSize(read());
    window.addEventListener('resize', update);
    onCleanup(() => window.removeEventListener('resize', update));
  });
  return size;
}

/**
 * Where the bubble goes: beside the cursor when there is room (right, else
 * left), else centred on it; below it in the upper part of the window, above
 * it further down, so it never covers what the cursor points at.
 */
export function bubblePlacement(
  cursor: { x: number; y: number },
  size: Size
): { left: number; width: number; top?: number; bottom?: number } {
  const width = Math.min(BUBBLE_WIDTH, size.width - EDGE * 2);
  const fitsRight = cursor.x + BUBBLE_GAP + width <= size.width - EDGE;
  const fitsLeft = cursor.x - BUBBLE_GAP - width >= EDGE;

  let left = cursor.x - width / 2;
  if (fitsRight) left = cursor.x + BUBBLE_GAP;
  else if (fitsLeft) left = cursor.x - BUBBLE_GAP - width;
  left = Math.min(Math.max(left, EDGE), size.width - width - EDGE);

  const below = cursor.y < size.height * 0.6;
  return below
    ? { left, width, top: cursor.y + BELOW_GAP }
    : { left, width, bottom: size.height - cursor.y + BUBBLE_GAP };
}

/**
 * Alternates with every press (or slip), so its animation (`agent.css`)
 * starts again each time; undefined before the first.
 */
function mark(count: number): 'a' | 'b' | undefined {
  if (count === 0) return undefined;
  return count % 2 === 1 ? 'a' : 'b';
}

function Ripples(props: { presses: number }) {
  // One element per press, so a second press restarts the animation.
  const recent = () => (props.presses > 0 ? [props.presses] : []);
  return (
    <For each={recent()}>
      {() => (
        <span class="demo-agent-ripple absolute top-0 left-0 size-14 rounded-full border-2 border-accent bg-accent/15" />
      )}
    </For>
  );
}

/**
 * A rounded arrow: one path, drawn twice with round joins, first as the
 * outline in the surface colour, then filled in the brand colour.
 */
const ARROW = 'M5.5 4.8 20.2 11l-6.8 2.3-2.2 6.9L5.5 4.8Z';

function Arrow() {
  return (
    <svg
      viewBox="0 0 28 28"
      class="demo-agent-arrow absolute -top-[2.5px] -left-[3px] size-7 overflow-visible"
      fill="none"
      stroke-linejoin="round"
    >
      <path d={ARROW} class="stroke-surface" stroke-width="6.5" />
      <path d={ARROW} class="fill-accent stroke-accent" stroke-width="3.5" />
    </svg>
  );
}

/** A finger on a phone: a ring that closes on a press and fills while it holds. */
function TapRing() {
  return (
    <span class="demo-agent-tap absolute top-0 left-0 size-10 -translate-1/2">
      <span class="demo-agent-tap-ring absolute inset-0 rounded-full border-2 border-accent bg-accent/20 shadow-control" />
      <span class="demo-agent-tap-hold absolute inset-0 rounded-full bg-accent/35" />
      <span class="demo-agent-tap-dot absolute inset-3 rounded-full bg-accent" />
    </span>
  );
}

/** When each of the five dots brightens within a cycle, as the app's working dots do. */
const DOT_OFFSETS_MS = [null, 0, null, 560, 280, 840, null, 1120, null];
const DOT_CYCLE_MS = 1400;

/**
 * The app's sign for an agent at work (`WorkingDots`: the same keyframes),
 * in the colour of the text around it.
 */
function WorkingSign() {
  return (
    <span
      aria-hidden="true"
      class="agent-working-twirl grid size-[11px] shrink-0 grid-cols-3 gap-px"
    >
      <For each={DOT_OFFSETS_MS}>
        {(offset) => (
          <Show when={offset !== null} fallback={<span />}>
            <span
              class="agent-working-dot size-[3px] rounded-full bg-current"
              style={{
                'animation-delay': `${(offset ?? 0) - DOT_CYCLE_MS}ms`,
              }}
            />
          </Show>
        )}
      </For>
    </span>
  );
}

/** How far right of the pointer's tip the tag starts, for an arrow and a finger. */
const MOUSE_TAG_OFFSET = 15;
const TOUCH_TAG_OFFSET = 16;
/** Turned to the left, the arrow's body no longer sits between tip and tag. */
const TAG_TIP_SHIFT = 9;
/** The tag's width before it was measured. */
const TAG_WIDTH_GUESS = 96;

/**
 * Who moves the cursor, always declared as an AI, or whose part it shows, and
 * a sign of what it does.
 */
function NameTag(props: {
  pose: CursorPose;
  touch: boolean;
  /** Where the pointer is and how wide the window: the tag stays inside it. */
  x: number;
  windowWidth: number;
}) {
  const persona = usePersona();
  const busy = () => props.pose === 'thinking' || props.pose === 'waiting';
  const [width, setWidth] = createSignal(TAG_WIDTH_GUESS);
  let tag: HTMLSpanElement | undefined;
  onMount(() => {
    if (!tag) return;
    const observer = new ResizeObserver(() => {
      if (tag) setWidth(tag.offsetWidth);
    });
    observer.observe(tag);
    onCleanup(() => observer.disconnect());
  });
  const offset = () => (props.touch ? TOUCH_TAG_OFFSET : MOUSE_TAG_OFFSET);
  const side = () => tagSide(props.x, width(), props.windowWidth, offset());
  return (
    <span
      ref={tag}
      data-demo-agent-tag={side()}
      class={cn(
        'demo-agent-tag absolute flex items-center gap-1.5 rounded-full leading-none font-medium whitespace-nowrap shadow-control ring-1 ring-surface/70',
        fxCues.viewersPart
          ? 'h-6 bg-ink px-2.5 text-sm text-surface'
          : 'h-5 bg-button-accent-bg px-2 text-xs text-button-accent-ink',
        props.touch ? 'top-6' : 'top-[22px]'
      )}
      style={
        side() === 'right'
          ? { left: `${offset()}px` }
          : { right: `${offset() - (props.touch ? 0 : TAG_TIP_SHIFT)}px` }
      }
    >
      {fxCues.viewersPart
        ? t('demo.agentViewersPart', { name: persona().name })
        : t('demo.fintaroCursorTag', { name: persona().name })}
      <Switch>
        <Match when={busy()}>
          <WorkingSign />
        </Match>
        <Match when={props.pose === 'done'}>
          <CheckIcon class="demo-agent-check size-3 shrink-0" />
        </Match>
      </Switch>
    </span>
  );
}

export function AgentCursor(props: { stage: StageState }) {
  const size = createWindowSize();
  const placement = () => bubblePlacement(props.stage, size());
  const pose = () =>
    poseOf({
      moving: props.stage.moving,
      pressing: props.stage.pressing,
      dragging: fxCues.carried !== undefined,
      typing: props.stage.typing,
      thinking: props.stage.thinking,
      waiting: props.stage.waiting !== undefined,
      aiming: props.stage.intent === 'press' && props.stage.focus !== undefined,
      done: props.stage.done,
    });
  // What the agent waits for takes the place of an older remark.
  const remark = () => props.stage.waiting || props.stage.note;
  // Taken up, nothing said yet: the bubble shows that it is thinking.
  const thinkingAloud = () => props.stage.thinking && !props.stage.bubble;

  return (
    <Show when={props.stage.visible}>
      <div
        data-demo-agent-cursor={props.stage.kind}
        data-pose={pose()}
        data-press={mark(props.stage.presses)}
        data-slip={mark(props.stage.slips)}
        aria-hidden="true"
        class="pointer-events-none fixed top-0 left-0"
        style={{
          transform: `translate3d(${props.stage.x}px, ${props.stage.y}px, 0)`,
        }}
      >
        <Ripples presses={props.stage.presses} />
        <span class="demo-agent-float absolute top-0 left-0">
          <span
            class="demo-agent-lean absolute top-0 left-0"
            style={{ transform: `rotate(${props.stage.lean}deg)` }}
          >
            <span class="demo-agent-body absolute top-0 left-0">
              <Show when={props.stage.kind === 'mouse'} fallback={<TapRing />}>
                <Arrow />
              </Show>
            </span>
          </span>
          <NameTag
            pose={pose()}
            touch={props.stage.kind === 'touch'}
            x={props.stage.x}
            windowWidth={size().width}
          />
        </span>
      </div>
      <Show when={props.stage.bubble !== undefined || thinkingAloud()}>
        <div
          data-demo-agent-bubble
          role="status"
          aria-live="polite"
          class="menu-surface pointer-events-none fixed flex flex-col gap-1 rounded-xl p-3 text-sm leading-5 text-ink"
          style={{
            left: `${placement().left}px`,
            width: `${placement().width}px`,
            top:
              placement().top === undefined ? 'auto' : `${placement().top}px`,
            bottom:
              placement().bottom === undefined
                ? 'auto'
                : `${placement().bottom}px`,
          }}
        >
          <Show
            when={props.stage.bubble}
            fallback={
              <p class="flex items-center gap-2 text-ink-muted">
                <WorkingSign />
                {t('demo.agentTakenUp')}
              </p>
            }
          >
            {(words) => <StreamedText text={words()} />}
          </Show>
          <Show when={remark()}>
            {(note) => <p class="text-xs text-ink-muted">{note()}</p>}
          </Show>
        </div>
      </Show>
    </Show>
  );
}
