import { AgentThinking } from '@app/features/agent-activity/agent-activity';
import { t } from '@app/lib/i18n';
import {
  type AwaitDecoratorProps,
  PENDING_REPLY_TEXT,
} from '@macro-inc/lexical-core';
import { type Component, Show } from 'solid-js';

export const Await: Component<AwaitDecoratorProps> = (props) => {
  return (
    // A chat agent's running reply reads as the working line its runs use.
    <Show when={props.text !== PENDING_REPLY_TEXT} fallback={<AgentThinking />}>
      <span
        class="animate-pulse text-current/50 select-none bg-current/5 rounded-xs"
        inert
        data-await-id={props.awaitId}
      >
        {props.text ?? t('coreUi.waiting')}
      </span>
    </Show>
  );
};
