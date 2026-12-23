import { SearchBar } from '@app/components/view-shell';
import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import type { ConnectionMenuItem } from '@app/features/settings/connections/connection-more';
import {
  SettingsCard,
  SettingsSection,
} from '@app/features/settings/primitives';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import PlusIcon from '@icon/system/regular/plus.svg';
import { Badge, Button, confirmDialog } from '@ui';
import { createSignal, For, Show } from 'solid-js';
import { OVERVIEW_APPS, type OverviewApp } from './overview-catalog';
import { AGENT_GRANTS, SESSIONS } from './sample';
import {
  ConnectorAddCustomDialog,
  ConnectorTable,
  categoryLabel,
  IntegrationRow,
  RowMenu,
  type RowStatus,
  scopeSummary,
} from './views-list';

export type ConnectorsIndexProps = {
  /** Opens the management view of a connected app. */
  onOpen: (connectorId: string) => void;
  /** Starts the connection of an app that is not connected. */
  onConnect: (connectorId: string) => void;
  /** Opens the list of active sessions. */
  onSessions: () => void;
  /** Opens the data protection information. */
  onPrivacy: () => void;
};

/** Sort rank per state: connected first, then renewal, off and available. */
const RANK: Record<RowStatus, number> = {
  connected: 0,
  renewal: 1,
  off: 2,
  available: 3,
};

/** When the app was last used, as the interface words it. */
function lastUsedText(days: number | null): string {
  if (days === null) return t('demoSynclogin.connNeverUsed');
  if (days === 0) return t('demoSynclogin.connLastUsedToday');
  return t('demoSynclogin.connLastUsedDays', { count: days });
}

/**
 * The Macro integrations page for SyncLogin, with every app the catalog
 * offers. One searchable table, as Macro's integrations list: the user's own
 * MCP server first, then the connected apps, those needing renewal, the off
 * ones and finally the available apps. Each row has its status word, a primary
 * action (Verwalten, Neu verbinden, Aktivieren or Verbinden) and, for an app
 * the user holds, an overflow menu. Trennen asks first in a danger
 * confirmation, then moves the app to the available group with a toast;
 * nothing is disconnected anywhere else. Demo tools only; renders nothing
 * otherwise.
 */
export function ConnectorsIndexScreen(props: ConnectorsIndexProps) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  const [query, setQuery] = createSignal('');
  /** Status changes made on this page, by app id. */
  const [changed, setChanged] = createSignal<
    Readonly<Record<string, RowStatus>>
  >({});
  const [adding, setAdding] = createSignal(false);

  const statusOf = (app: OverviewApp): RowStatus =>
    changed()[app.id] ?? app.status;
  const rank = (app: OverviewApp): number =>
    app.custom ? -1 : RANK[statusOf(app)];

  const categoriesOf = (app: OverviewApp): string[] =>
    (app.connector ? [app.connector.categoryKey] : app.categoryKeys)
      .map(categoryLabel)
      .filter((label) => label !== '')
      .slice(0, 2);

  const descriptionOf = (app: OverviewApp): string =>
    app.connector ? scopeSummary(app.connector) : (app.description?.() ?? '');

  const matchesQuery = (app: OverviewApp) => {
    const needle = query().trim().toLowerCase();
    if (needle === '') return true;
    return [app.name, descriptionOf(app), ...categoriesOf(app)]
      .join(' ')
      .toLowerCase()
      .includes(needle);
  };

  const rows = () =>
    OVERVIEW_APPS.filter(matchesQuery).sort((a, b) => rank(a) - rank(b));

  async function disconnect(app: OverviewApp) {
    const connectorId = app.connector?.id ?? '';
    const confirmed = await confirmDialog({
      title: t('demoSynclogin.connDisconnectTitle', { name: app.name }),
      body: t('demoSynclogin.connDisconnectBody', {
        grants: t('demoSynclogin.connGrantsEnd', {
          count: AGENT_GRANTS.filter((g) => g.connectorId === connectorId)
            .length,
        }),
        sessions: t('demoSynclogin.connSessionsEnd', {
          count: SESSIONS.filter((s) => s.connectorId === connectorId).length,
        }),
      }),
      confirmLabel: t('demoSynclogin.connDisconnectConfirm'),
      cancelLabel: t('demoSynclogin.connCancel'),
      tone: 'danger',
    });
    if (!confirmed) return;
    setChanged({ ...changed(), [app.id]: 'available' });
    toast.success(t('demoSynclogin.connDisconnected', { name: app.name }));
  }

  function primaryFor(app: OverviewApp, status: RowStatus) {
    switch (status) {
      case 'connected':
        return (
          <Button
            variant="secondary"
            size="sheet"
            onClick={() => props.onOpen(app.id)}
          >
            {t('demoSynclogin.connManage')}
          </Button>
        );
      case 'off':
        return (
          <Button
            variant="secondary"
            size="sheet"
            onClick={() => props.onOpen(app.id)}
          >
            {t('demoSynclogin.lstEnable')}
          </Button>
        );
      case 'renewal':
        return (
          <Button
            variant="primary"
            size="sheet"
            onClick={() => props.onConnect(app.id)}
          >
            {t('demoSynclogin.lstReconnect')}
          </Button>
        );
      case 'available':
        return (
          <Button
            variant="secondary"
            size="sheet"
            onClick={() => props.onConnect(app.id)}
          >
            {t('demoSynclogin.connConnect')}
          </Button>
        );
    }
  }

  /** Apps the user holds get an overflow menu; available apps have none, as in Macro. */
  function menuFor(app: OverviewApp, status: RowStatus): ConnectionMenuItem[] {
    if (status === 'available') return [];
    return [
      {
        label: t('demoSynclogin.lstSettings'),
        icon: 'settings',
        onSelect: () => props.onOpen(app.id),
      },
      {
        label: t('demoSynclogin.lstDisconnect'),
        icon: 'disconnect',
        danger: true,
        onSelect: () =>
          fireAndForget(
            disconnect(app),
            'demo.synclogin.connectors.disconnect'
          ),
      },
    ];
  }

  function renderRow(app: OverviewApp) {
    const status = () => statusOf(app);
    const Icon = app.icon;
    return (
      <IntegrationRow
        name={app.name}
        icon={<Icon class="size-5" />}
        kind="mcp"
        badge={
          app.connector?.viaSyncLogin ? (
            <Badge variant="outline" size="sm">
              {t('demoSynclogin.connViaSyncLogin')}
            </Badge>
          ) : undefined
        }
        description={descriptionOf(app)}
        note={
          app.connector && status() === 'connected' ? (
            <span class="text-xs text-ink-muted">
              {lastUsedText(app.connector.lastUsedDaysAgo)}
            </span>
          ) : undefined
        }
        categories={categoriesOf(app)}
        status={status()}
        statusLabel={
          status() === 'connected' ? app.connectedLabel?.() : undefined
        }
      >
        {primaryFor(app, status())}
        <Show when={menuFor(app, status()).length > 0}>
          <RowMenu items={menuFor(app, status())} />
        </Show>
      </IntegrationRow>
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
      <div class="flex flex-wrap gap-2">
        <div class="min-w-48 flex-1">
          <SearchBar
            size="sm"
            label={t('demoSynclogin.connSearch')}
            placeholder={t('demoSynclogin.connSearch')}
            value={query()}
            onValueChange={setQuery}
            class="w-full"
          />
        </div>
        <Button
          variant="secondary"
          size="sheet"
          onClick={() => setAdding(true)}
        >
          <PlusIcon class="size-4" />
          {t('demoSynclogin.lstAddCustom')}
        </Button>
      </div>

      <SettingsCard>
        <ConnectorTable
          label={t('demoSynclogin.connTitle')}
          noMatch={
            rows().length === 0
              ? t('demoSynclogin.lstNoMatch', { query: query().trim() })
              : undefined
          }
        >
          <For each={rows()}>{(app) => renderRow(app)}</For>
        </ConnectorTable>
      </SettingsCard>

      <Show when={adding()}>
        <ConnectorAddCustomDialog open onOpenChange={setAdding} />
      </Show>
    </SettingsSection>
  );
}
