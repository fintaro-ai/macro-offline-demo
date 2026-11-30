import { Button, cn } from '@ui';

/** A color sample: a small rounded square with a hairline edge. */
export function ColorDot(props: {
  color: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  class?: string;
}) {
  return (
    <span
      aria-hidden="true"
      class={cn(
        'inline-block shrink-0 rounded-[5px] border border-ink/10',
        props.size === 'xs' && 'size-3',
        (props.size === undefined || props.size === 'sm') && 'size-4',
        props.size === 'md' && 'size-6',
        props.size === 'lg' && 'size-9 rounded-lg',
        props.class
      )}
      style={{ background: props.color }}
    />
  );
}

/** A color that does something when pressed: pick it, copy it, use it. */
export function SwatchButton(props: {
  color: string;
  label: string;
  selected?: boolean;
  size?: 'sm' | 'md';
  onClick: () => void;
}) {
  return (
    <Button
      variant="ghost"
      size={props.size === 'md' ? 'icon-md' : 'icon-sm'}
      aria-label={props.label}
      aria-pressed={props.selected}
      tooltip={props.color}
      onClick={() => props.onClick()}
    >
      <ColorDot color={props.color} size={props.size === 'md' ? 'md' : 'sm'} />
    </Button>
  );
}
