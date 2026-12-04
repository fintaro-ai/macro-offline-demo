// The agent's cursor over the page: an arrow with a name tag in the brand
// colour (a tap ring on touch), the ripple of each press, and the speech
// bubble beside it. Nothing here takes pointer events.
import { t } from '@app/lib/i18n';
import { cn } from '@ui';
import { createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import { usePersona } from '../persona/context';
import type { StageState } from '../runtime/stage';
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
 * Alternates with every press, so the press animation (`fx/fx.css`) starts
 * again each time; undefined before the first press.
 */
function pressMark(presses: number): 'a' | 'b' | undefined {
  if (presses === 0) return undefined;
  return presses % 2 === 1 ? 'a' : 'b';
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

export function AgentCursor(props: { stage: StageState }) {
  const size = createWindowSize();
  const persona = usePersona();
  const placement = () => bubblePlacement(props.stage, size());

  return (
    <Show when={props.stage.visible}>
      <div
        data-demo-agent-cursor={props.stage.kind}
        data-press={pressMark(props.stage.presses)}
        aria-hidden="true"
        class="pointer-events-none fixed top-0 left-0"
        style={{
          transform: `translate3d(${props.stage.x}px, ${props.stage.y}px, 0)`,
        }}
      >
        <Ripples presses={props.stage.presses} />
        <Show
          when={props.stage.kind === 'mouse'}
          fallback={
            <span class="absolute top-0 left-0 size-9 -translate-1/2 rounded-full border-2 border-accent bg-accent/20" />
          }
        >
          <svg
            viewBox="0 0 24 24"
            class="absolute top-0 left-0 size-6 drop-shadow-sm"
            fill="none"
          >
            <path
              d="M3 2.5 19.5 10l-7 2.2L10 19.5 3 2.5Z"
              class="fill-accent stroke-surface"
              stroke-width="1.5"
              stroke-linejoin="round"
            />
          </svg>
        </Show>
        <span
          class={cn(
            'absolute rounded-full bg-button-accent-bg px-2 py-0.5 text-xs font-medium whitespace-nowrap text-button-accent-ink shadow-control',
            props.stage.kind === 'mouse' ? 'top-5 left-4' : 'top-6 left-3'
          )}
        >
          {t('demo.fintaroCursorTag', { name: persona().name })}
        </span>
      </div>
      <Show when={props.stage.bubble}>
        {(text) => (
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
            <p>{text()}</p>
            <Show when={props.stage.note}>
              {(note) => <p class="text-xs text-ink-muted">{note()}</p>}
            </Show>
          </div>
        )}
      </Show>
    </Show>
  );
}
