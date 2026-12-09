import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import {
  SettingsCard,
  SettingsSection,
} from '@app/features/settings/primitives';
import { LogoStack } from '@app/features/sidebar-promotion/components/logo-stack';
import { formatLocale, t } from '@app/lib/i18n';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import ArrowLeftIcon from '@icon/system/regular/arrow-left.svg';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import LockIcon from '@icon/system/regular/lock-simple.svg';
import RobotIcon from '@icon/system/regular/robot.svg';
import SparkleIcon from '@icon/system/regular/sparkle.svg';
import SpinnerIcon from '@icon/system/regular/spinner-gap.svg';
import WarningCircleIcon from '@icon/system/regular/warning-circle.svg';
import XIcon from '@icon/system/regular/x.svg';
import {
  ActionDialogShell,
  Badge,
  Button,
  Card,
  ComposerSurface,
  cn,
  Dialog,
  Item,
} from '@ui';
import { For, type JSX, Show } from 'solid-js';
import { CONNECTORS, type Connector, SESSIONS, type Session } from './sample';

/**
 * The import and session screens of SyncLogin's Pipedrive connection. Each
 * copies a Macro view (the connector import dialog and sidebar card, and the
 * connected-apps session rows) with SyncLogin and Pipedrive data. Demo tools
 * only; every screen renders nothing otherwise.
 */

/** The three kinds of data a Pipedrive import copies. */
type DataType = 'contacts' | 'deals' | 'activities';

const DATA_TYPES: readonly DataType[] = ['contacts', 'deals', 'activities'];

/** What Pipedrive holds for the demo import, and what the finished run copied. */
const COUNTS: Record<DataType, number> = {
  contacts: 128,
  deals: 34,
  activities: 210,
};

/** The running import: 128 contacts done, 18 of 34 deals copied so far. */
const RUNNING = { done: 146, total: 372, current: 'deals' as DataType };

/** The failed import stopped after 96 contacts. */
const FAILED_CONTACTS = 96;

/** The fixed demo clock every session time is shown against. */
const DEMO_NOW = new Date(2026, 11, 9, 14, 32);

const PIPEDRIVE: Connector | undefined = CONNECTORS.find(
  (connector) => connector.id === 'pipedrive'
);

const ASSISTANT_SESSION: Session | undefined = SESSIONS.find(
  (session) => session.id === 'session-pipedrive-assistant'
);

/** Scope labels by their sample key, translated when rendered. */
const SCOPE_LABELS: Record<string, () => string> = {
  connScopeContacts: () => t('demoSynclogin.connScopeContacts'),
  connScopeDeals: () => t('demoSynclogin.connScopeDeals'),
};

/** The labels of the data types, translated when rendered. */
const DATA_LABELS: Record<DataType, () => string> = {
  contacts: () => t('demoSynclogin.impDataContacts'),
  deals: () => t('demoSynclogin.impDataDeals'),
  activities: () => t('demoSynclogin.impDataActivities'),
};

/** The counted result of each data type, e.g. "128 Kontakte". */
const DONE_LABELS: Record<DataType, (count: number) => string> = {
  contacts: (count) => t('demoSynclogin.impDoneContacts', { count }),
  deals: (count) => t('demoSynclogin.impDoneDeals', { count }),
  activities: (count) => t('demoSynclogin.impDoneActivities', { count }),
};

/** Chat card rows: contacts and deals are done, activities still run. */
const CHAT_ROWS: readonly { type: DataType; done: boolean }[] = [
  { type: 'contacts', done: true },
  { type: 'deals', done: true },
  { type: 'activities', done: false },
];

/** Joins scope names as a list in the interface language ("a and b"). */
function joinNames(names: readonly string[]): string {
  return new Intl.ListFormat(formatLocale(), {
    style: 'long',
    type: 'conjunction',
  }).format(names);
}

/** A count in the interface's number format. */
function formatCount(value: number): string {
  return new Intl.NumberFormat(formatLocale()).format(value);
}

/** A date and time in the interface's locale. */
function formatTime(date: Date): string {
  return new Intl.DateTimeFormat(formatLocale(), {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

/** The Pipedrive scopes a session holds, named as the connector words them. */
function scopeSummary(session: Session): string {
  const connector = PIPEDRIVE;
  if (!connector) return '';
  return joinNames(
    session.scopeIds.map((id) => {
      const scope = connector.scopes.find((entry) => entry.id === id);
      const label = scope ? SCOPE_LABELS[scope.labelKey] : undefined;
      return label ? label() : t('demoSynclogin.connScopeOther');
    })
  );
}

/**
 * Frame of the import dialogs: the Macro connector import's shell, open on
 * mount. Macro's w-120 is 480px, wider than a 390px phone, so the frame takes
 * the phone width less the gutter there and Macro's width from sm up.
 */
function ImportDialogFrame(props: { children: JSX.Element }) {
  return (
    <Dialog
      open
      onOpenChange={() => undefined}
      position="center"
      class="w-[calc(100vw-2rem)] max-w-120 sm:w-120"
      visibleScrim
    >
      {/* The `contents` wrapper hides this shell from Dialog's surface reset. */}
      <div class="contents">
        <ActionDialogShell
          hideBorder
          class="max-h-[85dvh] rounded-[24px] bg-transparent"
        >
          {props.children}
        </ActionDialogShell>
      </div>
    </Dialog>
  );
}

/** The dialog header: the Pipedrive logo, title and description. */
function ImportHeader(props: { title: string; description: string }) {
  const app = PIPEDRIVE;
  return (
    <ActionDialogShell.Header>
      <Show when={app}>
        {(connector) => (
          <LogoStack
            logos={[{ name: connector().name, icon: connector().icon }]}
            class="mb-3 [--logo-stack-separator:var(--color-dialog)]"
          />
        )}
      </Show>
      <ActionDialogShell.Title>{props.title}</ActionDialogShell.Title>
      <ActionDialogShell.Description>
        {props.description}
      </ActionDialogShell.Description>
    </ActionDialogShell.Header>
  );
}

/**
 * The Pipedrive row of the import dialog, from Macro's connector import row:
 * the app's icon, its name with the connected check, the data types it brings
 * over, and the Importieren action. The markup is Macro's; the labels are
 * SyncLogin's, since Macro's row writes its labels in English.
 */
function PipedriveProviderRow(props: { app: Connector }) {
  return (
    <li class="flex items-center gap-3 py-2.5">
      <span class="flex size-9 shrink-0 items-center justify-center rounded-full bg-dialog">
        <props.app.icon class="size-5 text-ink" aria-hidden="true" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="flex items-center gap-1.5 text-sm font-medium text-ink">
          {props.app.name}
          <CheckCircleIcon
            class="size-3.5 text-success"
            aria-label={t('demoSynclogin.connStatusConnected')}
          />
        </span>
        <span class="block truncate text-xs text-ink-muted">
          {joinNames(DATA_TYPES.map((type) => DATA_LABELS[type]()))}
        </span>
      </span>
      <Button variant="primary" size="sheet">
        <SparkleIcon
          class="size-3 touch:size-6 shrink-0 pointer-events-none"
          aria-hidden="true"
        />
        {t('demoSynclogin.impImportAction')}
      </Button>
    </li>
  );
}

/**
 * The lock note under the import dialog, from Macro's security note with
 * SyncLogin's own wording (Macro's note is English).
 */
function ImportSecurityNote() {
  return (
    <p class="flex items-start gap-1.5 text-xs leading-relaxed text-ink-extra-muted">
      <LockIcon class="mt-0.5 size-3 shrink-0" aria-hidden="true" />
      <span>{t('demoSynclogin.impSecurityNote')}</span>
    </p>
  );
}

/**
 * The import dialog open on Pipedrive: the app's row with its data types and
 * the Importieren action, then the security note. It copies Macro's connector
 * import dialog, which has one row per app and no footer. Demo tools only.
 */
export function ImportDialogScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  const app = PIPEDRIVE;
  if (!app) return null;

  return (
    <ImportDialogFrame>
      <ActionDialogShell.Body class="space-y-4">
        <ImportHeader
          title={t('demoSynclogin.impImportTitle')}
          description={t('demoSynclogin.impImportDescription')}
        />
        <ul
          class="rounded-2xl bg-ink/3 px-3 py-1"
          aria-label={t('demoSynclogin.impImportList')}
        >
          <PipedriveProviderRow app={app} />
        </ul>
        <ImportSecurityNote />
      </ActionDialogShell.Body>
    </ImportDialogFrame>
  );
}

/**
 * The import while it runs: a progress bar of the records copied so far, the
 * data type being copied, and Abbrechen. Demo tools only. No Macro counterpart
 * (no running state in features/connector-import): SyncLogin's own state, in
 * Macro's dialog shell.
 */
export function ImportRunningScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  if (!PIPEDRIVE) return null;

  const percent = Math.round((RUNNING.done / RUNNING.total) * 100);

  return (
    <ImportDialogFrame>
      <ActionDialogShell.Body class="space-y-4">
        <ImportHeader
          title={t('demoSynclogin.impRunningTitle')}
          description={t('demoSynclogin.impRunningDescription')}
        />
        <div class="flex flex-col gap-2 rounded-2xl bg-ink/3 px-3 py-3">
          <div class="flex items-center justify-between gap-2 text-sm">
            <span class="text-ink">
              {t('demoSynclogin.impRunningCount', {
                done: formatCount(RUNNING.done),
                total: formatCount(RUNNING.total),
              })}
            </span>
            <span class="tabular-nums text-ink-muted">{percent}%</span>
          </div>
          <div
            role="progressbar"
            aria-label={t('demoSynclogin.impRunningProgress')}
            aria-valuemin={0}
            aria-valuemax={RUNNING.total}
            aria-valuenow={RUNNING.done}
            class="h-2 w-full overflow-hidden rounded-full bg-ink/10"
          >
            <div
              class="h-full rounded-full bg-accent"
              style={{ width: `${percent}%` }}
            />
          </div>
          <p class="text-xs text-ink-muted">
            {t('demoSynclogin.impRunningCurrent', {
              type: DATA_LABELS[RUNNING.current](),
            })}
          </p>
        </div>
      </ActionDialogShell.Body>
      <ActionDialogShell.Footer>
        <Button variant="secondary" size="sheet">
          {t('demoSynclogin.connCancel')}
        </Button>
      </ActionDialogShell.Footer>
    </ImportDialogFrame>
  );
}

/**
 * The import once it finished: the copied counts of contacts, deals and
 * activities, and Fertig. Demo tools only. No Macro counterpart: SyncLogin's
 * own state, in Macro's dialog shell.
 */
export function ImportDoneScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  if (!PIPEDRIVE) return null;

  return (
    <ImportDialogFrame>
      <ActionDialogShell.Body class="space-y-4">
        <ImportHeader
          title={t('demoSynclogin.impDoneTitle')}
          description={t('demoSynclogin.impDoneDescription')}
        />
        <ul class="rounded-2xl bg-ink/3 px-3 py-1">
          <For each={DATA_TYPES}>
            {(type) => (
              <li class="flex items-center gap-3 py-2.5">
                <CheckCircleIcon
                  class="size-4 shrink-0 text-success"
                  aria-hidden="true"
                />
                <span class="min-w-0 flex-1 text-sm text-ink">
                  {DONE_LABELS[type](COUNTS[type])}
                </span>
              </li>
            )}
          </For>
        </ul>
      </ActionDialogShell.Body>
      <ActionDialogShell.Footer>
        <Button variant="primary" size="sheet">
          {t('demoSynclogin.impDoneFinish')}
        </Button>
      </ActionDialogShell.Footer>
    </ImportDialogFrame>
  );
}

/**
 * The import that failed after 96 contacts: the message, what was kept, and
 * Erneut versuchen. Demo tools only. No Macro counterpart: SyncLogin's own
 * state, in Macro's dialog shell.
 */
export function ImportFailedScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  if (!PIPEDRIVE) return null;

  return (
    <ImportDialogFrame>
      <ActionDialogShell.Body class="space-y-4">
        <ImportHeader
          title={t('demoSynclogin.impFailedTitle')}
          description={t('demoSynclogin.impFailedBody', {
            done: formatCount(FAILED_CONTACTS),
          })}
        />
        <div class="flex items-start gap-3 rounded-2xl bg-ink/3 px-3 py-3">
          <WarningCircleIcon
            class="mt-0.5 size-4 shrink-0 text-failure-ink"
            aria-hidden="true"
          />
          <div class="flex min-w-0 flex-col gap-1 text-sm">
            <span class="text-ink">
              {t('demoSynclogin.impFailedKept', {
                count: FAILED_CONTACTS,
              })}
            </span>
            <span class="text-ink-muted">
              {t('demoSynclogin.impFailedNotCopied')}
            </span>
          </div>
        </div>
      </ActionDialogShell.Body>
      <ActionDialogShell.Footer>
        <Button variant="primary" size="sheet">
          {t('demoSynclogin.impFailedRetry')}
        </Button>
      </ActionDialogShell.Footer>
    </ImportDialogFrame>
  );
}

/**
 * The agent chat in which the import runs: the request, the agent's reply, and
 * the import card with contacts and deals done and activities still running
 * (2 of 3 types). Demo tools only.
 */
export function ImportInChatScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  const app = PIPEDRIVE;
  if (!app) return null;

  return (
    <section class="mx-auto flex w-full max-w-2xl min-w-0 flex-col gap-4 px-4 py-4">
      <div class="flex min-w-0 justify-end">
        <p class="max-w-xl rounded-2xl rounded-tr-sm bg-accent px-3 py-2 text-sm leading-6 break-words text-button-accent-ink">
          {t('demoSynclogin.impChatRequest')}
        </p>
      </div>

      <div class="flex min-w-0 items-start gap-2">
        <span class="flex size-7 shrink-0 items-center justify-center rounded-full bg-hover text-ink-muted">
          <RobotIcon class="size-4" />
        </span>
        <div class="flex min-w-0 flex-col items-start gap-1">
          <span class="text-xs text-ink-muted">
            {t('demoSynclogin.connAgentAssistant')}
          </span>
          <p class="max-w-xl rounded-2xl rounded-tl-sm bg-hover px-3 py-2 text-sm leading-6 break-words text-ink">
            {t('demoSynclogin.impChatReply')}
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
              <Item.Title>{t('demoSynclogin.impChatCardTitle')}</Item.Title>
              <Item.Description>
                {t('demoSynclogin.impChatCardProgress', {
                  done: 2,
                  total: 3,
                })}
              </Item.Description>
            </Item.Content>
          </Item>
        </Card.Header>
        <Card.Body class="flex flex-col gap-2">
          <ul class="flex flex-col gap-2">
            <For each={CHAT_ROWS}>
              {(row) => (
                <li class="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <span class="flex min-w-0 items-center gap-2 break-words text-ink">
                    <Show
                      when={row.done}
                      fallback={
                        <SpinnerIcon class="size-4 shrink-0 animate-spin text-ink-muted" />
                      }
                    >
                      <CheckCircleIcon class="size-4 shrink-0 text-success" />
                    </Show>
                    {row.done
                      ? DONE_LABELS[row.type](COUNTS[row.type])
                      : DATA_LABELS[row.type]()}
                  </span>
                  <Badge variant="outline" size="sm">
                    {row.done
                      ? t('demoSynclogin.impStatusDone')
                      : t('demoSynclogin.impStatusRunning')}
                  </Badge>
                </li>
              )}
            </For>
          </ul>
        </Card.Body>
      </Card>
    </section>
  );
}

/**
 * The sidebar card "Aus Apps importieren" with Pipedrive as the connected
 * source, its pitch and its import button. Copied from the Macro sidebar
 * prompt card (the promo card's surface, logos, text and actions). It keeps
 * its own status line and sizes, so it does not render PromoCard itself. Demo
 * tools only.
 */
export function ImportCardScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  const app = PIPEDRIVE;
  if (!app) return null;

  return (
    <div class="mx-auto w-full max-w-72 shrink-0 px-4 py-4">
      <ComposerSurface
        as="div"
        role="region"
        class={cn(
          'w-full p-4',
          isTouchDevice() && 'rounded-xl border border-edge-muted bg-control'
        )}
        aria-label={t('demoSynclogin.impCardHeadline')}
      >
        <div class="flex items-center justify-between gap-2">
          <LogoStack
            logos={[{ name: app.name, icon: app.icon }]}
            class={
              isTouchDevice()
                ? undefined
                : '[--logo-stack-separator:var(--color-composer)]'
            }
          />
          <Button
            variant="ghost"
            size="icon-xl"
            aria-label={t('demoSynclogin.impCardDismiss')}
          >
            <XIcon class="size-4" aria-hidden="true" />
          </Button>
        </div>
        <h2 class="mt-2.5 text-xs font-medium text-ink">
          {t('demoSynclogin.impCardHeadline')}
        </h2>
        <p class="mt-1 text-[11px] leading-4 text-ink-muted">
          {t('demoSynclogin.impCardPitch')}
        </p>
        <p class="mt-2 flex items-center gap-1 text-[11px] text-ink-muted">
          <CheckCircleIcon
            class="size-3 shrink-0 text-success"
            aria-hidden="true"
          />
          {t('demoSynclogin.impCardStatus', {
            name: app.name,
            status: t('demoSynclogin.connStatusConnected'),
          })}
        </p>
        <div class="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" size="sheet" class="flex-1">
            <SparkleIcon class="size-4 shrink-0" aria-hidden="true" />
            {t('demoSynclogin.impCardAction')}
          </Button>
        </div>
      </ComposerSurface>
    </div>
  );
}

/**
 * One SyncLogin session in detail: the holder (Assistent), the Pipedrive
 * scopes, when it began, when it was last used and when it expires, with
 * Beenden (danger) and Zurück. Demo tools only.
 */
export function SessionDetailScreen(props: { onBack?: () => void }) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  const session = ASSISTANT_SESSION;
  if (!session) return null;

  const startedAt = new Date(
    DEMO_NOW.getTime() - session.startedHoursAgo * 60 * 60 * 1000
  );
  const lastUsedAt = new Date(
    DEMO_NOW.getTime() - session.lastUsedMinutesAgo * 60 * 1000
  );

  return (
    <div class="flex flex-col gap-4">
      <div>
        <Button
          variant="ghost"
          size="sheet-row"
          onClick={() => props.onBack?.()}
        >
          <ArrowLeftIcon class="size-4" />
          {t('demoSynclogin.connBack')}
        </Button>
      </div>

      <SettingsSection
        title={t('demoSynclogin.impSessionTitle')}
        description={t('demoSynclogin.impSessionDescription')}
        actions={
          <Button variant="danger" size="sheet">
            {t('demoSynclogin.connEndSession')}
          </Button>
        }
      >
        <SettingsCard>
          <Item class="flex-wrap">
            <Item.Media>
              <RobotIcon class="size-5" />
            </Item.Media>
            <Item.Content class="basis-[calc(100%-3.25rem)] sm:basis-0">
              <Item.Title>{t('demoSynclogin.connAgentAssistant')}</Item.Title>
              <Item.Description>{scopeSummary(session)}</Item.Description>
            </Item.Content>
          </Item>
          <dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 px-4 pb-4 text-sm">
            <dt class="text-ink-muted">{t('demoSynclogin.impFieldStart')}</dt>
            <dd class="min-w-0 break-words text-ink">
              {formatTime(startedAt)}
            </dd>
            <dt class="text-ink-muted">
              {t('demoSynclogin.impFieldLastUsed')}
            </dt>
            <dd class="min-w-0 break-words text-ink">
              {formatTime(lastUsedAt)}
            </dd>
            <dt class="text-ink-muted">{t('demoSynclogin.impFieldExpiry')}</dt>
            <dd class="min-w-0 break-words text-ink">
              {session.expiresInDays === null
                ? t('demoSynclogin.connSessionUnlimited')
                : t('demoSynclogin.connSessionExpiresIn', {
                    count: session.expiresInDays,
                  })}
            </dd>
          </dl>
        </SettingsCard>
      </SettingsSection>
    </div>
  );
}

/**
 * The session after Beenden: its row shown as Beendet with the time it ended,
 * and the notice that its token is revoked, not only hidden. Demo tools only.
 * No Macro counterpart for the ended state: SyncLogin's own view.
 */
export function SessionEndedScreen() {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  const session = ASSISTANT_SESSION;
  if (!session) return null;

  return (
    <SettingsSection
      title={t('demoSynclogin.connSessionsTitle')}
      description={t('demoSynclogin.impEndedDescription')}
    >
      <SettingsCard>
        <Item class="flex-wrap">
          <Item.Media>
            <RobotIcon class="size-5" />
          </Item.Media>
          <Item.Content class="basis-[calc(100%-3.25rem)] sm:basis-0">
            <Item.Title>
              <span class="flex flex-wrap items-center gap-2">
                {t('demoSynclogin.connAgentAssistant')}
                <Badge variant="outline" size="sm">
                  {t('demoSynclogin.impBadgeEnded')}
                </Badge>
              </span>
            </Item.Title>
            <Item.Description>{scopeSummary(session)}</Item.Description>
            <Item.Metadata>
              {t('demoSynclogin.impEndedAt', {
                when: formatTime(DEMO_NOW),
              })}
            </Item.Metadata>
          </Item.Content>
        </Item>
      </SettingsCard>
      <p class="flex items-start gap-2 text-sm leading-6 text-ink-muted">
        <CheckCircleIcon
          class="mt-1 size-4 shrink-0 text-success"
          aria-hidden="true"
        />
        <span class="min-w-0 break-words">
          {t('demoSynclogin.impRevokedNotice')}
        </span>
      </p>
    </SettingsSection>
  );
}
