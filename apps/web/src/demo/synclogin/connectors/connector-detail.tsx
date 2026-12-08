import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import {
  SettingsCard,
  SettingsSection,
} from '@app/features/settings/primitives';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import ArrowLeftIcon from '@icon/system/regular/arrow-left.svg';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import ClockCounterClockwiseIcon from '@icon/system/regular/clock-counter-clockwise.svg';
import DownloadIcon from '@icon/system/regular/download-simple.svg';
import HandPalmIcon from '@icon/system/regular/hand-palm.svg';
import LockIcon from '@icon/system/regular/lock.svg';
import ProhibitIcon from '@icon/system/regular/prohibit.svg';
import RobotIcon from '@icon/system/regular/robot.svg';
import TimerIcon from '@icon/system/regular/timer.svg';
import { Badge, Button, confirmDialog, Item, RadioGroup } from '@ui';
import { type Component, createSignal, For, Show } from 'solid-js';
import {
  ACTIVITY,
  type AccessLevel,
  AGENT_GRANTS,
  type AvvStatus,
  CONNECTORS,
  SESSIONS,
} from './sample';

type ConnectorDetailProps = {
  /** The connector to show, by its id in the sample data. Defaults to Pipedrive. */
  connectorId?: string;
  onBack: () => void;
  onSessions: () => void;
  onPrivacy: () => void;
  onTimedGrant: () => void;
};

// `connectorId` is read once when the screen mounts: the route mounts a new
// instance per connector, so the levels below never need to reset.

/** The three permission choices offered for each scope, in display order. */
const CHOICES: readonly AccessLevel[] = ['always', 'ask', 'never'];

/** The choice a radio value names, or undefined for anything else. */
function parseChoice(value: string): AccessLevel | undefined {
  return CHOICES.find((choice) => choice === value);
}

/** Erlauben, Fragen or Nie, with the icon and tone of settings-apps-access. */
const LEVELS: Record<
  AccessLevel,
  { icon: Component<{ class?: string }>; tone: string; label: () => string }
> = {
  always: {
    icon: CheckCircleIcon,
    tone: 'text-success',
    label: () => t('demoSynclogin.connAllow'),
  },
  ask: {
    icon: HandPalmIcon,
    tone: 'text-amber',
    label: () => t('demoSynclogin.connAsk'),
  },
  never: {
    icon: ProhibitIcon,
    tone: 'text-failure-ink',
    label: () => t('demoSynclogin.connNever'),
  },
};

/** The DSGVO processing agreement states, as a badge each. */
const AVV_BADGES: Record<
  AvvStatus,
  { variant: 'success' | 'outline' | 'ghost'; label: () => string }
> = {
  signed: {
    variant: 'success',
    label: () => t('demoSynclogin.connAvvSigned'),
  },
  pending: {
    variant: 'outline',
    label: () => t('demoSynclogin.connAvvPending'),
  },
  none: {
    variant: 'ghost',
    label: () => t('demoSynclogin.connAvvNone'),
  },
};

/**
 * Translated text for the sample data's keys. Each entry calls t() with a
 * literal key, so the message keys stay typed; the functions run in render.
 */
const SAMPLE_TEXT: Record<string, () => string> = {
  connPurposeCrm: () => t('demoSynclogin.connPurposeCrm'),
  connPurposeMail: () => t('demoSynclogin.connPurposeMail'),
  connPurposeCalendar: () => t('demoSynclogin.connPurposeCalendar'),
  connPurposeFiles: () => t('demoSynclogin.connPurposeFiles'),
  connPurposeChat: () => t('demoSynclogin.connPurposeChat'),
  connPurposeKnowledge: () => t('demoSynclogin.connPurposeKnowledge'),
  connScopeContacts: () => t('demoSynclogin.connScopeContacts'),
  connScopeDeals: () => t('demoSynclogin.connScopeDeals'),
  connScopeMailRead: () => t('demoSynclogin.connScopeMailRead'),
  connScopeMailSend: () => t('demoSynclogin.connScopeMailSend'),
  connScopeCalendarRead: () => t('demoSynclogin.connScopeCalendarRead'),
  connScopeCalendarWrite: () => t('demoSynclogin.connScopeCalendarWrite'),
  connScopeFilesRead: () => t('demoSynclogin.connScopeFilesRead'),
  connScopeChannelsRead: () => t('demoSynclogin.connScopeChannelsRead'),
  connScopeMessagesWrite: () => t('demoSynclogin.connScopeMessagesWrite'),
  connScopePagesRead: () => t('demoSynclogin.connScopePagesRead'),
  connAgentAssistant: () => t('demoSynclogin.connAgentAssistant'),
  connAgentBookkeeping: () => t('demoSynclogin.connAgentBookkeeping'),
  connAgentScheduler: () => t('demoSynclogin.connAgentScheduler'),
  connActivityPipedriveRead: () => t('demoSynclogin.connActivityPipedriveRead'),
  connActivityGmailRead: () => t('demoSynclogin.connActivityGmailRead'),
  connActivityCalendarWrite: () => t('demoSynclogin.connActivityCalendarWrite'),
  connActivityPipedriveDeal: () => t('demoSynclogin.connActivityPipedriveDeal'),
  connActivityGmailSend: () => t('demoSynclogin.connActivityGmailSend'),
  connActivityCalendarRead: () => t('demoSynclogin.connActivityCalendarRead'),
  connActivityPhoneMail: () => t('demoSynclogin.connActivityPhoneMail'),
  connActivityDriveBlocked: () => t('demoSynclogin.connActivityDriveBlocked'),
};

function sampleText(key: string): string {
  return SAMPLE_TEXT[key]?.() ?? key;
}

/** "Heute", or "vor 3 Tagen", from the sample's days-ago number. */
function daysAgoText(days: number): string {
  if (days === 0) return t('demoSynclogin.connToday');
  return t('demoSynclogin.connDaysAgo', { count: days });
}

/** When the connector or grant was last used, as the interface words it. */
function lastUsedText(days: number | null): string {
  if (days === null) return t('demoSynclogin.connNeverUsed');
  return t('demoSynclogin.connLastUsed', { when: daysAgoText(days) });
}

/**
 * The connector detail page of SyncLogin: header, purpose, permissions per
 * scope, the agents holding a grant, recent activity and the data and privacy
 * actions, built from the settings section, card, Item rows, Badge and Button.
 * Sample data only (./sample); disconnecting asks first in a danger
 * confirmation, then toasts and goes back. Demo tools only; renders nothing
 * otherwise.
 */
export function ConnectorDetailScreen(props: ConnectorDetailProps) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  const connector = CONNECTORS.find(
    (c) => c.id === (props.connectorId ?? 'pipedrive')
  );
  if (!connector) return null;

  const grants = AGENT_GRANTS.filter((g) => g.connectorId === connector.id);
  const sessions = SESSIONS.filter((s) => s.connectorId === connector.id);
  const activity = ACTIVITY.filter((a) => a.connectorId === connector.id).slice(
    0,
    4
  );
  const avv = AVV_BADGES[connector.avv];
  const status =
    connector.status === 'connected'
      ? {
          variant: 'success' as const,
          label: () => t('demoSynclogin.connStatusConnected'),
        }
      : {
          variant: 'ghost' as const,
          label: () => t('demoSynclogin.connStatusAvailable'),
        };

  /** Each scope starts at the connector's own access level. */
  const [levels, setLevels] = createSignal<Record<string, AccessLevel>>(
    Object.fromEntries(
      connector.scopes.map((scope) => [scope.id, connector.access])
    )
  );

  function setScopeLevel(scopeId: string, level: AccessLevel) {
    setLevels({ ...levels(), [scopeId]: level });
  }

  // A const arrow, created after the early return, keeps `connector` narrowed.
  const disconnect = async () => {
    const confirmed = await confirmDialog({
      title: t('demoSynclogin.connDisconnectTitle', { name: connector.name }),
      body: t('demoSynclogin.connDisconnectBody', {
        grants: t('demoSynclogin.connGrantsEnd', { count: grants.length }),
        sessions: t('demoSynclogin.connSessionsEnd', {
          count: sessions.length,
        }),
      }),
      confirmLabel: t('demoSynclogin.connDisconnectConfirm'),
      cancelLabel: t('demoSynclogin.connCancel'),
      tone: 'danger',
    });
    if (!confirmed) return;
    toast.success(
      t('demoSynclogin.connDisconnected', { name: connector.name })
    );
    props.onBack();
  };

  return (
    <div class="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-6">
      <header class="flex flex-col gap-4">
        <div class="flex items-center">
          <Button
            variant="ghost"
            size="icon-xl"
            aria-label={t('demoSynclogin.connBack')}
            onClick={() => props.onBack()}
          >
            <ArrowLeftIcon class="size-4" />
          </Button>
        </div>
        <div class="flex items-start gap-4">
          <div class="flex size-12 shrink-0 items-center justify-center rounded-xl bg-button-secondary-bg text-ink">
            <connector.icon class="size-6" />
          </div>
          <div class="flex min-w-0 flex-1 flex-col gap-2">
            <h1 class="text-xl font-semibold break-words text-ink">
              {connector.name}
            </h1>
            <div class="flex flex-wrap items-center gap-2">
              <Badge variant={status.variant} size="sm">
                {status.label()}
              </Badge>
              <Show when={connector.viaSyncLogin}>
                <Badge variant="outline" size="sm">
                  {t('demoSynclogin.connSyncLoginBadge')}
                </Badge>
              </Show>
            </div>
            <p class="text-sm text-ink-muted">
              {lastUsedText(connector.lastUsedDaysAgo)}
            </p>
          </div>
        </div>
      </header>

      <SettingsSection title={t('demoSynclogin.connPurposeTitle')}>
        <SettingsCard>
          <p class="px-4 py-3 text-sm leading-relaxed text-ink">
            {sampleText(connector.purposeKey)}
          </p>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        title={t('demoSynclogin.connPermissionsTitle')}
        description={t('demoSynclogin.connPermissionsDescription')}
      >
        <SettingsCard>
          <For each={connector.scopes}>
            {(scope) => {
              const scopeName = sampleText(scope.labelKey);
              const current = () => levels()[scope.id] ?? connector.access;
              return (
                <Item class="flex-wrap">
                  <Item.Content class="basis-full sm:basis-0">
                    <Item.Title>{scopeName}</Item.Title>
                    <Item.Description>
                      <Badge variant="outline" size="sm">
                        {scope.level === 'read'
                          ? t('demoSynclogin.connLevelRead')
                          : t('demoSynclogin.connLevelWrite')}
                      </Badge>
                    </Item.Description>
                  </Item.Content>
                  <Item.Actions class="w-full sm:w-auto">
                    <RadioGroup
                      value={current()}
                      onChange={(value) => {
                        const choice = parseChoice(value);
                        if (choice) setScopeLevel(scope.id, choice);
                      }}
                      aria-label={t('demoSynclogin.connScopeLevelLabel', {
                        name: scopeName,
                      })}
                      class="w-full flex-row flex-wrap gap-x-4 gap-y-1 sm:w-auto"
                    >
                      <For each={CHOICES}>
                        {(choice) => {
                          const meta = LEVELS[choice];
                          return (
                            <RadioGroup.Item value={choice} class="min-h-11">
                              <RadioGroup.ItemControl />
                              <RadioGroup.ItemLabel class="flex items-center gap-1.5 text-sm text-ink">
                                <meta.icon class={`size-4 ${meta.tone}`} />
                                {meta.label()}
                              </RadioGroup.ItemLabel>
                            </RadioGroup.Item>
                          );
                        }}
                      </For>
                    </RadioGroup>
                  </Item.Actions>
                </Item>
              );
            }}
          </For>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        title={t('demoSynclogin.connAgentsTitle')}
        description={t('demoSynclogin.connAgentsDescription')}
      >
        <SettingsCard>
          <Show
            when={grants.length > 0}
            fallback={
              <Item>
                <Item.Content>
                  <Item.Description>
                    {t('demoSynclogin.connNoAgents')}
                  </Item.Description>
                </Item.Content>
              </Item>
            }
          >
            <For each={grants}>
              {(grant) => {
                const level = LEVELS[grant.access];
                return (
                  <Item class="flex-wrap">
                    <Item.Media>
                      <RobotIcon class="size-5" />
                    </Item.Media>
                    <Item.Content class="basis-[calc(100%-3.25rem)] sm:basis-0">
                      <Item.Title>{sampleText(grant.name)}</Item.Title>
                      <Item.Metadata>
                        {lastUsedText(grant.lastUsedDaysAgo)}
                      </Item.Metadata>
                    </Item.Content>
                    <Item.Actions class="pl-[3.25rem] sm:pl-0">
                      <Badge variant="outline" size="sm">
                        <level.icon class={`size-3.5 ${level.tone}`} />
                        {level.label()}
                      </Badge>
                    </Item.Actions>
                  </Item>
                );
              }}
            </For>
          </Show>
        </SettingsCard>
        <div>
          <Button
            variant="secondary"
            size="sheet"
            onClick={() => props.onTimedGrant()}
          >
            <TimerIcon class="size-4" />
            {t('demoSynclogin.connTimedGrant')}
          </Button>
        </div>
      </SettingsSection>

      <SettingsSection title={t('demoSynclogin.connActivityTitle')}>
        <SettingsCard>
          <Show
            when={activity.length > 0}
            fallback={
              <Item>
                <Item.Content>
                  <Item.Description>
                    {t('demoSynclogin.connNoActivity')}
                  </Item.Description>
                </Item.Content>
              </Item>
            }
          >
            <For each={activity}>
              {(event) => (
                <Item>
                  <Item.Media>
                    <ClockCounterClockwiseIcon class="size-5" />
                  </Item.Media>
                  <Item.Content>
                    <Item.Title>{sampleText(event.textKey)}</Item.Title>
                    <Item.Metadata>{daysAgoText(event.daysAgo)}</Item.Metadata>
                  </Item.Content>
                </Item>
              )}
            </For>
          </Show>
        </SettingsCard>
        <div>
          <Button
            variant="link"
            size="sheet"
            onClick={() => props.onSessions()}
          >
            {t('demoSynclogin.connAllSessions')}
          </Button>
        </div>
      </SettingsSection>

      <SettingsSection
        title={t('demoSynclogin.connPrivacyTitle')}
        description={t('demoSynclogin.connPrivacyDescription')}
      >
        <SettingsCard>
          <Item class="flex-wrap">
            <Item.Content class="basis-full sm:basis-0">
              <Item.Title>{t('demoSynclogin.connAvvTitle')}</Item.Title>
              <Item.Description>
                {t('demoSynclogin.connAvvDemoNote')}
              </Item.Description>
            </Item.Content>
            <Item.Actions>
              <Badge variant={avv.variant} size="sm">
                {avv.label()}
              </Badge>
            </Item.Actions>
          </Item>
          <Item class="flex-wrap">
            <Item.Content class="basis-full sm:basis-0">
              <Item.Title>{t('demoSynclogin.connExportTitle')}</Item.Title>
              <Item.Description>
                {t('demoSynclogin.connExportDescription')}
              </Item.Description>
            </Item.Content>
            <Item.Actions class="w-full sm:w-auto">
              <Button
                variant="secondary"
                size="sheet"
                class="w-full sm:w-auto"
                onClick={() =>
                  toast.success(t('demoSynclogin.connExportRequested'))
                }
              >
                <DownloadIcon class="size-4" />
                {t('demoSynclogin.connExportData')}
              </Button>
            </Item.Actions>
          </Item>
          <Item class="flex-wrap">
            <Item.Content class="basis-full sm:basis-0">
              <Item.Title>{t('demoSynclogin.connRemoveTitle')}</Item.Title>
              <Item.Description>
                {t('demoSynclogin.connRemoveDescription')}
              </Item.Description>
            </Item.Content>
            <Item.Actions class="w-full sm:w-auto">
              <Button
                variant="danger"
                size="sheet"
                class="w-full sm:w-auto"
                onClick={() =>
                  fireAndForget(
                    disconnect(),
                    'demo.synclogin.connector-detail.disconnect'
                  )
                }
              >
                {t('demoSynclogin.connDisconnect')}
              </Button>
            </Item.Actions>
          </Item>
        </SettingsCard>
        <div>
          <Button
            variant="secondary"
            size="sheet"
            onClick={() => props.onPrivacy()}
          >
            <LockIcon class="size-4" />
            {t('demoSynclogin.connPrivacyButton')}
          </Button>
        </div>
      </SettingsSection>
    </div>
  );
}
