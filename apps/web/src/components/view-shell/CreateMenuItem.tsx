import CheckIcon from '@icon/system/regular/check.svg';
import { cn, Dropdown } from '@ui';
import {
  type Component,
  type ComponentProps,
  createUniqueId,
  splitProps,
} from 'solid-js';

type CreateMenuChoice = {
  icon: Component<{ class?: string }>;
  title: string;
  description: string;
};

/**
 * Icon, title, and description shared by every creation choice. Without
 * `singleLine` the markup is main's, class strings included.
 */
function CreateMenuChoiceBody(
  props: CreateMenuChoice & { descriptionId: string; singleLine?: boolean }
) {
  return (
    <>
      <props.icon
        class={
          props.singleLine
            ? 'size-(--sidebar-icon-size) shrink-0'
            : 'mt-0.5 size-5 shrink-0'
        }
      />
      <span
        class={
          props.singleLine
            ? 'flex min-w-0 flex-1 items-center gap-3'
            : 'flex min-w-0 flex-1 flex-col gap-1'
        }
      >
        <span class={props.singleLine ? 'shrink-0' : undefined}>
          {props.title}
        </span>
        <span
          id={props.descriptionId}
          class={
            props.singleLine
              ? 'min-w-0 truncate font-[family-name:Inter_Variable,sans-serif] text-xs font-normal text-ink-placeholder'
              : 'whitespace-normal font-[family-name:Inter_Variable,sans-serif] text-xs font-normal text-ink-extra-muted'
          }
        >
          {props.description}
        </span>
      </span>
    </>
  );
}

/** Creation choices with a concise explanation of when to use each one. */
export function CreateMenuItem(
  props: ComponentProps<typeof Dropdown.Item> &
    CreateMenuChoice & {
      /** Title and description share one row. The description truncates instead of wrapping. */
      singleLine?: boolean;
    }
) {
  const [local, rest] = splitProps(props, [
    'icon',
    'title',
    'description',
    'class',
    'singleLine',
  ]);
  const descriptionId = createUniqueId();
  return (
    <Dropdown.Item
      {...rest}
      aria-label={local.title}
      aria-describedby={descriptionId}
      class={cn(
        local.singleLine ? 'gap-3' : 'items-start gap-3 py-3',
        local.class
      )}
    >
      <CreateMenuChoiceBody
        icon={local.icon}
        title={local.title}
        description={local.description}
        descriptionId={descriptionId}
        singleLine={local.singleLine}
      />
    </Dropdown.Item>
  );
}

/** A creation choice picked inside a `Dropdown.RadioGroup`, checked when selected. */
export function CreateMenuRadioItem(
  props: ComponentProps<typeof Dropdown.RadioItem> & CreateMenuChoice
) {
  const [local, rest] = splitProps(props, [
    'icon',
    'title',
    'description',
    'class',
  ]);
  const descriptionId = createUniqueId();
  return (
    <Dropdown.RadioItem
      {...rest}
      aria-label={local.title}
      aria-describedby={descriptionId}
      class={cn('items-start gap-3 py-3', local.class)}
    >
      <CreateMenuChoiceBody
        icon={local.icon}
        title={local.title}
        description={local.description}
        descriptionId={descriptionId}
      />
      <Dropdown.ItemIndicator class="mt-0.75 shrink-0">
        <CheckIcon class="size-3.5 text-accent" />
      </Dropdown.ItemIndicator>
    </Dropdown.RadioItem>
  );
}
