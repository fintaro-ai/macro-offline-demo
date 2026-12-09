import { SearchBar } from '@app/components/view-shell';
import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import { CategoryTags } from '@app/features/settings/connections/integrations-list';
import { StatusDot } from '@app/features/settings/integration-ui';
import {
  SettingsCard,
  SettingsSection,
} from '@app/features/settings/primitives';
import { t } from '@app/lib/i18n';
import GmailIcon from '@icon/gmail-color.svg';
import ArrowSquareOutIcon from '@icon/system/regular/arrow-square-out.svg';
import CalendarIcon from '@icon/system/regular/calendar-blank.svg';
import ClockCounterClockwiseIcon from '@icon/system/regular/clock-counter-clockwise.svg';
import DownloadIcon from '@icon/system/regular/download-simple.svg';
import UsersIcon from '@icon/system/regular/users-three.svg';
import { Badge, Button, ConfirmDialog, cn, Item } from '@ui';
import { createSignal, For, type JSX, Show } from 'solid-js';
import { CONNECTORS } from './sample';
import { ConnectorRow, ConnectorTable } from './views-list';

/**
 * Privacy views of SyncLogin connections and the Integrationen list with its
 * Über SyncLogin group. The Integrationen list copies Macro's integrations
 * table (the rows of views-list.tsx). The export, processor agreement, protocol
 * and entry deletion have no Macro counterpart in features/settings or
 * features/connector-import: they are SyncLogin-only views, built from Macro's
 * Item, SettingsSection and ConfirmDialog parts. Demo data only; no request is
 * sent. Demo tools only; each screen renders nothing otherwise.
 */

/** Whether an integration is in use or only available. */
type IntegrationStatus = 'connected' | 'available';

/** One entry of the connection protocol: what happened, by whom, when, and the scope. */
type ProtocolEntry = {
  id: string;
  what: () => string;
  scope: () => string;
  minutesAgo: number;
};

/** The demo entry the delete dialog removes. */
const DELETE_TARGET_ENTRY: ProtocolEntry = {
  id: 'protocol-deal-read',
  what: () => t('demoSynclogin.prvProtoWhatDealRead'),
  scope: () => t('demoSynclogin.prvScopeDealsRead'),
  minutesAgo: 4,
};

/** Demo protocol entries of the Pipedrive connection. */
const PROTOCOL_ENTRIES: readonly ProtocolEntry[] = [
  DELETE_TARGET_ENTRY,
  {
    id: 'protocol-contacts-read',
    what: () => t('demoSynclogin.prvProtoWhatContactsRead'),
    scope: () => t('demoSynclogin.prvScopeContactsRead'),
    minutesAgo: 35,
  },
  {
    id: 'protocol-deal-write',
    what: () => t('demoSynclogin.prvProtoWhatDealWrite'),
    scope: () => t('demoSynclogin.prvScopeDealsWrite'),
    minutesAgo: 180,
  },
];

/** Days a protocol entry is kept, as the demo retention states it. */
const PROTOCOL_RETENTION_DAYS = 90;

const noop = () => {};

/** When a protocol entry happened, as minutes or hours ago. */
function whenText(minutesAgo: number): string {
  if (minutesAgo < 60) {
    return t('demoSynclogin.prvProtoMinutesAgo', { count: minutesAgo });
  }
  return t('demoSynclogin.prvProtoHoursAgo', {
    count: Math.round(minutesAgo / 60),
  });
}

/** The status word of a row; available rows have none. */
function statusWord(status: IntegrationStatus): string | undefined {
  if (status === 'connected') return t('demoSynclogin.prvIntStatusConnected');
  return undefined;
}

/**
 * The Macro integrations list's column grid: name, then category and status
 * from the container's wide breakpoint, then the actions.
 */
function SyncColumns(props: {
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

/**
 * One integration row from Macro's integrations list: icon, name with its kind
 * badge, description, categories, status, and the trailing actions.
 */
function SyncIntegrationRow(props: {
  name: string;
  icon: JSX.Element;
  kind: 'native' | 'mcp';
  /** Shown right after the name, e.g. the über SyncLogin badge. */
  badge?: JSX.Element;
  description: string;
  categories: string[];
  status: IntegrationStatus;
  children?: JSX.Element;
}) {
  const word = () => statusWord(props.status);
  const dotState = () =>
    props.status === 'available' ? undefined : props.status;
  const kindLabel = () =>
    props.kind === 'mcp'
      ? t('demoSynclogin.prvIntKindMcp')
      : t('demoSynclogin.prvIntKindNative');
  const kindHint = () =>
    props.kind === 'mcp'
      ? t('demoSynclogin.prvIntKindMcpHint')
      : t('demoSynclogin.prvIntKindNativeHint');
  return (
    <SyncColumns
      role="row"
      class="min-h-14 rounded-lg px-3 py-2 text-sm not-touch:hover:bg-list-hover focus-within:bg-list-hover"
    >
      <div role="cell" class="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          class="flex size-5 shrink-0 items-center justify-center [&_img]:size-5 [&_svg]:size-5"
        >
          {props.icon}
        </span>
        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
          <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span class="min-w-0 break-words font-medium text-ink">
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
        <span>{word() ?? '—'}</span>
      </div>
      <div role="cell" class="flex shrink-0 items-center justify-end gap-1">
        {props.children}
      </div>
    </SyncColumns>
  );
}

/**
 * The data export of the connection data (Art. 15 and 20 DSGVO) while it is
 * being prepared: a progress bar with its wording, and Abbrechen. Demo tools
 * only; renders nothing otherwise.
 */
export function PrivacyExportScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  return (
    <div class="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-6">
      <SettingsSection
        title={t('demoSynclogin.prvExportSection')}
        description={t('demoSynclogin.prvExportSectionDescription')}
      >
        <SettingsCard>
          <Item class="flex-wrap">
            <Item.Media>
              <DownloadIcon class="size-5" />
            </Item.Media>
            <Item.Content class="basis-[calc(100%-3.25rem)] sm:basis-0">
              <Item.Title>
                {t('demoSynclogin.prvExportRunningTitle')}
              </Item.Title>
              <Item.Description>
                {t('demoSynclogin.prvExportRunningDescription')}
              </Item.Description>
              <div class="flex flex-col gap-2 pt-2">
                <div
                  role="progressbar"
                  aria-label={t('demoSynclogin.prvExportProgressLabel')}
                  aria-valuetext={t('demoSynclogin.prvExportPreparing')}
                  class="h-1.5 w-full overflow-hidden rounded-full bg-ink/10"
                >
                  <div class="h-full w-2/5 rounded-full bg-accent animate-indeterminate-bar" />
                </div>
                <span class="text-xs text-ink-muted">
                  {t('demoSynclogin.prvExportPreparing')}
                </span>
              </div>
            </Item.Content>
            <Item.Actions class="pl-[3.25rem] sm:pl-0">
              <Button variant="ghost" size="sheet">
                {t('demoSynclogin.prvExportCancel')}
              </Button>
            </Item.Actions>
          </Item>
        </SettingsCard>
      </SettingsSection>
    </div>
  );
}

/**
 * The processing agreement detail of Pipedrive as processor: its name, the AVV
 * badge, the data location still to be checked, a placeholder for the
 * sub-processors, and the link to the contract. No claim about where data is
 * processed. Demo tools only; renders nothing otherwise.
 */
export function PrivacyProcessorScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  return (
    <div class="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-6">
      <SettingsSection
        title={t('demoSynclogin.prvProcSection')}
        description={t('demoSynclogin.prvProcSectionDescription')}
      >
        <SettingsCard>
          <Item class="flex-wrap">
            <Item.Media>
              <UsersIcon class="size-5" />
            </Item.Media>
            <Item.Content class="basis-[calc(100%-3.25rem)] sm:basis-0">
              <Item.Title>Pipedrive</Item.Title>
              <Item.Description>
                {t('demoSynclogin.prvProcRole')}
              </Item.Description>
            </Item.Content>
          </Item>
          <Item class="flex-wrap">
            <Item.Content class="basis-full sm:basis-0">
              <Item.Title>{t('demoSynclogin.prvProcAvvLabel')}</Item.Title>
            </Item.Content>
            <Item.Actions class="w-full sm:w-auto">
              <Badge variant="success" size="sm">
                {t('demoSynclogin.prvProcAvvSigned')}
              </Badge>
            </Item.Actions>
          </Item>
          <Item class="flex-wrap">
            <Item.Content class="basis-full sm:basis-0">
              <Item.Title>{t('demoSynclogin.prvProcLocationLabel')}</Item.Title>
            </Item.Content>
            <Item.Actions class="w-full sm:w-auto">
              <Badge variant="outline" size="sm">
                {t('demoSynclogin.prvProcLocationPending')}
              </Badge>
            </Item.Actions>
          </Item>
          <Item class="flex-wrap">
            <Item.Content class="basis-full sm:basis-0">
              <Item.Title>{t('demoSynclogin.prvProcContractTitle')}</Item.Title>
              <Item.Description>
                {t('demoSynclogin.prvProcContractDescription')}
              </Item.Description>
            </Item.Content>
            <Item.Actions class="w-full sm:w-auto">
              <Button variant="ghost" size="sheet" class="w-full sm:w-auto">
                {t('demoSynclogin.prvProcContractOpen')}
                <ArrowSquareOutIcon class="size-4" />
              </Button>
            </Item.Actions>
          </Item>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        title={t('demoSynclogin.prvProcSubSection')}
        description={t('demoSynclogin.prvProcSubSectionDescription')}
      >
        <SettingsCard>
          <Item class="flex-wrap">
            <Item.Content class="basis-full">
              <Item.Title>{t('demoSynclogin.prvProcSubEmptyTitle')}</Item.Title>
              <Item.Description>
                {t('demoSynclogin.prvProcSubEmptyDescription')}
              </Item.Description>
            </Item.Content>
          </Item>
        </SettingsCard>
      </SettingsSection>
    </div>
  );
}

/**
 * The protocol of the Pipedrive connection: each entry with who acted (the
 * assistant), what was done, when, the scope, that no content is stored, and
 * the retention period. Demo tools only; renders nothing otherwise.
 */
export function PrivacyProtocolScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  return (
    <div class="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-6">
      <SettingsSection
        title={t('demoSynclogin.prvProtoSection')}
        description={t('demoSynclogin.prvProtoSectionDescription')}
      >
        <SettingsCard>
          <For each={PROTOCOL_ENTRIES}>
            {(entry) => (
              <Item class="flex-wrap">
                <Item.Media>
                  <ClockCounterClockwiseIcon class="size-5" />
                </Item.Media>
                <Item.Content class="basis-[calc(100%-3.25rem)] sm:basis-0">
                  <Item.Title>{entry.what()}</Item.Title>
                  <Item.Description>
                    {t('demoSynclogin.prvProtoBy', {
                      name: t('demoSynclogin.prvProtoAssistant'),
                    })}
                  </Item.Description>
                  <Item.Metadata>
                    <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>{whenText(entry.minutesAgo)}</span>
                      <span>{entry.scope()}</span>
                      <span>{t('demoSynclogin.prvProtoNoContent')}</span>
                    </span>
                  </Item.Metadata>
                </Item.Content>
                <Item.Actions class="pl-[3.25rem] sm:pl-0">
                  <Badge variant="outline" size="sm">
                    {t('demoSynclogin.prvProtoRetention', {
                      count: PROTOCOL_RETENTION_DAYS,
                    })}
                  </Badge>
                </Item.Actions>
              </Item>
            )}
          </For>
        </SettingsCard>
      </SettingsSection>
    </div>
  );
}

/**
 * The danger confirmation that deletes one protocol entry: the entry's facts,
 * the retention reason, and Löschen beside Abbrechen. It opens on mount, over
 * the protocol list it deletes from. Demo tools only; renders nothing otherwise.
 */
export function PrivacyDeleteEntryScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  const entry = DELETE_TARGET_ENTRY;

  return (
    <div class="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-6">
      <SettingsSection
        title={t('demoSynclogin.prvProtoSection')}
        description={t('demoSynclogin.prvProtoSectionDescription')}
      >
        <SettingsCard>
          <Item class="flex-wrap">
            <Item.Media>
              <ClockCounterClockwiseIcon class="size-5" />
            </Item.Media>
            <Item.Content class="basis-[calc(100%-3.25rem)] sm:basis-0">
              <Item.Title>{entry.what()}</Item.Title>
              <Item.Metadata>
                <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>{whenText(entry.minutesAgo)}</span>
                  <span>{entry.scope()}</span>
                </span>
              </Item.Metadata>
            </Item.Content>
          </Item>
        </SettingsCard>
      </SettingsSection>

      <ConfirmDialog
        open
        onOpenChange={noop}
        title={t('demoSynclogin.prvDelTitle')}
        body={
          <div class="flex flex-col gap-4">
            <p class="text-sm text-ink-muted">
              {t('demoSynclogin.prvDelBody')}
            </p>
            <dl class="flex flex-col gap-2 text-sm">
              <div class="flex flex-wrap gap-x-2">
                <dt class="text-ink-muted">{t('demoSynclogin.prvDelWhat')}</dt>
                <dd class="text-ink">{entry.what()}</dd>
              </div>
              <div class="flex flex-wrap gap-x-2">
                <dt class="text-ink-muted">{t('demoSynclogin.prvDelWho')}</dt>
                <dd class="text-ink">{t('demoSynclogin.prvProtoAssistant')}</dd>
              </div>
              <div class="flex flex-wrap gap-x-2">
                <dt class="text-ink-muted">{t('demoSynclogin.prvDelWhen')}</dt>
                <dd class="text-ink">{whenText(entry.minutesAgo)}</dd>
              </div>
              <div class="flex flex-wrap gap-x-2">
                <dt class="text-ink-muted">{t('demoSynclogin.prvDelScope')}</dt>
                <dd class="text-ink">{entry.scope()}</dd>
              </div>
            </dl>
            <div class="flex flex-col gap-1 rounded-lg bg-ink/5 p-3 text-sm">
              <p class="font-medium text-ink">
                {t('demoSynclogin.prvDelRetentionTitle')}
              </p>
              <p class="text-ink-muted">
                {t('demoSynclogin.prvDelRetentionText', {
                  days: PROTOCOL_RETENTION_DAYS,
                })}
              </p>
            </div>
          </div>
        }
        confirmLabel={t('demoSynclogin.prvDelConfirm')}
        cancelLabel={t('demoSynclogin.prvDelCancel')}
        tone="danger"
        onConfirm={noop}
      />
    </div>
  );
}

/**
 * Settings → Integrationen (Variante B): Macro's integrations list with a
 * group Über SyncLogin holding the Pipedrive row (badge über SyncLogin, its
 * scope and status), beside the native Macro rows. Demo tools only; renders
 * nothing otherwise.
 */
export function IntegrationsSyncScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  const [query, setQuery] = createSignal('');
  const shown = (name: string) =>
    name.toLowerCase().includes(query().trim().toLowerCase());

  const syncLoginShown = () => shown('Pipedrive');
  const nativeShown = () => shown('Gmail') || shown('Google Calendar');
  const noneShown = () => !syncLoginShown() && !nativeShown();

  return (
    <div class="flex w-full flex-col gap-8 px-4 py-6">
      <SettingsSection
        title={t('demoSynclogin.prvIntSection')}
        description={t('demoSynclogin.prvIntSectionDescription')}
      >
        <SearchBar
          label={t('demoSynclogin.prvIntSearch')}
          placeholder={t('demoSynclogin.prvIntSearch')}
          value={query()}
          onValueChange={setQuery}
          class="w-full"
        />

        <div
          role="table"
          aria-label={t('demoSynclogin.prvIntSection')}
          class="@container/integrations -mx-3 flex min-w-0 flex-col"
        >
          <SyncColumns
            role="row"
            class="h-8 border-b border-ink/5 px-3 text-xs font-medium text-ink-extra-muted"
          >
            <span role="columnheader">{t('demoSynclogin.prvIntColName')}</span>
            <span
              role="columnheader"
              class="hidden @[640px]/integrations:block"
            >
              {t('demoSynclogin.prvIntColCategory')}
            </span>
            <span
              role="columnheader"
              class="hidden @[640px]/integrations:block"
            >
              {t('demoSynclogin.prvIntColStatus')}
            </span>
            <span role="columnheader" class="sr-only">
              {t('demoSynclogin.prvIntColActions')}
            </span>
          </SyncColumns>

          <Show when={syncLoginShown()}>
            <div role="rowgroup" class="flex flex-col">
              <h3 class="px-3 pt-3 pb-1 text-xs font-medium text-ink-muted">
                {t('demoSynclogin.prvIntGroupSyncLogin')}
              </h3>
              <SyncIntegrationRow
                name="Pipedrive"
                icon={<UsersIcon />}
                kind="mcp"
                badge={
                  <Badge variant="outline" size="xs">
                    {t('demoSynclogin.prvIntBadgeSyncLogin')}
                  </Badge>
                }
                description={t('demoSynclogin.prvIntPipedriveDescription')}
                categories={[t('demoSynclogin.prvIntCatCrm')]}
                status="connected"
              >
                <Button variant="secondary" size="sheet">
                  {t('demoSynclogin.prvIntManage')}
                </Button>
              </SyncIntegrationRow>
            </div>
          </Show>

          <Show when={nativeShown()}>
            <div role="rowgroup" class="flex flex-col">
              <h3 class="px-3 pt-3 pb-1 text-xs font-medium text-ink-muted">
                {t('demoSynclogin.prvIntGroupNative')}
              </h3>
              <Show when={shown('Gmail')}>
                <SyncIntegrationRow
                  name="Gmail"
                  icon={<GmailIcon />}
                  kind="native"
                  description={t('demoSynclogin.prvIntGmailDescription')}
                  categories={[t('demoSynclogin.prvIntCatMail')]}
                  status="connected"
                >
                  <Button variant="secondary" size="sheet">
                    {t('demoSynclogin.prvIntManage')}
                  </Button>
                </SyncIntegrationRow>
              </Show>
              <Show when={shown('Google Calendar')}>
                <div class="border-t border-ink/5">
                  <SyncIntegrationRow
                    name="Google Calendar"
                    icon={<CalendarIcon />}
                    kind="native"
                    description={t('demoSynclogin.prvIntCalendarDescription')}
                    categories={[t('demoSynclogin.prvIntCatCalendar')]}
                    status="available"
                  >
                    <Button variant="secondary" size="sheet">
                      {t('demoSynclogin.prvIntConnect')}
                    </Button>
                  </SyncIntegrationRow>
                </div>
              </Show>
            </div>
          </Show>

          <Show when={noneShown()}>
            <p class="px-3 py-6 text-sm text-ink-muted">
              {t('demoSynclogin.prvIntNoMatch', { query: query().trim() })}
            </p>
          </Show>
        </div>
      </SettingsSection>
    </div>
  );
}

/**
 * The connectors list while the agent tools are not available for the account:
 * Eigenen Connector hinzufügen and the Verfügbar section are left out, and one
 * line says why. The connected apps stay listed. Demo tools only; renders
 * nothing otherwise.
 */
export function ConnectorsNoAccessScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  const [query, setQuery] = createSignal('');
  const connectedRows = () =>
    CONNECTORS.filter(
      (connector) =>
        connector.status === 'connected' &&
        connector.name.toLowerCase().includes(query().trim().toLowerCase())
    );

  return (
    <SettingsSection
      title={t('demoSynclogin.prvNoAccessTitle')}
      description={t('demoSynclogin.prvNoAccessDescription')}
    >
      <SearchBar
        label={t('demoSynclogin.prvNoAccessSearch')}
        placeholder={t('demoSynclogin.prvNoAccessSearch')}
        value={query()}
        onValueChange={setQuery}
        class="w-full"
      />
      <p class="text-sm text-ink-muted">
        {t('demoSynclogin.prvNoAccessExplain')}
      </p>

      <SettingsCard>
        <ConnectorTable
          label={t('demoSynclogin.prvNoAccessTitle')}
          noMatch={
            connectedRows().length === 0
              ? t('demoSynclogin.prvNoAccessNoMatch', {
                  query: query().trim(),
                })
              : undefined
          }
        >
          <For each={connectedRows()}>
            {(connector) => (
              <ConnectorRow
                connector={connector}
                status="connected"
                primary={
                  <Button variant="secondary" size="sheet">
                    {t('demoSynclogin.prvIntManage')}
                  </Button>
                }
              />
            )}
          </For>
        </ConnectorTable>
      </SettingsCard>
    </SettingsSection>
  );
}
