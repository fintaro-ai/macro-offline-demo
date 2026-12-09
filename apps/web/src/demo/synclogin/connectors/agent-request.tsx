import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import { t } from '@app/lib/i18n';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import EyeIcon from '@icon/system/regular/eye.svg';
import PencilIcon from '@icon/system/regular/pencil.svg';
import ProhibitIcon from '@icon/system/regular/prohibit.svg';
import RobotIcon from '@icon/system/regular/robot.svg';
import TimerIcon from '@icon/system/regular/timer.svg';
import { Badge, Button, Card, Item } from '@ui';
import { type Component, createSignal, For, Show } from 'solid-js';
import { CONNECTORS, type ConnectorLevel } from './sample';

export type AgentRequestProps = {
  /** Opens the access detail of the app the agent asked for. */
  onOpenDetail?: () => void;
  /** The state the card starts in; open (waiting for an answer) by default. */
  initialState?: 'open' | 'once' | 'granted' | 'denied' | 'expired';
};

/**
 * Where the request stands: waiting for an answer, allowed once, allowed until
 * Friday, declined, or expired without an answer.
 */
type RequestState = 'open' | 'once' | 'granted' | 'denied' | 'expired';

/**
 * Scope labels by their sample key. Each value calls `t()` when rendered, so
 * the labels follow the interface language.
 */
const SCOPE_LABELS: Record<string, () => string> = {
  connScopeContacts: () => t('demoSynclogin.connScopeContacts'),
  connScopeDeals: () => t('demoSynclogin.connScopeDeals'),
};

/** Read or change, with the icon of each level. */
const LEVELS: Record<
  ConnectorLevel,
  { icon: Component<{ class?: string }>; label: () => string }
> = {
  read: {
    icon: EyeIcon,
    label: () => t('demoSynclogin.connRequestLevelRead'),
  },
  write: {
    icon: PencilIcon,
    label: () => t('demoSynclogin.connRequestLevelWrite'),
  },
};

/**
 * A chat-like column in which the assistant asks for access to Pipedrive: its
 * message, then a filled card with the requested scopes, a timed note and the
 * three answers. Erlauben and Nur einmal erlauben turn the card into a granted
 * state with a Zugriff ändern action; Ablehnen shows a denied text. A one-time
 * grant says it lasts for this request only, not until Friday. Demo tools
 * only; renders nothing otherwise.
 */
export function AgentRequestScreen(props: AgentRequestProps) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  const connector = CONNECTORS.find((entry) => entry.id === 'pipedrive');
  if (!connector) return null;

  const [state, setState] = createSignal<RequestState>(
    props.initialState ?? 'open'
  );

  /** An unmapped scope key shows a generic label, never the raw key. */
  const scopeLabel = (key: string): string =>
    SCOPE_LABELS[key]?.() ?? t('demoSynclogin.connScopeOther');

  return (
    <section class="mx-auto flex w-full max-w-2xl min-w-0 flex-col gap-4 px-4 py-4">
      <div class="flex min-w-0 items-start gap-2">
        <span class="flex size-7 shrink-0 items-center justify-center rounded-full bg-hover text-ink-muted">
          <RobotIcon class="size-4" />
        </span>
        <div class="flex min-w-0 flex-col items-start gap-1">
          <span class="text-xs text-ink-muted">
            {t('demoSynclogin.connAgentAssistant')}
          </span>
          <p class="max-w-xl rounded-2xl rounded-tl-sm bg-hover px-3 py-2 text-sm leading-6 break-words text-ink">
            {t('demoSynclogin.connRequestMessage')}
          </p>
        </div>
      </div>

      <Card variant="filled" depth={3} class="w-full">
        <Card.Header>
          <Item>
            <Item.Media>
              <connector.icon class="size-5" />
            </Item.Media>
            <Item.Content>
              <Item.Title>{t('demoSynclogin.connRequestCardTitle')}</Item.Title>
              <Item.Description>
                {t('demoSynclogin.connRequestCardDescription')}
              </Item.Description>
            </Item.Content>
          </Item>
        </Card.Header>

        <Show
          when={state() === 'denied' || state() === 'expired'}
          fallback={
            <>
              <Card.Body class="flex flex-col gap-3">
                <ul class="flex flex-col gap-2">
                  <For each={connector.scopes}>
                    {(scope) => {
                      const level = LEVELS[scope.level];
                      return (
                        <li class="flex min-w-0 flex-wrap items-center justify-between gap-2">
                          <span class="min-w-0 break-words text-ink">
                            {scopeLabel(scope.labelKey)}
                          </span>
                          <Badge variant="outline" size="sm">
                            <level.icon class="size-3.5" />
                            {level.label()}
                          </Badge>
                        </li>
                      );
                    }}
                  </For>
                </ul>
                <p class="text-ink-muted">
                  {state() === 'once'
                    ? t('demoSynclogin.connRequestOnceOnly')
                    : t('demoSynclogin.connRequestEnds')}
                </p>
              </Card.Body>

              <Card.Footer>
                <Show
                  when={state() === 'open'}
                  fallback={
                    <>
                      <Badge variant="outline" size="sm">
                        <CheckCircleIcon class="size-3.5 text-success" />
                        {state() === 'once'
                          ? t('demoSynclogin.connRequestGrantedOnce')
                          : t('demoSynclogin.connRequestGrantedUntil')}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="sheet"
                        onClick={() => props.onOpenDetail?.()}
                      >
                        {t('demoSynclogin.connRequestChangeAccess')}
                      </Button>
                    </>
                  }
                >
                  <div class="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sheet"
                      onClick={() => setState('once')}
                    >
                      {t('demoSynclogin.connRequestOnce')}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sheet"
                      onClick={() => setState('granted')}
                    >
                      {t('demoSynclogin.connRequestAllow')}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sheet"
                      onClick={() => setState('denied')}
                    >
                      {t('demoSynclogin.connRequestDeny')}
                    </Button>
                  </div>
                </Show>
              </Card.Footer>
            </>
          }
        >
          <Card.Body class="flex items-start gap-2">
            <Show
              when={state() === 'denied'}
              fallback={
                <TimerIcon class="mt-0.5 size-4 shrink-0 text-ink-muted" />
              }
            >
              <ProhibitIcon class="mt-0.5 size-4 shrink-0 text-failure-ink" />
            </Show>
            <span class="min-w-0 break-words text-ink">
              {state() === 'denied'
                ? t('demoSynclogin.connRequestDenied')
                : t('demoSynclogin.impRequestExpired')}
            </span>
          </Card.Body>
        </Show>
      </Card>
    </section>
  );
}

/** The request card already granted (Erlauben), with Zugriff ändern. Demo tools only. */
export function AgentRequestGrantedScreen(props: AgentRequestProps) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  return (
    <AgentRequestScreen
      onOpenDetail={props.onOpenDetail}
      initialState="granted"
    />
  );
}

/** The request card after Ablehnen: the declined text. Demo tools only. */
export function AgentRequestDeniedScreen(props: AgentRequestProps) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  return (
    <AgentRequestScreen
      onOpenDetail={props.onOpenDetail}
      initialState="denied"
    />
  );
}

/** The request card after it expired without an answer. Demo tools only. */
export function AgentRequestExpiredScreen(props: AgentRequestProps) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  return (
    <AgentRequestScreen
      onOpenDetail={props.onOpenDetail}
      initialState="expired"
    />
  );
}
