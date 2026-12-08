import { SearchBar } from '@app/components/view-shell';
import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import { ConnectionMore } from '@app/features/settings/connections/connection-more';
import {
  SettingsCard,
  SettingsSection,
} from '@app/features/settings/primitives';
import { formatLocale, t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import { Badge, Button, confirmDialog, Item } from '@ui';
import { createSignal, For, Show } from 'solid-js';
import { AGENT_GRANTS, CONNECTORS, type Connector, SESSIONS } from './sample';

export type ConnectorsIndexProps = {
  /** Opens the management view of a connected app. */
  onOpen: (connectorId: string) => void;
  /** Starts the connection of an available app. */
  onConnect: (connectorId: string) => void;
  /** Opens the list of active sessions. */
  onSessions: () => void;
  /** Opens the data protection information. */
  onPrivacy: () => void;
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

/** Joins scope names as a list in the interface language ("a, b and c"). */
function joinScopes(scopes: readonly string[]): string {
  return new Intl.ListFormat(formatLocale(), {
    style: 'long',
    type: 'conjunction',
  }).format(scopes);
}

/** When the app was last used, as the interface words it. */
function lastUsedText(days: number | null): string {
  if (days === null) return t('demoSynclogin.connNeverUsed');
  if (days === 0) return t('demoSynclogin.connLastUsedToday');
  return t('demoSynclogin.connLastUsedDays', { count: days });
}

/**
 * The searchable list of SyncLogin connections: connected apps first, then the
 * apps that are available. Each row has its scope summary, last use, a primary
 * action (Verwalten or Verbinden) and an overflow menu. Trennen asks first in a
 * danger confirmation, then moves the app to the available list with a toast;
 * nothing is disconnected anywhere else. Demo tools only; renders nothing
 * otherwise.
 */
export function ConnectorsIndexScreen(props: ConnectorsIndexProps) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  const [query, setQuery] = createSignal('');
  const [disconnected, setDisconnected] = createSignal<readonly string[]>([]);

  const statusOf = (connector: Connector) =>
    disconnected().includes(connector.id) ? 'available' : connector.status;

  /** An unmapped scope key shows a generic label, never the raw key. */
  const scopeLabel = (key: string): string =>
    SCOPE_LABELS[key]?.() ?? t('demoSynclogin.connScopeOther');

  const scopeSummary = (connector: Connector) =>
    joinScopes(connector.scopes.map((scope) => scopeLabel(scope.labelKey)));

  const matchesQuery = (connector: Connector) => {
    const needle = query().trim().toLowerCase();
    if (needle === '') return true;
    return (
      connector.name.toLowerCase().includes(needle) ||
      scopeSummary(connector).toLowerCase().includes(needle)
    );
  };

  const connectedRows = () =>
    CONNECTORS.filter(
      (connector) =>
        statusOf(connector) === 'connected' && matchesQuery(connector)
    );
  const availableRows = () =>
    CONNECTORS.filter(
      (connector) =>
        statusOf(connector) === 'available' && matchesQuery(connector)
    );

  async function disconnect(connector: Connector) {
    const confirmed = await confirmDialog({
      title: t('demoSynclogin.connDisconnectTitle', { name: connector.name }),
      body: t('demoSynclogin.connDisconnectBody', {
        grants: t('demoSynclogin.connGrantsEnd', {
          count: AGENT_GRANTS.filter((g) => g.connectorId === connector.id)
            .length,
        }),
        sessions: t('demoSynclogin.connSessionsEnd', {
          count: SESSIONS.filter((s) => s.connectorId === connector.id).length,
        }),
      }),
      confirmLabel: t('demoSynclogin.connDisconnectConfirm'),
      cancelLabel: t('demoSynclogin.connCancel'),
      tone: 'danger',
    });
    if (!confirmed) return;
    setDisconnected([...disconnected(), connector.id]);
    toast.success(
      t('demoSynclogin.connDisconnected', { name: connector.name })
    );
  }

  function renderRow(connector: Connector) {
    const connected = () => statusOf(connector) === 'connected';
    return (
      <Item class="flex-wrap">
        <Item.Media>
          <connector.icon class="size-5" />
        </Item.Media>
        <Item.Content class="basis-[calc(100%-3.25rem)] sm:basis-0">
          <Item.Title>
            <span class="flex flex-wrap items-center gap-2">
              {connector.name}
              <Show when={connector.viaSyncLogin}>
                <Badge variant="outline" size="sm">
                  {t('demoSynclogin.connViaSyncLogin')}
                </Badge>
              </Show>
            </span>
          </Item.Title>
          <Item.Description>{scopeSummary(connector)}</Item.Description>
          <Item.Metadata>
            {lastUsedText(connector.lastUsedDaysAgo)}
          </Item.Metadata>
        </Item.Content>
        <Item.Actions class="pl-[3.25rem] sm:pl-0">
          <Button
            variant="secondary"
            size="sheet"
            onClick={() =>
              connected()
                ? props.onOpen(connector.id)
                : props.onConnect(connector.id)
            }
          >
            {connected()
              ? t('demoSynclogin.connManage')
              : t('demoSynclogin.connConnect')}
          </Button>
          <ConnectionMore
            items={[
              {
                label: t('demoSynclogin.connManage'),
                icon: 'settings',
                onSelect: () => props.onOpen(connector.id),
              },
              {
                label: t('demoSynclogin.connRemove'),
                icon: 'disconnect',
                danger: true,
                disabled: !connected(),
                onSelect: () =>
                  fireAndForget(
                    disconnect(connector),
                    'demo.synclogin.connectors.disconnect'
                  ),
              },
            ]}
          />
        </Item.Actions>
      </Item>
    );
  }

  return (
    <SettingsSection
      title={t('demoSynclogin.connTitle')}
      description={t('demoSynclogin.connDescription')}
      // The title block takes the free width on desktop, so the actions stay
      // top right even with a long German description.
      class="sm:[&>div:first-child>div:first-child]:flex-1"
      actions={
        <div class="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sheet"
            onClick={() => props.onSessions()}
          >
            {t('demoSynclogin.connSessions')}
          </Button>
          <Button
            variant="secondary"
            size="sheet"
            onClick={() => props.onPrivacy()}
          >
            {t('demoSynclogin.connPrivacy')}
          </Button>
        </div>
      }
    >
      <SearchBar
        label={t('demoSynclogin.connSearch')}
        placeholder={t('demoSynclogin.connSearch')}
        value={query()}
        onValueChange={setQuery}
        class="w-full"
      />

      <Show when={connectedRows().length > 0}>
        <div class="flex flex-col gap-2">
          <h3 class="text-sm font-medium text-ink-muted">
            {t('demoSynclogin.connSectionConnected')}
          </h3>
          <SettingsCard>
            <For each={connectedRows()}>
              {(connector) => renderRow(connector)}
            </For>
          </SettingsCard>
        </div>
      </Show>

      <Show when={availableRows().length > 0}>
        <div class="flex flex-col gap-2">
          <h3 class="text-sm font-medium text-ink-muted">
            {t('demoSynclogin.connSectionAvailable')}
          </h3>
          <SettingsCard>
            <For each={availableRows()}>
              {(connector) => renderRow(connector)}
            </For>
          </SettingsCard>
        </div>
      </Show>

      <Show when={connectedRows().length + availableRows().length === 0}>
        <p class="py-6 text-center text-sm text-ink-muted">
          {t('demoSynclogin.connNoMatch', { query: query().trim() })}
        </p>
      </Show>
    </SettingsSection>
  );
}
