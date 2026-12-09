import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import { ConnectionMore } from '@app/features/settings/connections/connection-more';
import {
  SettingsCard,
  SettingsSection,
} from '@app/features/settings/primitives';
import { formatLocale, t } from '@app/lib/i18n';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import RobotIcon from '@icon/system/regular/robot.svg';
import SpinnerIcon from '@icon/system/regular/spinner-gap.svg';
import TimerIcon from '@icon/system/regular/timer.svg';
import WarningCircleIcon from '@icon/system/regular/warning-circle.svg';
import XCircleIcon from '@icon/system/regular/x-circle.svg';
import { Badge, Button, Card, Item } from '@ui';
import { createSignal, onCleanup, Show } from 'solid-js';
import { CONNECTORS, type Connector, type ConnectorScope } from './sample';

/** The Pipedrive app from the sample data: every connect screen is about it. */
const PIPEDRIVE: Connector | undefined = CONNECTORS.find(
  (connector) => connector.id === 'pipedrive'
);

/** How long a connect waits for the consent, as the server's lifetime (ten minutes). */
const CONNECT_TIMEOUT_MS = 10 * 60 * 1000;

/** Scope labels by their sample key, translated when rendered. */
const SCOPE_LABELS: Record<string, () => string> = {
  connScopeContacts: () => t('demoSynclogin.connScopeContacts'),
  connScopeDeals: () => t('demoSynclogin.connScopeDeals'),
};

/** An unmapped scope key shows a generic label, never the raw key. */
function scopeLabel(scope: ConnectorScope): string {
  return SCOPE_LABELS[scope.labelKey]?.() ?? t('demoSynclogin.connScopeOther');
}

/** The connector's scopes as a list in the interface language ("a and b"). */
function scopeSummary(connector: Connector): string {
  return new Intl.ListFormat(formatLocale(), {
    style: 'long',
    type: 'conjunction',
  }).format(connector.scopes.map((scope) => scopeLabel(scope)));
}

/** Minutes of the connect time limit, for the timeout sentence. */
const CONNECT_TIMEOUT_MINUTES = CONNECT_TIMEOUT_MS / 60_000;

/**
 * The Verfügbar list of SyncLogin with the Pipedrive row in its busy state: the
 * Verbinden button shows a spinner and reads Verbindung wird gestartet while the
 * connection starts, and the row keeps its scopes, last use and overflow menu.
 * Demo tools only; renders nothing otherwise.
 */
export function ConnectStartScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  const app = PIPEDRIVE;
  if (!app) return null;
  // The row is listed as available while its connection is starting.
  const available: Connector = {
    ...app,
    status: 'available',
    lastUsedDaysAgo: null,
  };

  return (
    <SettingsSection
      title={t('demoSynclogin.connTitle')}
      description={t('demoSynclogin.connDescription')}
    >
      <div class="flex flex-col gap-2">
        <h3 class="text-sm font-medium text-ink-muted">
          {t('demoSynclogin.connSectionAvailable')}
        </h3>
        <SettingsCard>
          <Item class="flex-wrap">
            <Item.Media>
              <available.icon class="size-5" />
            </Item.Media>
            <Item.Content class="basis-[calc(100%-3.25rem)] sm:basis-0">
              <Item.Title>
                <span class="flex flex-wrap items-center gap-2">
                  {available.name}
                  <Show when={available.viaSyncLogin}>
                    <Badge variant="outline" size="sm">
                      {t('demoSynclogin.connViaSyncLogin')}
                    </Badge>
                  </Show>
                </span>
              </Item.Title>
              <Item.Description>{scopeSummary(available)}</Item.Description>
              <Item.Metadata>{t('demoSynclogin.connNeverUsed')}</Item.Metadata>
            </Item.Content>
            <Item.Actions class="pl-[3.25rem] sm:pl-0">
              <Button
                variant="secondary"
                size="sheet"
                disabled
                aria-busy="true"
              >
                <SpinnerIcon class="size-4 animate-spin" />
                {t('demoSynclogin.flwConnectStarting')}
              </Button>
              <ConnectionMore
                items={[
                  {
                    label: t('demoSynclogin.connManage'),
                    icon: 'settings',
                    onSelect: () => undefined,
                  },
                  {
                    label: t('demoSynclogin.connRemove'),
                    icon: 'disconnect',
                    danger: true,
                    disabled: true,
                    onSelect: () => undefined,
                  },
                ]}
              />
            </Item.Actions>
          </Item>
        </SettingsCard>
      </div>
    </SettingsSection>
  );
}

export type ConnectBrowserScreenProps = {
  /** The browser did not open: the alert line shows under the explanation. */
  openFailed?: boolean;
};

/**
 * The native handoff: Pipedrive opens in the system browser, and the card says
 * so with Browser öffnen and Abbrechen. Only the failed state (openFailed) adds
 * the alert line; the plain handoff is a pending state, not an error. Shown as
 * a card rather than a modal, so the state stays visible on the canvas. Demo
 * tools only; renders nothing otherwise.
 */
export function ConnectBrowserScreen(props: ConnectBrowserScreenProps) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  const app = PIPEDRIVE;
  if (!app) return null;

  return (
    <SettingsSection
      title={t('demoSynclogin.flwConnectTitle', { name: app.name })}
    >
      <SettingsCard>
        <div class="flex flex-col gap-4 p-4 sm:p-6">
          <h3 class="text-base font-medium text-ink">
            {t('demoSynclogin.flwBrowserTitle')}
          </h3>
          <p class="text-sm text-ink-muted">
            {t('demoSynclogin.flwBrowserBody', { name: app.name })}
          </p>
          <Show when={props.openFailed}>
            <p role="alert" class="text-sm text-failure-ink">
              {t('demoSynclogin.flwBrowserOpenFailed')}
            </p>
          </Show>
          <div class="flex flex-wrap gap-2">
            <Button variant="secondary" size="sheet">
              {t('demoSynclogin.flwBrowserOpen')}
            </Button>
            <Button variant="ghost" size="sheet">
              {t('demoSynclogin.connCancel')}
            </Button>
          </div>
        </div>
      </SettingsCard>
    </SettingsSection>
  );
}

/**
 * Waiting for the consent at Pipedrive: a status line with a spinner, the time
 * left before the connect times out (counting down once a second), and
 * Abbrechen. Demo tools only; renders nothing otherwise.
 */
export function ConnectWaitingScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  const app = PIPEDRIVE;
  if (!app) return null;

  const [leftMs, setLeftMs] = createSignal(CONNECT_TIMEOUT_MS);
  const timer = setInterval(
    () => setLeftMs((ms) => Math.max(0, ms - 1000)),
    1000
  );
  onCleanup(() => clearInterval(timer));

  /** The time left as minutes and seconds, e.g. "9:59". */
  const remaining = () => {
    const total = Math.ceil(leftMs() / 1000);
    const minutes = Math.floor(total / 60);
    const seconds = String(total % 60).padStart(2, '0');
    return `${minutes}:${seconds}`;
  };

  return (
    <SettingsSection
      title={t('demoSynclogin.flwConnectTitle', { name: app.name })}
    >
      <SettingsCard>
        <div class="flex flex-col gap-4 p-4">
          <p role="status" class="flex items-center gap-2 text-sm text-ink">
            <SpinnerIcon class="size-4 shrink-0 animate-spin text-ink-muted" />
            {t('demoSynclogin.flwWaitStatus', { name: app.name })}
          </p>
          <p class="text-sm text-ink-muted">
            {t('demoSynclogin.flwWaitRemaining', { time: remaining() })}
          </p>
          <div class="flex">
            <Button variant="ghost" size="sheet">
              {t('demoSynclogin.connCancel')}
            </Button>
          </div>
        </div>
      </SettingsCard>
    </SettingsSection>
  );
}

export type ConnectSuccessScreenProps = {
  /** Opens the list of apps with access (Apps mit Zugriff). */
  onOpenApps?: () => void;
  /** The connect is finished; Fertig calls it. */
  onDone?: () => void;
};

/**
 * Pipedrive is connected: the success status, the app row moved into In Benutzung
 * with its scopes, and the buttons Apps mit Zugriff öffnen and Fertig. Demo tools
 * only; renders nothing otherwise.
 */
export function ConnectSuccessScreen(props: ConnectSuccessScreenProps) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  const app = PIPEDRIVE;
  if (!app) return null;

  return (
    <SettingsSection
      title={t('demoSynclogin.flwConnectTitle', { name: app.name })}
    >
      <div class="flex flex-col gap-4">
        <div class="flex items-start gap-3">
          <CheckCircleIcon class="mt-0.5 size-5 shrink-0 text-success" />
          <p class="text-sm text-ink">
            {t('demoSynclogin.flwConnectedStatus', { name: app.name })}
          </p>
        </div>
        <div class="flex flex-col gap-2">
          <h3 class="text-sm font-medium text-ink-muted">
            {t('demoSynclogin.flwSectionInUse')}
          </h3>
          <SettingsCard>
            <Item class="flex-wrap">
              <Item.Media>
                <app.icon class="size-5" />
              </Item.Media>
              <Item.Content class="basis-[calc(100%-3.25rem)] sm:basis-0">
                <Item.Title>
                  <span class="flex flex-wrap items-center gap-2">
                    {app.name}
                    <Badge variant="outline" size="sm">
                      {t('demoSynclogin.connViaSyncLogin')}
                    </Badge>
                  </span>
                </Item.Title>
                <Item.Description>{scopeSummary(app)}</Item.Description>
                <Item.Metadata>
                  {t('demoSynclogin.connLastUsedToday')}
                </Item.Metadata>
              </Item.Content>
              <Item.Actions class="pl-[3.25rem] sm:pl-0">
                <Button variant="secondary" size="sheet">
                  {t('demoSynclogin.connManage')}
                </Button>
              </Item.Actions>
            </Item>
          </SettingsCard>
        </div>
        <div class="flex flex-wrap justify-between gap-2">
          <Button
            variant="secondary"
            size="sheet"
            onClick={() => props.onOpenApps?.()}
          >
            {t('demoSynclogin.flwOpenAccessApps')}
          </Button>
          <Button
            variant="primary"
            size="sheet"
            onClick={() => props.onDone?.()}
          >
            {t('demoSynclogin.flwDone')}
          </Button>
        </div>
      </div>
    </SettingsSection>
  );
}

/**
 * The connect failed: a warning with the reason that Pipedrive declined the
 * sign-in, and the buttons Erneut versuchen (primary) and Abbrechen. Demo tools
 * only; renders nothing otherwise.
 */
export function ConnectFailedScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  const app = PIPEDRIVE;
  if (!app) return null;

  return (
    <SettingsSection
      title={t('demoSynclogin.flwConnectTitle', { name: app.name })}
    >
      <div class="flex flex-col gap-4">
        <div class="flex items-start gap-3">
          <WarningCircleIcon class="mt-0.5 size-5 shrink-0 text-failure-ink" />
          <div class="flex min-w-0 flex-col gap-1">
            <p class="text-sm font-medium text-ink">
              {t('demoSynclogin.flwFailedTitle')}
            </p>
            <p class="text-sm text-ink-muted">
              {t('demoSynclogin.flwFailedReason', { name: app.name })}
            </p>
          </div>
        </div>
        <div class="flex flex-wrap justify-between gap-2">
          <Button variant="primary" size="sheet">
            {t('demoSynclogin.flwRetry')}
          </Button>
          <Button variant="ghost" size="sheet">
            {t('demoSynclogin.connCancel')}
          </Button>
        </div>
      </div>
    </SettingsSection>
  );
}

/**
 * The consent window was closed without success: the message that nothing was
 * connected, with Erneut verbinden (primary) and Schließen. Demo tools only;
 * renders nothing otherwise.
 */
export function ConnectCancelledScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  const app = PIPEDRIVE;
  if (!app) return null;

  return (
    <SettingsSection
      title={t('demoSynclogin.flwConnectTitle', { name: app.name })}
    >
      <div class="flex flex-col gap-4">
        <div class="flex items-start gap-3">
          <XCircleIcon class="mt-0.5 size-5 shrink-0 text-ink-muted" />
          <p class="text-sm text-ink">
            {t('demoSynclogin.flwCancelledMessage')}
          </p>
        </div>
        <div class="flex flex-wrap justify-between gap-2">
          <Button variant="primary" size="sheet">
            {t('demoSynclogin.flwRetryConnect')}
          </Button>
          <Button variant="ghost" size="sheet">
            {t('demoSynclogin.flwClose')}
          </Button>
        </div>
      </div>
    </SettingsSection>
  );
}

/**
 * No reply after the ten-minute connect limit: the timeout message with the
 * time limit, and Erneut verbinden. Demo tools only; renders nothing otherwise.
 */
export function ConnectTimeoutScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  const app = PIPEDRIVE;
  if (!app) return null;

  return (
    <SettingsSection
      title={t('demoSynclogin.flwConnectTitle', { name: app.name })}
    >
      <div class="flex flex-col gap-4">
        <div class="flex items-start gap-3">
          <TimerIcon class="mt-0.5 size-5 shrink-0 text-amber" />
          <div class="flex min-w-0 flex-col gap-1">
            <p class="text-sm font-medium text-ink">
              {t('demoSynclogin.flwTimeoutTitle')}
            </p>
            <p class="text-sm text-ink-muted">
              {t('demoSynclogin.flwTimeoutBody', {
                name: app.name,
                count: CONNECT_TIMEOUT_MINUTES,
              })}
            </p>
          </div>
        </div>
        <div class="flex">
          <Button variant="primary" size="sheet">
            {t('demoSynclogin.flwRetryConnect')}
          </Button>
        </div>
      </div>
    </SettingsSection>
  );
}

export type ConnectFromChatScreenProps = {
  /** Opens the connect step for Pipedrive (the Mit SyncLogin verbinden button). */
  onConnect?: () => void;
};

/**
 * A chat in which the assistant asks to use Pipedrive: its message, then a filled
 * card offering Mit SyncLogin verbinden. The card holds no primary button; the
 * action is secondary. Demo tools only; renders nothing otherwise.
 */
export function ConnectFromChatScreen(props: ConnectFromChatScreenProps) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  const app = PIPEDRIVE;
  if (!app) return null;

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
            {t('demoSynclogin.flwChatMessage', { name: app.name })}
          </p>
        </div>
      </div>

      <Card variant="filled" depth={3} class="w-full">
        <Card.Header>
          <Item>
            <Item.Media>
              <app.icon class="size-5" />
            </Item.Media>
            <Item.Content>
              <Item.Title>
                {t('demoSynclogin.flwChatCardTitle', { name: app.name })}
              </Item.Title>
              <Item.Description>
                {t('demoSynclogin.connRequestCardDescription')}
              </Item.Description>
            </Item.Content>
          </Item>
        </Card.Header>
        <Card.Body>
          <p class="text-ink-muted">{t('demoSynclogin.connPurposeCrm')}</p>
        </Card.Body>
        <Card.Footer>
          <Button
            variant="secondary"
            size="sheet"
            onClick={() => props.onConnect?.()}
          >
            {t('demoSynclogin.flwChatConnect')}
          </Button>
        </Card.Footer>
      </Card>
    </section>
  );
}
