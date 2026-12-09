import { SearchBar } from '@app/components/view-shell';
import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import {
  SettingsCard,
  SettingsSection,
} from '@app/features/settings/primitives';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import PlusIcon from '@icon/system/regular/plus.svg';
import { Button, confirmDialog } from '@ui';
import { createSignal, For, Show } from 'solid-js';
import { AGENT_GRANTS, CONNECTORS, type Connector, SESSIONS } from './sample';
import {
  ConnectorAddCustomDialog,
  ConnectorRow,
  ConnectorTable,
  type RowStatus,
  scopeSummary,
} from './views-list';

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

/** The one app not yet connected that the list shows, from the sample data. */
const SHOWN_AVAILABLE_ID = 'google-drive';

/** When the app was last used, as the interface words it. */
function lastUsedText(days: number | null): string {
  if (days === null) return t('demoSynclogin.connNeverUsed');
  if (days === 0) return t('demoSynclogin.connLastUsedToday');
  return t('demoSynclogin.connLastUsedDays', { count: days });
}

/**
 * The Macro integrations page for SyncLogin: a search field with Eigenen
 * Connector hinzufügen beside it, then one table of the connected apps first
 * and the available ones after, as Macro's integrations table lists them. Each
 * row has its status word, a primary action (Verwalten or Verbinden) and an
 * overflow menu. Trennen asks first in a danger confirmation, then moves the
 * app to the available list with a toast; nothing is disconnected anywhere
 * else. Demo tools only; renders nothing otherwise.
 */
export function ConnectorsIndexScreen(props: ConnectorsIndexProps) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  const [query, setQuery] = createSignal('');
  const [disconnected, setDisconnected] = createSignal<readonly string[]>([]);
  const [adding, setAdding] = createSignal(false);

  const statusOf = (connector: Connector): RowStatus =>
    disconnected().includes(connector.id) ? 'available' : connector.status;

  const matchesQuery = (connector: Connector) => {
    const needle = query().trim().toLowerCase();
    if (needle === '') return true;
    return (
      connector.name.toLowerCase().includes(needle) ||
      scopeSummary(connector).toLowerCase().includes(needle)
    );
  };

  /** Connected apps, the apps disconnected here, and the one shown available app. */
  const listed = () =>
    CONNECTORS.filter(
      (connector) =>
        connector.status === 'connected' ||
        connector.id === SHOWN_AVAILABLE_ID ||
        disconnected().includes(connector.id)
    ).filter(matchesQuery);
  const connectedRows = () =>
    listed().filter((connector) => statusOf(connector) === 'connected');
  const availableRows = () =>
    listed().filter((connector) => statusOf(connector) === 'available');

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
    const status = () => statusOf(connector);
    const connected = () => status() === 'connected';
    return (
      <ConnectorRow
        connector={connector}
        status={status()}
        lastUsed={lastUsedText(connector.lastUsedDaysAgo)}
        primary={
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
        }
        items={[
          {
            label: t('demoSynclogin.lstSettings'),
            icon: 'settings',
            onSelect: () => props.onOpen(connector.id),
          },
          {
            label: t('demoSynclogin.lstDisconnect'),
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
            connectedRows().length + availableRows().length === 0
              ? t('demoSynclogin.lstNoMatch', { query: query().trim() })
              : undefined
          }
        >
          <For each={[...connectedRows(), ...availableRows()]}>
            {(connector) => renderRow(connector)}
          </For>
        </ConnectorTable>
      </SettingsCard>

      <Show when={adding()}>
        <ConnectorAddCustomDialog open onOpenChange={setAdding} />
      </Show>
    </SettingsSection>
  );
}
