import { SearchBar } from '@app/components/view-shell';
import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import type {
  ConnectionMenuIcon,
  ConnectionMenuItem,
} from '@app/features/settings/connections/connection-more';
import { CategoryTags } from '@app/features/settings/connections/integrations-list';
import {
  type ConnectionState,
  StatusDot,
} from '@app/features/settings/integration-ui';
import {
  SettingsCard,
  SettingsSection,
} from '@app/features/settings/primitives';
import { formatLocale, t } from '@app/lib/i18n';
import ArrowUpRightIcon from '@icon/system/regular/arrow-up-right.svg';
import ArrowsClockwiseIcon from '@icon/system/regular/arrows-clockwise.svg';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import DotsThreeIcon from '@icon/system/regular/dots-three.svg';
import GearIcon from '@icon/system/regular/gear.svg';
import HandPalmIcon from '@icon/system/regular/hand-palm.svg';
import LinkBreakIcon from '@icon/system/regular/link-break.svg';
import PencilSimpleIcon from '@icon/system/regular/pencil-simple.svg';
import PlusIcon from '@icon/system/regular/plus.svg';
import PowerIcon from '@icon/system/regular/power.svg';
import ProhibitIcon from '@icon/system/regular/prohibit.svg';
import {
  Badge,
  Button,
  ConfirmDialog,
  cn,
  Dialog,
  Dropdown,
  Item,
  Panel,
} from '@ui';
import { type Component, createSignal, For, type JSX, Show } from 'solid-js';
import {
  type AccessLevel,
  AGENT_GRANTS,
  CONNECTORS,
  type Connector,
  SESSIONS,
} from './sample';

/**
 * The connections list of SyncLogin, copied from Macro's integrations table:
 * a search with Eigenen Connector hinzufügen beside it, then one table with a
 * header row (Name, Kategorie, Status, Aktionen) and a row per connection, the
 * connected ones first. Each row has its status, a primary action and an
 * overflow menu. Demo tools only; the screens render nothing otherwise.
 */

/** The state a connection row shows: in use, not connected, off or needing renewal. */
export type RowStatus = 'connected' | 'available' | 'off' | 'renewal';

/** A connector together with the state its row shows. */
export type RowSpec = { connector: Connector; status: RowStatus };

const noop = () => undefined;

/** The address the organisation admin allowlists at Pipedrive. A URL, so not translated. */
const SYNCLOGIN_ALLOWLIST_URL =
  'https://connect.synclogin.example/v1/oauth/callback';
/** Pipedrive's own site, used for the external links of the demo. */
const PIPEDRIVE_URL = 'https://www.pipedrive.com/';

/** Scope labels by their sample key. Each calls `t()` when rendered. */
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

/** Category labels by their sample key. Each calls `t()` when rendered. */
const CATEGORY_LABELS: Record<string, () => string> = {
  connCategoryCrm: () => t('demoSynclogin.connCategoryCrm'),
  connCategoryMail: () => t('demoSynclogin.connCategoryMail'),
  connCategoryCalendar: () => t('demoSynclogin.connCategoryCalendar'),
  connCategoryFiles: () => t('demoSynclogin.connCategoryFiles'),
  connCategoryChat: () => t('demoSynclogin.connCategoryChat'),
  connCategoryKnowledge: () => t('demoSynclogin.connCategoryKnowledge'),
  connCategoryTasks: () => t('demoSynclogin.connCategoryTasks'),
  connCategoryDev: () => t('demoSynclogin.connCategoryDev'),
  connCategoryCustom: () => t('demoSynclogin.connCategoryCustom'),
};

/** Agent and device names by their sample key. Each calls `t()` when rendered. */
const HOLDER_NAMES: Record<string, () => string> = {
  connAgentAssistant: () => t('demoSynclogin.connAgentAssistant'),
  connAgentBookkeeping: () => t('demoSynclogin.connAgentBookkeeping'),
  connAgentScheduler: () => t('demoSynclogin.connAgentScheduler'),
  connDeviceLaptop: () => t('demoSynclogin.connDeviceLaptop'),
  connDevicePhone: () => t('demoSynclogin.connDevicePhone'),
  connDeviceTablet: () => t('demoSynclogin.connDeviceTablet'),
};

/** The level each Pipedrive scope is set to in the demo. Kept here, not in sample.ts. */
const PIPEDRIVE_SCOPE_LEVELS: Record<string, AccessLevel> = {
  contacts: 'always',
  deals: 'ask',
};

/** Erlauben, Fragen or Nie, with the icon and tone of the settings list. */
const LEVEL_VIEW: Record<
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

const MENU_ICONS: Record<ConnectionMenuIcon, Component<{ class?: string }>> = {
  disable: PowerIcon,
  rename: PencilSimpleIcon,
  reconnect: ArrowsClockwiseIcon,
  disconnect: LinkBreakIcon,
  settings: GearIcon,
  external: ArrowUpRightIcon,
};

const DOT_STATE: Record<RowStatus, ConnectionState | undefined> = {
  connected: 'connected',
  available: undefined,
  off: 'disconnected',
  renewal: 'attention',
};

/** Joins names as a list in the interface language ("a, b and c"). */
export function joinNames(names: readonly string[]): string {
  return new Intl.ListFormat(formatLocale(), {
    style: 'long',
    type: 'conjunction',
  }).format(names);
}

function scopeLabel(key: string): string {
  return SCOPE_LABELS[key]?.() ?? t('demoSynclogin.connScopeOther');
}

/** The scope names of a connector, joined as a list. */
export function scopeSummary(connector: Connector): string {
  return joinNames(connector.scopes.map((scope) => scopeLabel(scope.labelKey)));
}

/** The category name of a connector, or nothing when the key is unknown. */
export function categoryLabel(key: string): string {
  return CATEGORY_LABELS[key]?.() ?? '';
}

/** The sample connector with this id. Throws if the sample lacks it. */
function connectorById(id: string): Connector {
  const found = CONNECTORS.find((connector) => connector.id === id);
  if (!found) throw new Error(`Unknown demo connector: ${id}`);
  return found;
}

/** The connectors the list screens show: three in use and one available. */
function defaultRows(): RowSpec[] {
  return [
    { connector: connectorById('pipedrive'), status: 'connected' },
    { connector: connectorById('gmail'), status: 'connected' },
    { connector: connectorById('google-calendar'), status: 'connected' },
    { connector: connectorById('google-drive'), status: 'available' },
  ];
}

/** The word a row shows for its state. */
export function statusWord(status: RowStatus): string {
  switch (status) {
    case 'connected':
      return t('demoSynclogin.connStatusConnected');
    case 'available':
      return t('demoSynclogin.lstStatusNotConnected');
    case 'off':
      return t('demoSynclogin.lstStatusOff');
    case 'renewal':
      return t('demoSynclogin.lstStatusRenewal');
  }
}

/**
 * The grid of a table row, from Macro's integrations list: the name, then the
 * category and status from the container's wide breakpoint, then the actions.
 */
export function ConnectorColumns(props: {
  role: 'row';
  class?: string;
  children: JSX.Element;
}) {
  return (
    <div
      role={props.role}
      class={cn(
        'grid items-center gap-3 grid-cols-[minmax(0,1fr)_auto]',
        '@[640px]/integrations:grid-cols-[minmax(0,1fr)_15rem_7rem_12.5rem]',
        props.class
      )}
    >
      {props.children}
    </div>
  );
}

/** The column headings of the connections table. */
export function ConnectorTableHeader() {
  return (
    <ConnectorColumns
      role="row"
      class="h-8 border-b border-ink/5 px-3 text-xs font-medium text-ink-extra-muted"
    >
      <span role="columnheader">{t('demoSynclogin.prvIntColName')}</span>
      <span role="columnheader" class="hidden @[640px]/integrations:block">
        {t('demoSynclogin.prvIntColCategory')}
      </span>
      <span role="columnheader" class="hidden @[640px]/integrations:block">
        {t('demoSynclogin.prvIntColStatus')}
      </span>
      <span role="columnheader" class="sr-only">
        {t('demoSynclogin.prvIntColActions')}
      </span>
    </ConnectorColumns>
  );
}

/**
 * The connections table, from Macro's integrations table: the column headings,
 * then the rows in one group. A search with no hits leaves the headings in
 * place and says so under them.
 */
export function ConnectorTable(props: {
  label: string;
  children?: JSX.Element;
  /** Shown under the headings when nothing matches. */
  noMatch?: string;
}) {
  return (
    <div
      role="table"
      aria-label={props.label}
      class="@container/integrations -mx-3 flex min-w-0 flex-col"
    >
      <ConnectorTableHeader />
      <div
        role="rowgroup"
        class="flex flex-col [&>[role=row]:not(:first-child)]:border-t [&>[role=row]:not(:first-child)]:border-ink/5"
      >
        {props.children}
      </div>
      <Show when={props.noMatch}>
        {(text) => <p class="px-3 py-6 text-sm text-ink-muted">{text()}</p>}
      </Show>
    </div>
  );
}

/**
 * The row's overflow menu, from Macro's ConnectionMore: the same items and
 * markup, with the trigger at icon-xl for phones and an optional open state.
 * ConnectionMore itself is not extended here (it sits outside this change and
 * has no size or defaultOpen option, and its trigger label is English), so this
 * copy takes both.
 */
export function RowMenu(props: {
  items: readonly ConnectionMenuItem[];
  defaultOpen?: boolean;
}) {
  return (
    <Show when={props.items.length > 0}>
      <Dropdown defaultOpen={props.defaultOpen}>
        <Dropdown.Trigger
          aria-label={t('demoSynclogin.lstMore')}
          variant="ghost"
          size="icon-xl"
          class="text-ink-muted hover:text-ink"
        >
          <DotsThreeIcon class="size-5" />
        </Dropdown.Trigger>
        <Dropdown.Content class="w-48">
          <Dropdown.Group>
            <For each={props.items}>
              {(item) => {
                const Icon = MENU_ICONS[item.icon];
                return (
                  <Dropdown.Item
                    class={
                      item.danger
                        ? 'text-failure data-highlighted:bg-failure-bg'
                        : undefined
                    }
                    disabled={item.disabled}
                    onSelect={item.onSelect}
                  >
                    <Icon class="size-4" />
                    {item.label}
                  </Dropdown.Item>
                );
              }}
            </For>
          </Dropdown.Group>
        </Dropdown.Content>
      </Dropdown>
    </Show>
  );
}

/** The main action of a row by its state, when the caller does not pass one. */
function primaryFor(status: RowStatus): JSX.Element {
  switch (status) {
    case 'connected':
      return (
        <Button variant="secondary" size="sheet">
          {t('demoSynclogin.connManage')}
        </Button>
      );
    case 'available':
      return (
        <Button variant="secondary" size="sheet">
          {t('demoSynclogin.connConnect')}
        </Button>
      );
    case 'off':
      return (
        <Button variant="secondary" size="sheet">
          {t('demoSynclogin.lstEnable')}
        </Button>
      );
    case 'renewal':
      return (
        <Button variant="primary" size="sheet">
          {t('demoSynclogin.lstReconnect')}
        </Button>
      );
  }
}

/** The overflow menu items by state. Actions are demo-only, so they do nothing. */
function menuItemsFor(status: RowStatus): ConnectionMenuItem[] {
  const disconnect = (disabled = false): ConnectionMenuItem => ({
    label: t('demoSynclogin.lstDisconnect'),
    icon: 'disconnect',
    danger: true,
    disabled,
    onSelect: noop,
  });
  switch (status) {
    case 'connected':
      return [
        {
          label: t('demoSynclogin.lstRename'),
          icon: 'rename',
          onSelect: noop,
        },
        {
          label: t('demoSynclogin.lstDisable'),
          icon: 'disable',
          onSelect: noop,
        },
        {
          label: t('demoSynclogin.lstReconnect'),
          icon: 'reconnect',
          onSelect: noop,
        },
        {
          label: t('demoSynclogin.lstSettings'),
          icon: 'settings',
          onSelect: noop,
        },
        {
          label: t('demoSynclogin.lstOpenExternal'),
          icon: 'external',
          onSelect: noop,
        },
        disconnect(),
      ];
    case 'off':
      return [
        {
          label: t('demoSynclogin.lstReconnect'),
          icon: 'reconnect',
          onSelect: noop,
        },
        disconnect(),
      ];
    case 'renewal':
      return [disconnect()];
    case 'available':
      return [disconnect(true)];
  }
}

/**
 * One row of the connections table, from Macro's integrations row: icon, name
 * with its badges (the kind, then the status dot and word on phones), the
 * description, the category, the status and the trailing actions. The name
 * wraps on phones rather than being cut off.
 */
export function IntegrationRow(props: {
  name: string;
  icon: JSX.Element;
  kind: 'native' | 'mcp';
  /** Shown right after the name, e.g. the über SyncLogin badge. */
  badge?: JSX.Element;
  description: string;
  /** Shown under the description, e.g. the last use or the admin setup. */
  note?: JSX.Element;
  categories: string[];
  status: RowStatus;
  /** Overrides the status word, e.g. how the row is signed in. */
  statusLabel?: string;
  children?: JSX.Element;
}) {
  const muted = () => props.status === 'off';
  const word = () => props.statusLabel ?? statusWord(props.status);
  const dotState = () => DOT_STATE[props.status];
  const kindLabel = () =>
    props.kind === 'mcp'
      ? t('demoSynclogin.prvIntKindMcp')
      : t('demoSynclogin.prvIntKindNative');
  const kindHint = () =>
    props.kind === 'mcp'
      ? t('demoSynclogin.prvIntKindMcpHint')
      : t('demoSynclogin.prvIntKindNativeHint');
  return (
    <ConnectorColumns
      role="row"
      class="min-h-14 rounded-lg px-3 py-2 text-sm not-touch:hover:bg-list-hover focus-within:bg-list-hover"
    >
      <div role="cell" class="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          class={cn(
            'flex size-5 shrink-0 items-center justify-center [&_img]:size-5 [&_svg]:size-5',
            muted() && 'opacity-50'
          )}
        >
          {props.icon}
        </span>
        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
          <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span
              class={cn(
                'min-w-0 break-words font-medium',
                muted() ? 'text-ink-muted' : 'text-ink'
              )}
            >
              {props.name}
            </span>
            {props.badge}
            <Badge
              variant="outline"
              size="xs"
              class="shrink-0 text-ink-muted"
              title={kindHint()}
            >
              {kindLabel()}
            </Badge>
            <span class="flex items-center gap-1.5 text-xs text-ink-muted @[640px]/integrations:hidden">
              <Show when={dotState()}>
                {(state) => <StatusDot state={state()} />}
              </Show>
              {word()}
            </span>
          </div>
          <span
            class="ph-no-capture min-w-0 truncate text-xs text-ink-extra-muted"
            title={props.description}
          >
            {props.description}
          </span>
          {props.note}
        </div>
      </div>
      <div role="cell" class="hidden min-w-0 @[640px]/integrations:block">
        <CategoryTags categories={props.categories} />
      </div>
      <div
        role="cell"
        class="hidden items-center gap-1.5 text-xs text-ink-muted @[640px]/integrations:flex"
      >
        <Show when={dotState()}>
          {(state) => <StatusDot state={state()} />}
        </Show>
        <span>{word()}</span>
      </div>
      <div role="cell" class="flex shrink-0 items-center justify-end gap-1">
        {props.children}
      </div>
    </ConnectorColumns>
  );
}

/**
 * One connection row: the connector's icon, name and scope summary, its
 * category and status, and the primary action with the overflow menu. The
 * primary action and the menu default to what the row's state calls for.
 */
export function ConnectorRow(props: {
  connector: Connector;
  status: RowStatus;
  primary?: JSX.Element;
  items?: readonly ConnectionMenuItem[];
  menuOpen?: boolean;
  /** Shown under the scope summary, e.g. the admin setup note. */
  note?: JSX.Element;
  /** Shown under the scope summary, e.g. when the app was last used. */
  lastUsed?: string;
}) {
  const Icon = props.connector.icon;
  const category = categoryLabel(props.connector.categoryKey);
  return (
    <IntegrationRow
      name={props.connector.name}
      icon={<Icon class="size-5" />}
      kind="mcp"
      badge={
        <Show when={props.connector.viaSyncLogin}>
          <Badge variant="outline" size="sm">
            {t('demoSynclogin.connViaSyncLogin')}
          </Badge>
        </Show>
      }
      description={scopeSummary(props.connector)}
      note={
        <>
          {props.note}
          <Show when={props.lastUsed}>
            {(text) => <span class="text-xs text-ink-muted">{text()}</span>}
          </Show>
        </>
      }
      categories={category ? [category] : []}
      status={props.status}
    >
      {props.primary ?? primaryFor(props.status)}
      <RowMenu
        items={props.items ?? menuItemsFor(props.status)}
        defaultOpen={props.menuOpen}
      />
    </IntegrationRow>
  );
}

/** Whether the text is an http or https address the connector can use. */
export function ConnectorAddCustomDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialName?: string;
  initialAddress?: string;
}) {
  const [name, setName] = createSignal(props.initialName ?? '');
  const [address, setAddress] = createSignal(props.initialAddress ?? '');
  const canAdd = () => name().trim() !== '' && address().trim() !== '';

  const add = () => {
    if (!canAdd()) return;
    props.onOpenChange(false);
  };

  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open) props.onOpenChange(false);
      }}
      position="center"
      visibleScrim
      class="w-100"
    >
      <Panel depth={2} class="rounded-xl">
        <Panel.Header class="p-6">
          <span class="text-ink text-sm font-semibold">
            {t('demoSynclogin.lstAddCustomTitle')}
          </span>
        </Panel.Header>
        <Panel.Body class="p-6 flex flex-col gap-5">
          <div class="flex flex-col gap-4">
            <label class="flex flex-col gap-1.5">
              <span class="text-xs text-ink-muted">
                {t('demoSynclogin.lstFieldName')}
              </span>
              <input
                type="text"
                class="settings-input w-full"
                placeholder={t('demoSynclogin.lstFieldNamePlaceholder')}
                value={name()}
                onInput={(e) => setName(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') add();
                }}
              />
            </label>
            <label class="flex flex-col gap-1.5">
              <span class="text-xs text-ink-muted">
                {t('demoSynclogin.lstFieldAddress')}
              </span>
              <input
                type="url"
                class="settings-input w-full"
                placeholder={t('demoSynclogin.lstFieldAddressPlaceholder')}
                value={address()}
                onInput={(e) => setAddress(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') add();
                }}
              />
            </label>
          </div>

          <div class="flex flex-wrap justify-end gap-2 pt-1">
            <Button
              variant="ghost"
              size="sheet"
              onClick={() => props.onOpenChange(false)}
            >
              {t('demoSynclogin.connCancel')}
            </Button>
            <Button
              variant="primary"
              size="sheet"
              disabled={!canAdd()}
              onClick={add}
            >
              {t('demoSynclogin.lstAdd')}
            </Button>
          </div>
        </Panel.Body>
      </Panel>
    </Dialog>
  );
}

/**
 * The searchable list: search with the add button beside it, then one table
 * with the connected rows first and the available rows after. A search with no
 * hits keeps the table and says so under its headings.
 */
function ConnectorsList(props: {
  query?: string;
  rows: readonly RowSpec[];
  /** The connector whose overflow menu opens on mount. */
  menuOpenFor?: string;
}) {
  const [query, setQuery] = createSignal(props.query ?? '');
  const [adding, setAdding] = createSignal(false);
  const needle = () => query().trim().toLowerCase();

  const matches = (row: RowSpec) =>
    needle() === '' ||
    row.connector.name.toLowerCase().includes(needle()) ||
    scopeSummary(row.connector).toLowerCase().includes(needle());

  const inUse = () =>
    props.rows.filter((row) => row.status !== 'available' && matches(row));
  const available = () =>
    props.rows.filter((row) => row.status === 'available' && matches(row));
  const noMatch = () =>
    needle() !== '' && inUse().length === 0 && available().length === 0;

  return (
    <div class="flex flex-col gap-4">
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

      <Show when={inUse().length === 0 && needle() === ''}>
        <p class="text-sm text-ink-muted">{t('demoSynclogin.lstEmptyInUse')}</p>
      </Show>

      <ConnectorTable
        label={t('demoSynclogin.connTitle')}
        noMatch={
          noMatch()
            ? t('demoSynclogin.lstNoMatch', { query: query().trim() })
            : undefined
        }
      >
        <For each={[...inUse(), ...available()]}>
          {(row) => (
            <ConnectorRow
              connector={row.connector}
              status={row.status}
              menuOpen={row.connector.id === props.menuOpenFor}
            />
          )}
        </For>
      </ConnectorTable>

      <ConnectorAddCustomDialog open={adding()} onOpenChange={setAdding} />
    </div>
  );
}

/** The rename dialog for a connection: a name field, Speichern and Abbrechen. */
function RenameDialog(props: { initialName: string }) {
  const [name, setName] = createSignal(props.initialName);
  return (
    <Dialog
      open
      onOpenChange={noop}
      position="center"
      visibleScrim
      class="w-100"
    >
      <Panel depth={2} class="rounded-xl">
        <Panel.Header class="px-6">
          <span class="text-ink text-sm font-semibold">
            {t('demoSynclogin.lstRename')}
          </span>
        </Panel.Header>
        <Panel.Body class="p-6 flex flex-col gap-5">
          <label class="flex flex-col gap-1.5">
            <span class="text-xs text-ink-muted">
              {t('demoSynclogin.lstFieldName')}
            </span>
            <input
              type="text"
              class="settings-input w-full"
              value={name()}
              onInput={(e) => setName(e.currentTarget.value)}
            />
          </label>
          <div class="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" size="sheet" onClick={noop}>
              {t('demoSynclogin.connCancel')}
            </Button>
            <Button
              variant="secondary"
              size="sheet"
              disabled={name().trim() === ''}
              onClick={noop}
            >
              {t('demoSynclogin.lstSave')}
            </Button>
          </div>
        </Panel.Body>
      </Panel>
    </Dialog>
  );
}

/** The holders of Pipedrive access, the body of the disconnect confirmation. */
function DisconnectPreview() {
  const pipedrive = connectorById('pipedrive');
  const grants = AGENT_GRANTS.filter(
    (grant) => grant.connectorId === 'pipedrive'
  );
  const sessions = SESSIONS.filter(
    (session) => session.connectorId === 'pipedrive'
  );
  const scopesOf = (ids: readonly string[]) =>
    joinNames(
      ids.map((id) =>
        scopeLabel(
          pipedrive.scopes.find((scope) => scope.id === id)?.labelKey ?? ''
        )
      )
    );
  return (
    <div class="flex flex-col gap-3">
      <p>{t('demoSynclogin.lstDisconnectEnds')}</p>
      <Show when={grants.length > 0}>
        <div class="flex flex-col gap-1">
          <span class="text-xs font-medium text-ink-muted">
            {t('demoSynclogin.lstGrantsHeading')}
          </span>
          <ul class="flex flex-col gap-1">
            <For each={grants}>
              {(grant) => (
                <li>
                  {t('demoSynclogin.lstHolderScopes', {
                    name: HOLDER_NAMES[grant.name]?.() ?? '',
                    scopes: scopesOf(grant.scopeIds),
                  })}
                </li>
              )}
            </For>
          </ul>
        </div>
      </Show>
      <Show when={sessions.length > 0}>
        <div class="flex flex-col gap-1">
          <span class="text-xs font-medium text-ink-muted">
            {t('demoSynclogin.lstSessionsHeading')}
          </span>
          <ul class="flex flex-col gap-1">
            <For each={sessions}>
              {(session) => (
                <li>
                  {t('demoSynclogin.lstHolderScopes', {
                    name: HOLDER_NAMES[session.holderName]?.() ?? '',
                    scopes: scopesOf(session.scopeIds),
                  })}
                </li>
              )}
            </For>
          </ul>
        </div>
      </Show>
      <p class="text-xs text-ink-muted">
        {t('demoSynclogin.lstDisconnectNote')}
      </p>
    </div>
  );
}

/** The admin setup note of a catalog app, shown expanded: steps, URL, link. */
function OrgSetupDetails() {
  return (
    <div class="flex flex-col gap-1 text-xs text-ink-muted">
      <p class="text-sm font-medium text-ink">
        {t('demoSynclogin.lstOrgSetupToggle')}
      </p>
      <div class="flex flex-col gap-1">
        <p>{t('demoSynclogin.lstOrgSetupSummary')}</p>
        <ol class="list-decimal pl-4">
          <li>{t('demoSynclogin.lstOrgSetupStep1')}</li>
          <li>{t('demoSynclogin.lstOrgSetupStep2')}</li>
          <li>{t('demoSynclogin.lstOrgSetupStep3')}</li>
          <li>{t('demoSynclogin.lstOrgSetupStep4')}</li>
        </ol>
        <code class="break-all">{SYNCLOGIN_ALLOWLIST_URL}</code>
        <a
          class="w-fit underline touch:min-h-11"
          href={PIPEDRIVE_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('demoSynclogin.lstOrgSetupWhere')}
        </a>
      </div>
    </div>
  );
}

/** The loading state of the connections list: the title and a loading line. */
export function ConnectorsLoadingScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  return (
    <SettingsSection title={t('demoSynclogin.connTitle')}>
      <p class="text-sm text-ink-muted">{t('demoSynclogin.lstLoading')}</p>
    </SettingsSection>
  );
}

/** The list could not load: an error status with Retry, the list below it. */
export function ConnectorsErrorScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  return (
    <SettingsSection title={t('demoSynclogin.connTitle')}>
      <div
        role="status"
        class="flex flex-wrap items-center gap-3 text-sm text-ink-muted"
      >
        {t('demoSynclogin.lstErrorLoad')}
        <Button variant="secondary" size="sheet">
          {t('demoSynclogin.lstRetry')}
        </Button>
      </div>
      <ConnectorsList rows={defaultRows()} />
    </SettingsSection>
  );
}

/** No app connected yet: the note says so, Pipedrive is available. */
export function ConnectorsEmptyScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  return (
    <SettingsSection title={t('demoSynclogin.connTitle')}>
      <ConnectorsList
        rows={[{ connector: connectorById('pipedrive'), status: 'available' }]}
      />
    </SettingsSection>
  );
}

/** A search for "Xyz" with no match: the field holds it, the message names it. */
export function ConnectorsSearchEmptyScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  return (
    <SettingsSection title={t('demoSynclogin.connTitle')}>
      <ConnectorsList query="Xyz" rows={defaultRows()} />
    </SettingsSection>
  );
}

/** The connected list with the Pipedrive row's overflow menu open. */
export function ConnectorsMenuScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  return (
    <SettingsSection title={t('demoSynclogin.connTitle')}>
      <ConnectorsList rows={defaultRows()} menuOpenFor="pipedrive" />
    </SettingsSection>
  );
}

/**
 * The add custom dialog over the list. Its name and address are filled in
 * and the dialog is open; Macro's dialog shows no address error.
 */
export function ConnectorAddCustomScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  return (
    <SettingsSection title={t('demoSynclogin.connTitle')}>
      <ConnectorsList rows={defaultRows()} />
      <ConnectorAddCustomDialog
        open
        onOpenChange={noop}
        initialName={t('demoSynclogin.lstAddNameValue')}
        initialAddress={t('demoSynclogin.lstAddressValue')}
      />
    </SettingsSection>
  );
}

/** The rename dialog for the Pipedrive connection, over the list. */
export function ConnectorRenameScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  return (
    <SettingsSection title={t('demoSynclogin.connTitle')}>
      <ConnectorsList rows={defaultRows()} />
      <RenameDialog initialName={t('demoSynclogin.lstRenameValue')} />
    </SettingsSection>
  );
}

/** Pipedrive after it was turned off: status Aus, why it matters, Einschalten. */
export function ConnectorDisabledScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  const pipedrive = connectorById('pipedrive');

  return (
    <SettingsSection
      title={pipedrive.name}
      description={t('demoSynclogin.lstDisabledBody')}
    >
      <SettingsCard>
        <ConnectorTable label={pipedrive.name}>
          <ConnectorRow connector={pipedrive} status="off" />
        </ConnectorTable>
      </SettingsCard>
    </SettingsSection>
  );
}

/** Pipedrive needs renewal: the token expired, Neu verbinden is primary. */
export function ConnectorReauthScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  const pipedrive = connectorById('pipedrive');

  return (
    <SettingsSection
      title={pipedrive.name}
      description={t('demoSynclogin.lstReauthBody')}
    >
      <SettingsCard>
        <ConnectorTable label={pipedrive.name}>
          <ConnectorRow connector={pipedrive} status="renewal" />
        </ConnectorTable>
      </SettingsCard>
    </SettingsSection>
  );
}

/** The Trennen confirmation for Pipedrive, with the grants and sessions that end. */
export function ConnectorDisconnectScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  return (
    <SettingsSection title={t('demoSynclogin.connTitle')}>
      <ConnectorsList rows={defaultRows()} />
      <ConfirmDialog
        open
        onOpenChange={noop}
        title={t('demoSynclogin.connDisconnectTitle', { name: 'Pipedrive' })}
        body={<DisconnectPreview />}
        confirmLabel={t('demoSynclogin.connDisconnectConfirm')}
        cancelLabel={t('demoSynclogin.connCancel')}
        tone="danger"
        onConfirm={noop}
      />
    </SettingsSection>
  );
}

/** The settings of the Pipedrive connection: account, scopes, open in Pipedrive. */
export function ConnectorSettingsScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  const pipedrive = connectorById('pipedrive');
  const scopeRows = pipedrive.scopes.map((scope) => ({
    id: scope.id,
    label: scopeLabel(scope.labelKey),
    level: PIPEDRIVE_SCOPE_LEVELS[scope.id] ?? 'ask',
  }));

  return (
    <SettingsSection
      title={pipedrive.name}
      description={t('demoSynclogin.connPurposeCrm')}
    >
      <SettingsCard>
        <ConnectorTable label={pipedrive.name}>
          <ConnectorRow connector={pipedrive} status="connected" />
        </ConnectorTable>
      </SettingsCard>

      <SettingsCard>
        <Item>
          <Item.Content>
            <Item.Title>{t('demoSynclogin.lstSettingsAccount')}</Item.Title>
            <Item.Description>
              {t('demoSynclogin.lstSettingsAccountName')}
            </Item.Description>
          </Item.Content>
        </Item>
      </SettingsCard>

      <div class="flex flex-col gap-2">
        <h3 class="text-sm font-medium text-ink-muted">
          {t('demoSynclogin.connPermissionsTitle')}
        </h3>
        <SettingsCard>
          <For each={scopeRows}>
            {(row) => {
              const view = LEVEL_VIEW[row.level];
              const LevelIcon = view.icon;
              return (
                <Item>
                  <Item.Content>
                    <Item.Title>{row.label}</Item.Title>
                  </Item.Content>
                  <Item.Actions>
                    <span
                      class={cn('flex items-center gap-1.5 text-sm', view.tone)}
                    >
                      <LevelIcon class="size-4" />
                      {view.label()}
                    </span>
                  </Item.Actions>
                </Item>
              );
            }}
          </For>
        </SettingsCard>
      </div>

      <SettingsCard>
        <a
          href={PIPEDRIVE_URL}
          target="_blank"
          rel="noopener noreferrer"
          class="flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-medium text-ink not-touch:hover:bg-list-hover"
        >
          {t('demoSynclogin.lstSettingsOpenPipedrive')}
          <ArrowUpRightIcon class="size-4 shrink-0 text-ink-muted" />
        </a>
      </SettingsCard>
    </SettingsSection>
  );
}

/** Before Pipedrive can be connected, the admin sets it up: note, steps, disabled Verbinden. */
export function ConnectorOrgSetupScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  const pipedrive = connectorById('pipedrive');
  return (
    <SettingsSection title={pipedrive.name}>
      <SettingsCard>
        <ConnectorTable label={pipedrive.name}>
          <ConnectorRow
            connector={pipedrive}
            status="available"
            primary={
              <Button variant="secondary" size="sheet" disabled>
                {t('demoSynclogin.connConnect')}
              </Button>
            }
            note={<OrgSetupDetails />}
          />
        </ConnectorTable>
      </SettingsCard>
      <p class="text-sm text-ink-muted">
        {t('demoSynclogin.lstOrgSetupReason')}
      </p>
    </SettingsSection>
  );
}
