import { Slider } from '@ui';
import { onCleanup } from 'solid-js';

/**
 * A slider with its label and current value. Changes reach the kit at most
 * once per frame while dragging, since each one restyles the whole app.
 */
export function LabeledSlider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  valueText: string;
  onChange: (value: number) => void;
  disabled?: boolean;
  class?: string;
}) {
  let pending: number | undefined;
  let frame: number | undefined;
  onCleanup(() => {
    if (frame !== undefined) cancelAnimationFrame(frame);
  });
  const change = (values: number[]) => {
    pending = values[0];
    if (frame !== undefined) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      if (pending !== undefined && pending !== props.value)
        props.onChange(pending);
      pending = undefined;
    });
  };

  return (
    <Slider
      value={[props.value]}
      onChange={change}
      minValue={props.min}
      maxValue={props.max}
      step={props.step}
      disabled={props.disabled}
      class={props.class ?? 'flex w-full flex-col gap-2'}
    >
      <div class="flex justify-between gap-3 text-sm">
        <Slider.Label class="text-ink">{props.label}</Slider.Label>
        <span class="tabular-nums text-ink-muted">{props.valueText}</span>
      </div>
      <Slider.Track>
        <Slider.Fill />
        <Slider.Thumb aria-label={props.label} aria-valuetext={props.valueText}>
          <Slider.Input />
        </Slider.Thumb>
      </Slider.Track>
    </Slider>
  );
}
