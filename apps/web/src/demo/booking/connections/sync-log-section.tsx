/**
 * The Sync log of the demo controls: the calendar accounts connected
 * through the simulated sign-in, each with „Sync now“, and every step the
 * simulated provider sync took (connected, N imported, updated, conflicts,
 * disconnected). Disconnecting stays in Macro's own Settings → Calendar.
 */
import { formatLocale, t } from '@app/lib/i18n';
import ArrowsClockwiseIcon from '@icon/system/regular/arrows-clockwise.svg';
import CalendarCheckIcon from '@icon/system/regular/calendar-check.svg';
import DesktopIcon from '@icon/system/regular/desktop.svg';
import PlugsConnectedIcon from '@icon/system/regular/plugs-connected.svg';
import { useNavigate } from '@solidjs/router';
import { Button } from '@ui';
import { createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import { match } from 'ts-pattern';
import { demoShows } from '../../settings/access';
import { getDemoStore } from '../../store/current';
import type { DemoStore } from '../../store/store';
import { DEMO_TOOLS } from '../../tools';
import { BOOKING_SIMULATOR_ROUTE } from '../simulator/route-path';
import { providerName } from './labels';
import {
  CONNECTED_ACCOUNTS_KV,
  clearSyncLog,
  connectedAccounts,
  SYNC_LOG_KV,
  type SyncLogEntry,
  syncAccount,
  syncLog,
} from './sync';

const SETTINGS_CALENDAR_ROUTE = '/settings/calendar';

function storeOrUndefined(): DemoStore | undefined {
  try {
    return getDemoStore();
  } catch {
    return undefined;
  }
}

/** Bumps whenever the log or the connected accounts change. */
function createSyncVersion(store: DemoStore | undefined) {
  const [version, setVersion] = createSignal(0);
  onMount(() => {
    if (!store) return;
    const stop = store.on((change) => {
      if (
        change.table === 'kv' &&
        (change.id === SYNC_LOG_KV || change.id === CONNECTED_ACCOUNTS_KV)
      )
        setVersion((value) => value + 1);
    });
    onCleanup(stop);
  });
  return version;
}

function entryText(entry: SyncLogEntry): string {
  const count = entry.count;
  return match(entry.kind)
    .with('connected', () => t('bookingDemo.syncLogConnected'))
    .with('imported', () => t('bookingDemo.syncLogImported', { count }))
    .with('updated', () => t('bookingDemo.syncLogUpdated', { count }))
    .with('unchanged', () => t('bookingDemo.syncLogUnchanged'))
    .with('conflicts', () => t('bookingDemo.syncLogConflicts', { count }))
    .with('disconnected', () => t('bookingDemo.syncLogDisconnected', { count }))
    .exhaustive();
}

function entryTone(entry: SyncLogEntry): string {
  return match(entry.kind)
    .with('connected', 'imported', () => 'bg-success')
    .with('updated', 'unchanged', () => 'bg-accent')
    .with('conflicts', () => 'bg-warning')
    .with('disconnected', () => 'bg-ink-extra-muted')
    .exhaustive();
}

function time(iso: string): string {
  return new Intl.DateTimeFormat(formatLocale(), {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(iso));
}

function Heading(props: { children: string }) {
  return (
    <div class="px-2 pt-1 text-[11px] font-medium uppercase tracking-wide text-ink-extra-muted">
      {props.children}
    </div>
  );
}

export function SyncLogSection() {
  const store = storeOrUndefined();
  const navigate = useNavigate();
  const version = createSyncVersion(store);
  const accounts = () => {
    version();
    return store ? Object.values(connectedAccounts(store)) : [];
  };
  const entries = () => {
    version();
    return store ? syncLog(store) : [];
  };

  return (
    <section
      class="flex flex-col gap-1"
      aria-label={t('bookingDemo.syncLogTitle')}
      data-demo-sync-log
    >
      <Heading>{t('bookingDemo.syncLogTitle')}</Heading>
      <div class="flex flex-col gap-2 px-2">
        <Show
          when={accounts().length > 0}
          fallback={
            <p class="text-xs text-ink-muted">
              {t('bookingDemo.syncLogEmpty')}
            </p>
          }
        >
          <ul
            class="flex flex-col gap-1.5"
            aria-label={t('bookingDemo.syncLogAccounts')}
          >
            <For each={accounts()}>
              {(account) => (
                <li class="flex items-center gap-2 rounded-lg bg-surface-2 px-2 py-1.5">
                  <CalendarCheckIcon class="size-4 shrink-0 text-ink-muted" />
                  <span class="flex min-w-0 flex-1 flex-col">
                    <span class="truncate text-sm text-ink">
                      {account.email}
                    </span>
                    <span class="truncate text-xs text-ink-muted">
                      {providerName(account.provider)} ·{' '}
                      {t('bookingDemo.syncLogLastSync', {
                        time: time(account.lastSyncAt),
                      })}
                    </span>
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t('bookingDemo.syncLogSyncNowLabel', {
                      email: account.email,
                    })}
                    tooltip={t('bookingDemo.syncLogSyncNow')}
                    onClick={() => {
                      if (store) syncAccount(store, account.linkId);
                    }}
                  >
                    <ArrowsClockwiseIcon class="size-4" />
                  </Button>
                </li>
              )}
            </For>
          </ul>
        </Show>

        <Show when={entries().length > 0}>
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-medium text-ink-muted">
              {t('bookingDemo.syncLogEntries')}
            </span>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => {
                if (store) clearSyncLog(store);
              }}
            >
              {t('bookingDemo.syncLogClear')}
            </Button>
          </div>
          <ol
            class="flex max-h-56 flex-col gap-1.5 overflow-y-auto"
            data-demo-sync-entries
          >
            <For each={entries()}>
              {(entry) => (
                <li class="flex gap-2 text-xs" data-kind={entry.kind}>
                  <span
                    aria-hidden="true"
                    class={`mt-1.5 size-1.5 shrink-0 rounded-full ${entryTone(entry)}`}
                  />
                  <span class="flex min-w-0 flex-1 flex-col">
                    <span class="text-ink">
                      {entryText(entry)}
                      <span class="text-ink-muted"> · {time(entry.at)}</span>
                    </span>
                    <span class="truncate text-ink-muted">
                      {providerName(entry.provider)} · {entry.email}
                    </span>
                    <For each={entry.details.slice(0, 4)}>
                      {(detail) => (
                        <span class="truncate text-ink-muted">{detail}</span>
                      )}
                    </For>
                  </span>
                </li>
              )}
            </For>
          </ol>
        </Show>

        <div class="flex flex-wrap gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(SETTINGS_CALENDAR_ROUTE)}
          >
            <PlugsConnectedIcon class="size-4" />
            {t('bookingDemo.syncLogConnect')}
          </Button>
          <Show when={DEMO_TOOLS && demoShows('demo-booking-simulator')}>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(BOOKING_SIMULATOR_ROUTE)}
            >
              <DesktopIcon class="size-4" />
              {t('bookingDemo.syncLogSimulator')}
            </Button>
          </Show>
        </div>
      </div>
    </section>
  );
}
