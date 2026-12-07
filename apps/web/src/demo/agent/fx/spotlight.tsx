// The spotlight on what the agent works on: a rounded cut-out that follows
// the element, the rest of the window dimmed softly, a verb beside it, and
// the pulse and the rising number that mark a result. Drawn from boxes the
// layer measured; nothing here reads the page.
import { t } from '@app/lib/i18n';
import ArrowSquareOutIcon from '@icon/system/regular/arrow-square-out.svg';
import CursorIcon from '@icon/system/regular/cursor.svg';
import EyeIcon from '@icon/system/regular/eye.svg';
import HandIcon from '@icon/system/regular/hand.svg';
import KeyboardIcon from '@icon/system/regular/keyboard.svg';
import { createMemo, For, Match, Show, Switch } from 'solid-js';
import type { Box, LabelPlacement } from './geometry';
import type { FxVerb } from './verb';

export type Cutout = Box & { radius: number };

function place(box: { left: number; top: number }): string {
  return `translate3d(${box.left}px, ${box.top}px, 0)`;
}

function verbText(verb: FxVerb): string {
  if (verb === 'point') return t('demo.agentFxVerbPoint');
  if (verb === 'click') return t('demo.agentFxVerbClick');
  if (verb === 'tap') return t('demo.agentFxVerbTap');
  if (verb === 'open') return t('demo.agentFxVerbOpen');
  if (verb === 'type') return t('demo.agentFxVerbType');
  if (verb === 'write') return t('demo.agentFxVerbWrite');
  return t('demo.agentFxVerbDrag');
}

function VerbIcon(props: { verb: FxVerb }) {
  return (
    <Switch fallback={<CursorIcon class="size-3.5 shrink-0" />}>
      <Match when={props.verb === 'point'}>
        <EyeIcon class="size-3.5 shrink-0" />
      </Match>
      <Match when={props.verb === 'open'}>
        <ArrowSquareOutIcon class="size-3.5 shrink-0" />
      </Match>
      <Match when={props.verb === 'type' || props.verb === 'write'}>
        <KeyboardIcon class="size-3.5 shrink-0" />
      </Match>
      <Match when={props.verb === 'tap' || props.verb === 'drag'}>
        <HandIcon class="size-3.5 shrink-0" />
      </Match>
    </Switch>
  );
}

export function Spotlight(props: {
  /**
   * The agent is working. Once it is not (the run ended, was stopped, paused
   * or taken over) nothing of the spotlight stays on the page, not even to
   * fade out: the screen is the visitor's.
   */
  live: boolean;
  /** The cut-out; undefined fades the spotlight out where it was. */
  cutout: Cutout | undefined;
  /** False only frames the element: it fills the window, dimming says nothing. */
  dim: boolean;
  /** Changes when the agent turns to another element: the frame lands anew. */
  targetId: number;
  verb: FxVerb;
  /** Where the verb goes; undefined until its size is known. */
  label: LabelPlacement | undefined;
  labelRef: (element: HTMLElement) => void;
}) {
  // The last cut-out stays in place while the spotlight fades out between
  // two steps of a run that goes on.
  const drawn = createMemo<Cutout | undefined>((previous) =>
    props.live ? (props.cutout ?? previous) : undefined
  );
  const shown = () => props.cutout !== undefined;

  return (
    <Show when={drawn()}>
      {(cutout) => (
        <>
          {/* Clipped to the window: the dim is the cut-out's shadow, and
              nothing of it needs drawing beyond the window's edge. */}
          <div class="pointer-events-none fixed inset-0 overflow-hidden">
            <div
              data-demo-fx-spotlight
              data-shown={shown() ? '' : undefined}
              data-dim={props.dim ? '' : undefined}
              class="demo-fx-spot absolute top-0 left-0"
              style={{
                width: `${cutout().width}px`,
                height: `${cutout().height}px`,
                'border-radius': `${cutout().radius}px`,
                transform: place(cutout()),
              }}
            >
              <For each={[props.targetId]}>
                {() => (
                  <span class="demo-fx-spot-ring absolute inset-0 rounded-[inherit] border-2 border-accent" />
                )}
              </For>
            </div>
          </div>
          <div
            ref={props.labelRef}
            data-demo-fx-verb={props.verb}
            data-shown={shown() && props.label ? '' : undefined}
            class="demo-fx-verb pointer-events-none fixed top-0 left-0 flex items-center gap-1.5 rounded-full bg-button-accent-bg px-2.5 py-1 text-[13px] leading-5 font-semibold whitespace-nowrap text-button-accent-ink shadow-control"
            style={{ transform: place(props.label ?? cutout()) }}
          >
            <VerbIcon verb={props.verb} />
            {verbText(props.verb)}
          </div>
        </>
      )}
    </Show>
  );
}

/**
 * The new or changed item: a frame that pulses once around it, or a ring
 * where it is when it is too large to frame (`focusMark`).
 */
export function ResultPulse(props: {
  id: number | undefined;
  box: (Box & { ring?: boolean }) | undefined;
}) {
  const marked = () => (props.id !== undefined && props.box ? [props.id] : []);

  return (
    <For each={marked()}>
      {() => (
        <Show when={props.box}>
          {(box) => (
            // Placed by the outer element; the inner one pulses. One element
            // doing both would let the pulse's transform replace the place.
            <div
              data-demo-fx-result
              class="pointer-events-none fixed top-0 left-0"
              style={{
                transform: place({ left: box().left - 4, top: box().top - 4 }),
              }}
            >
              <div
                data-ring={box().ring ? '' : undefined}
                class="demo-fx-result border-2 border-accent bg-accent/10"
                classList={{
                  'rounded-full': box().ring === true,
                  'rounded-xl': box().ring !== true,
                }}
                style={{
                  width: `${box().width + 8}px`,
                  height: `${box().height + 8}px`,
                }}
              />
            </div>
          )}
        </Show>
      )}
    </For>
  );
}

/** A counter that went up: the amount rises from its corner. */
export function Gain(props: {
  id: number | undefined;
  amount: number;
  box: Box | undefined;
}) {
  const marked = () => (props.id !== undefined && props.box ? [props.id] : []);

  return (
    <For each={marked()}>
      {() => (
        <Show when={props.box}>
          {(box) => (
            <div
              class="pointer-events-none fixed top-0 left-0"
              style={{
                transform: place({
                  left: box().left + box().width - 4,
                  top: box().top - 14,
                }),
              }}
            >
              <span
                data-demo-fx-gain
                class="demo-fx-gain block rounded-full bg-button-accent-bg px-2 py-0.5 text-xs font-semibold tabular-nums text-button-accent-ink shadow-control"
              >
                {t('demo.agentFxGain', { count: props.amount })}
              </span>
            </div>
          )}
        </Show>
      )}
    </For>
  );
}
