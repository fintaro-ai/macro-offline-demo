import { Popover } from '@kobalte/core/popover';
import { Button, ColorPicker, Layer } from '@ui';
import { For, type JSX, onCleanup, Show } from 'solid-js';
import { isColorHex, toHex } from '../../engine';
import type { ColorHex } from '../../engine/types';
import { ColorDot, SwatchButton } from './swatch';

/**
 * Coalesces a drag's many changes into one per frame: every change applies
 * the kit to the whole app, which takes a few milliseconds.
 */
function createFrameCommit(commit: (value: ColorHex) => void) {
  let pending: ColorHex | undefined;
  let frame: number | undefined;
  onCleanup(() => {
    if (frame !== undefined) cancelAnimationFrame(frame);
  });
  return (value: ColorHex) => {
    pending = value;
    if (frame !== undefined) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      if (pending) commit(pending);
      pending = undefined;
    });
  };
}

/**
 * A color control: a swatch button that opens the app's color picker (field,
 * hue, hex input) with the kit's own colors as quick picks. Changes apply
 * live while dragging.
 */
export function ColorPopover(props: {
  value: ColorHex;
  /** Names the control, e.g. "Edit Primary color". */
  label: string;
  onChange: (value: ColorHex) => void;
  /** Quick picks shown under the picker. */
  swatches?: readonly ColorHex[];
  disabled?: boolean;
  /** Shows the hex value beside the swatch. */
  showValue?: boolean;
  size?: 'sm' | 'md';
  trigger?: JSX.Element;
}) {
  const commit = createFrameCommit((value) => props.onChange(value));
  const change = (value: string) => {
    const hex = toHex(value);
    if (hex && isColorHex(hex) && hex !== props.value) commit(hex);
  };

  return (
    <Popover placement="bottom-start" gutter={6}>
      <Popover.Trigger
        as={Button}
        variant="secondary"
        size={props.size ?? 'sm'}
        aria-label={props.label}
        disabled={props.disabled}
        class="min-w-0"
      >
        <Show when={props.trigger} fallback={<ColorDot color={props.value} />}>
          {props.trigger}
        </Show>
        <Show when={props.showValue}>
          <span class="font-mono text-xs uppercase">{props.value}</span>
        </Show>
      </Popover.Trigger>
      <Popover.Portal>
        <Layer depth={3}>
          <Popover.Content class="z-modal">
            <div
              role="dialog"
              aria-label={props.label}
              class="flex w-64 max-w-[calc(100vw-2rem)] flex-col gap-3 menu-surface p-3"
            >
              <ColorPicker.Root
                value={props.value}
                onChange={change}
                onChangeEnd={change}
                class="flex flex-col gap-3"
              >
                <ColorPicker.Field />
                <ColorPicker.HueTrack />
                <div class="flex items-center gap-2">
                  <ColorPicker.Preview />
                  <ColorPicker.Input />
                </div>
              </ColorPicker.Root>
              <Show when={props.swatches?.length}>
                <div class="flex flex-wrap gap-0.5">
                  <For each={props.swatches}>
                    {(swatch) => (
                      <SwatchButton
                        color={swatch}
                        label={swatch}
                        selected={swatch === props.value}
                        onClick={() => props.onChange(swatch)}
                      />
                    )}
                  </For>
                </div>
              </Show>
            </div>
          </Popover.Content>
        </Layer>
      </Popover.Portal>
    </Popover>
  );
}
