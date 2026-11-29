import { TextShimmer } from '@app/features/block-agent/ui';
import { t } from '@app/lib/i18n';
import { useSessionActivity } from '@core/agent-session/session-activity';
import { openExternalUrl } from '@core/util/url';
import type { AgentSessionEntity } from '@entity';
import FilledSparkleIcon from '@icon/system/fill/sparkle-fill.svg?component-solid';
import ArchiveIcon from '@icon/system/regular/archive.svg';
import RoutineIcon from '@icon/system/regular/clock-clockwise.svg';
import SparkleIcon from '@icon/system/regular/sparkle.svg';
import { isSessionArchived } from '@service-agent-harness/session-archive';
import { children, type JSX, Show } from 'solid-js';
import {
  AgentSessionCodeDetails,
  AgentSessionPullRequestStatus,
} from '../components/AgentSessionCodeDetails';
import {
  AgentSessionRow,
  AgentSessionStatusIndicator,
} from '../components/AgentSessionRow';
import { kindForHarness, modeForKind, systemBotKind } from '../core/agent-kind';
import { conversationState } from '../core/conversation-state';
import { compactAge } from '../core/format-age';
import type { AgentsMode } from '../core/mode';
import { conversationTimestamp } from '../core/recent-conversations';
import { conversationCodeDetails } from '../queries/conversation-code-details';

type Props = {
  entity: AgentSessionEntity;
  surface: 'home' | 'agents';
  /** The row button's id, for a list that points at its focused row. */
  domId?: string;
  active?: boolean;
  focused?: boolean;
  unread?: boolean;
  mode?: AgentsMode;
  onOpen?: (event: MouseEvent) => void;
  /** Takes the unread dot's place on hover, as a notification's Mark done. */
  hoverAction?: JSX.Element;
};

/** Persisted list metadata stays fresh through the session update events. */
export function AgentSessionListItem(props: Props) {
  const mode = () =>
    props.entity.harness
      ? modeForKind(kindForHarness(props.entity.harness))
      : (props.mode ??
        modeForKind(systemBotKind(props.entity.botId) ?? 'agent'));
  const state = () =>
    conversationState(props.entity.status, props.entity.turnState);
  const failed = () => props.entity.turnState === 'failed';
  const hoverAction = children(() => props.hoverAction);
  const activity = useSessionActivity(() => props.entity.id);
  const summary = () => (state() === 'working' ? activity() : undefined);
  const details = () =>
    mode() === 'code' ? conversationCodeDetails(props.entity) : undefined;

  const agents = () => props.surface === 'agents';
  // PRs open on GitHub for now, not in the PR split.
  const openPullRequest = () => {
    const url = details()?.pullRequest?.url;
    if (url) openExternalUrl(url);
  };

  return (
    <AgentSessionRow
      id={props.entity.id}
      domId={props.domId}
      title={props.entity.name || 'Untitled conversation'}
      kind={mode()}
      state={state()}
      failed={failed()}
      active={props.active}
      focused={props.focused}
      unread={props.unread}
      hideLeading={agents()}
      onOpen={props.onOpen}
      hoverAction={hoverAction()}
      timestamp={compactAge(conversationTimestamp(props.entity))}
      leading={
        <Show
          when={mode() === 'code'}
          fallback={<SparkleIcon class="text-chat" />}
        >
          <FilledSparkleIcon class="text-chat" />
        </Show>
      }
      trailing={
        <>
          <Show when={props.entity.source === 'routine'}>
            <RoutineIcon
              aria-hidden={false}
              aria-label="Routine run"
              class="size-3.5 shrink-0 text-ink-extra-muted"
            />
          </Show>
          <Show when={agents() && isSessionArchived(props.entity)}>
            <ArchiveIcon
              aria-hidden={false}
              aria-label={t('viewMenus.archived')}
              class="size-3.5 shrink-0 text-ink-extra-muted"
            />
          </Show>
          <Show when={agents() && details()}>
            {(details) => (
              <Show when={details().pullRequest}>
                {(pullRequest) => (
                  <AgentSessionPullRequestStatus
                    details={details()}
                    pullRequest={pullRequest()}
                    onOpenPullRequest={openPullRequest}
                  />
                )}
              </Show>
            )}
          </Show>
          <Show
            when={agents()}
            fallback={
              <Show when={props.unread || failed()}>
                <span
                  aria-label={props.unread ? 'Unread' : 'Last turn failed'}
                  class="size-1.5 shrink-0 rounded-full"
                  classList={{
                    'bg-failure': failed(),
                    'bg-accent': !failed(),
                    'group-hover/agent-session:hidden': Boolean(hoverAction()),
                  }}
                />
              </Show>
            }
          >
            <AgentSessionStatusIndicator
              state={state()}
              unread={props.unread}
              failed={failed()}
            />
          </Show>
        </>
      }
    >
      <Show when={summary()}>
        {(summary) => (
          <span class="block min-w-0 truncate text-xs text-ink-extra-muted">
            <TextShimmer text={summary()} active />
          </span>
        )}
      </Show>
      <Show when={!agents() && details()}>
        {(details) => (
          <AgentSessionCodeDetails
            details={details()}
            onOpenPullRequest={openPullRequest}
          />
        )}
      </Show>
    </AgentSessionRow>
  );
}
