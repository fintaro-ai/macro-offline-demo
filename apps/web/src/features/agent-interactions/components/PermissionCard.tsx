import Lightning from '@icon/system/regular/lightning.svg';
import ShieldCheck from '@icon/system/regular/shield-check.svg';
import { Button, Card, Item } from '@ui';

import { Show } from 'solid-js';
import type { StopAskingAction } from '../context/interaction';
import {
  PermissionOptions,
  type PermissionOptionsProps,
} from './PermissionOptions';

/** A pending decision, with the action separated from its approval controls. */
export function PermissionCard(
  props: PermissionOptionsProps & {
    action?: string;
    detail?: string;
    canAnswer: boolean;
    stopAsking?: StopAskingAction;
  }
) {
  return (
    <Card
      variant="filled"
      depth={3}
      role="region"
      aria-label="Permission request"
      class="overflow-hidden"
    >
      <Card.Header>
        <Item class="items-start gap-3 border-0 p-0">
          <Item.Media>
            <ShieldCheck />
          </Item.Media>
          <Item.Content class="gap-0.5">
            <Card.Title>Approval needed</Card.Title>
            <Card.Description class="leading-5">
              {props.canAnswer
                ? 'Review this action before the agent continues.'
                : 'Waiting for a session editor to approve this action.'}
            </Card.Description>
          </Item.Content>
        </Item>
      </Card.Header>
      <Show when={props.action || props.detail}>
        <Card variant="filled" offset={1} class="mx-3 px-3 py-2.5">
          <Show when={props.action}>
            <div class="text-xs font-medium text-ink-muted [overflow-wrap:anywhere]">
              {props.action}
            </div>
          </Show>
          <Show when={props.detail}>
            <pre class="mt-1 max-h-32 overflow-y-auto font-mono text-xs leading-5 whitespace-pre-wrap [overflow-wrap:anywhere]">
              {props.detail}
            </pre>
          </Show>
        </Card>
      </Show>
      <div class="p-3">
        <Show when={props.canAnswer}>
          <PermissionOptions
            options={props.options}
            disabled={props.disabled || props.stopAsking?.running}
            onSelect={props.onSelect}
          />
        </Show>
      </div>
      {/* Set apart from the per-tool choices: this changes the runtime, not
          one tool's approval. */}
      <Show when={props.canAnswer && props.stopAsking}>
        {(stopAsking) => (
          <div class="border-t border-edge-muted px-3 py-2">
            <Button
              type="button"
              size="sm"
              variant="danger-ghost"
              class="h-auto max-w-full whitespace-normal py-1.5 text-left"
              loading={stopAsking().running}
              disabled={props.disabled}
              onClick={() => stopAsking().onSelect()}
            >
              <Lightning class="size-3.5 shrink-0" />
              Allow, and stop asking on this runtime
            </Button>
          </div>
        )}
      </Show>
    </Card>
  );
}
