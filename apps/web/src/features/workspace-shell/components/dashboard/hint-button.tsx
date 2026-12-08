import { Tooltip } from '@ui/components/Tooltip';
import { cn } from '@ui/utils/classname';
import type { JSX } from 'solid-js';

/** An icon button of the command bar, its label as a tooltip. */
export function HintButton(props: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  class?: string;
  children: JSX.Element;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        as="button"
        type="button"
        class={cn('ws-btn ws-btn-ghost !px-2.5', props.class)}
        aria-label={props.label}
        aria-pressed={props.pressed}
        disabled={props.disabled}
        onClick={() => props.onClick()}
      >
        {props.children}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content>{props.label}</Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
