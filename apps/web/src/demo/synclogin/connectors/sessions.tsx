import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import {
  SettingsCard,
  SettingsSection,
} from '@app/features/settings/primitives';
import { formatLocale, t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import ArrowLeftIcon from '@icon/system/regular/arrow-left.svg';
import LaptopIcon from '@icon/system/regular/laptop.svg';
import RobotIcon from '@icon/system/regular/robot.svg';
import { Button, confirmDialog, EmptyStatePanel, Item, Tabs } from '@ui';
import { createSignal, For, Show } from 'solid-js';
import { CONNECTORS, type Connector, SESSIONS, type Session } from './sample';

/** The holder filter of the session list: every session, agents or devices. */
type SessionFilter = 'all' | Session['holderKind'];

export type SessionsScreenProps = {
  /** Returns to the connected apps list. */
  onBack: () => void;
};

/**
 * Scope labels by their sample key. Each value calls `t()` when rendered, so
 * the labels follow the interface language.
 */
const SCOPE_LABELS: Record<string, () => string> = {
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
};

/** Holder names by their sample key (agents and devices). */
const HOLDER_LABELS: Record<string, () => string> = {
  connAgentAssistant: () => t('demoSynclogin.connAgentAssistant'),
  connAgentScheduler: () => t('demoSynclogin.connAgentScheduler'),
  connDeviceLaptop: () => t('demoSynclogin.connDeviceLaptop'),
  connDevicePhone: () => t('demoSynclogin.connDevicePhone'),
  connDeviceTablet: () => t('demoSynclogin.connDeviceTablet'),
};

/** Joins names as a list in the interface language ("a, b and c"). */
function joinNames(names: readonly string[]): string {
  return new Intl.ListFormat(formatLocale(), {
    style: 'long',
    type: 'conjunction',
  }).format(names);
}

function scopeLabel(key: string): string {
  const label = SCOPE_LABELS[key];
  return label ? label() : key;
}

function holderLabel(key: string): string {
  const label = HOLDER_LABELS[key];
  return label ? label() : key;
}

/** "Zuletzt genutzt vor 45 Minuten", then hours, then days as the gap grows. */
function lastUsedText(minutes: number): string {
  if (minutes < 120) {
    return t('demoSynclogin.connSessionLastUsed', { count: minutes });
  }
  if (minutes < 48 * 60) {
    return t('demoSynclogin.connSessionLastUsedHours', {
      count: Math.floor(minutes / 60),
    });
  }
  return t('demoSynclogin.connSessionLastUsedDays', {
    count: Math.floor(minutes / (24 * 60)),
  });
}

/** The scopes a session holds, named as the connector words them. */
function scopeSummary(connector: Connector, session: Session): string {
  return joinNames(
    session.scopeIds.map((id) => {
      const scope = connector.scopes.find((s) => s.id === id);
      return scope ? scopeLabel(scope.labelKey) : id;
    })
  );
}

/**
 * The active sessions of SyncLogin connections, grouped by connector and
 * filtered by holder (Alle, Agenten, Geräte). Beenden asks first in a danger
 * confirmation, then removes the row with a toast. Alle Sitzungen beenden asks
 * for the whole count, then clears the list. Nothing is ended anywhere else.
 * Demo tools only; renders nothing otherwise.
 */
export function SessionsScreen(props: SessionsScreenProps) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  const [sessions, setSessions] = createSignal<readonly Session[]>(SESSIONS);
  const [filter, setFilter] = createSignal<SessionFilter>('all');

  const countOf = (kind: Session['holderKind']) =>
    sessions().filter((s) => s.holderKind === kind).length;

  const visible = () =>
    sessions().filter((s) => filter() === 'all' || s.holderKind === filter());

  /** The connectors that still have a visible session, in sample order. */
  const groups = () =>
    CONNECTORS.map((connector) => ({
      connector,
      rows: visible().filter((s) => s.connectorId === connector.id),
    })).filter((group) => group.rows.length > 0);

  async function endSession(session: Session) {
    const name = holderLabel(session.holderName);
    const confirmed = await confirmDialog({
      title: t('demoSynclogin.connEndSessionTitle', { name }),
      body: t('demoSynclogin.connEndSessionBody'),
      confirmLabel: t('demoSynclogin.connEndSession'),
      cancelLabel: t('demoSynclogin.connCancel'),
      tone: 'danger',
    });
    if (!confirmed) return;
    setSessions(sessions().filter((s) => s.id !== session.id));
    toast.success(t('demoSynclogin.connSessionEnded', { name }));
  }

  async function endAllSessions() {
    const confirmed = await confirmDialog({
      title: t('demoSynclogin.connEndAllTitle', {
        count: sessions().length,
      }),
      body: t('demoSynclogin.connEndAllBody'),
      confirmLabel: t('demoSynclogin.connEndAllConfirm'),
      cancelLabel: t('demoSynclogin.connCancel'),
      tone: 'danger',
    });
    if (!confirmed) return;
    setSessions([]);
  }

  function renderRow(connector: Connector, session: Session) {
    const expiry = () =>
      session.expiresInDays === null
        ? t('demoSynclogin.connSessionUnlimited')
        : t('demoSynclogin.connSessionExpiresIn', {
            count: session.expiresInDays,
          });
    return (
      <Item class="flex-wrap">
        <Item.Media>
          <Show
            when={session.holderKind === 'agent'}
            fallback={<LaptopIcon class="size-5" />}
          >
            <RobotIcon class="size-5" />
          </Show>
        </Item.Media>
        <Item.Content class="basis-[calc(100%-3.25rem)] sm:basis-0">
          <Item.Title>{holderLabel(session.holderName)}</Item.Title>
          <Item.Description>
            {scopeSummary(connector, session)}
          </Item.Description>
          <Item.Metadata>
            <span class="flex flex-wrap gap-x-3 gap-y-1">
              <span>
                {t('demoSynclogin.connSessionStarted', {
                  count: session.startedHoursAgo,
                })}
              </span>
              <span>{lastUsedText(session.lastUsedMinutesAgo)}</span>
              <span>{expiry()}</span>
            </span>
          </Item.Metadata>
        </Item.Content>
        <Item.Actions class="pl-[3.25rem] sm:pl-0">
          <Button
            variant="secondary"
            size="sheet"
            aria-label={t('demoSynclogin.connEndSessionFor', {
              name: holderLabel(session.holderName),
            })}
            onClick={() =>
              fireAndForget(endSession(session), 'demo.synclogin.sessions.end')
            }
          >
            {t('demoSynclogin.connEndSession')}
          </Button>
        </Item.Actions>
      </Item>
    );
  }

  return (
    <div class="flex flex-col gap-4">
      <div>
        <Button variant="ghost" size="sheet-row" onClick={() => props.onBack()}>
          <ArrowLeftIcon class="size-4" />
          {t('demoSynclogin.connBack')}
        </Button>
      </div>

      <SettingsSection
        title={t('demoSynclogin.connSessionsTitle')}
        description={t('demoSynclogin.connSessionsCount', {
          count: sessions().length,
        })}
        actions={
          <Show when={sessions().length > 0}>
            <Button
              variant="danger"
              size="sheet"
              onClick={() =>
                fireAndForget(
                  endAllSessions(),
                  'demo.synclogin.sessions.end-all'
                )
              }
            >
              {t('demoSynclogin.connEndAllSessions')}
            </Button>
          </Show>
        }
      >
        <Show
          when={sessions().length > 0}
          fallback={
            <EmptyStatePanel
              centered
              class="min-h-48"
              title={t('demoSynclogin.connNoSessions')}
              description={t('demoSynclogin.connNoSessionsBody')}
            />
          }
        >
          <Tabs<SessionFilter>
            size="lg"
            aria-label={t('demoSynclogin.connSessionsFilter')}
            value={filter()}
            onChange={(value) => setFilter(value)}
            options={[
              {
                value: 'all',
                label: t('demoSynclogin.connTabAll'),
                count: sessions().length,
              },
              {
                value: 'agent',
                label: t('demoSynclogin.connTabAgents'),
                count: countOf('agent'),
              },
              {
                value: 'device',
                label: t('demoSynclogin.connTabDevices'),
                count: countOf('device'),
              },
            ]}
          />

          <Show
            when={groups().length > 0}
            fallback={
              <p class="py-6 text-center text-sm text-ink-muted">
                {t('demoSynclogin.connNoSessionsInFilter')}
              </p>
            }
          >
            <For each={groups()}>
              {(group) => (
                <div class="flex flex-col gap-2">
                  <h3 class="flex items-center gap-2 text-sm font-medium text-ink-muted">
                    <group.connector.icon class="size-4" />
                    {group.connector.name}
                  </h3>
                  <SettingsCard>
                    <For each={group.rows}>
                      {(session) => renderRow(group.connector, session)}
                    </For>
                  </SettingsCard>
                </div>
              )}
            </For>
          </Show>
        </Show>
      </SettingsSection>
    </div>
  );
}
