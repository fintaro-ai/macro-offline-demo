/**
 * The host's side of the simulator: the bookings of the link on show, read
 * live from the page's demo world (which the frames' writes reach through
 * the booking bridge), and how many busy times from connected calendars
 * guests no longer see. Opens the real calendar and booking links beside it.
 */
import { formatLocale, t } from '@app/lib/i18n';
import ArrowSquareOutIcon from '@icon/system/regular/arrow-square-out.svg';
import CalendarIcon from '@icon/system/regular/calendar.svg';
import { useNavigate } from '@solidjs/router';
import { Button, Card } from '@ui';
import { cn } from '@ui/utils/classname';
import { createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import { match } from 'ts-pattern';
import {
  type BookingRow,
  bookingsTable,
  SCHEDULING_TABLES,
} from '../../handlers/calendar-contacts-crm/scheduling/model';
import {
  addDays,
  isoDate,
  mondayOf,
  todayIn,
} from '../../handlers/calendar-contacts-crm/shared/time';
import type { DemoStore } from '../../store/store';
import { CONNECTED_ACCOUNTS_KV, connectedBusyCount } from '../connections/sync';

const WATCHED_TABLES = new Set<string>([
  SCHEDULING_TABLES.bookings,
  'cal_events',
  'cal_calendars',
]);

/** Bumps on every write the host side shows. */
export function createHostVersion(store: DemoStore) {
  const [version, setVersion] = createSignal(0);
  onMount(() => {
    const stop = store.on((change) => {
      if (
        WATCHED_TABLES.has(change.table) ||
        (change.table === 'kv' && change.id === CONNECTED_ACCOUNTS_KV)
      )
        setVersion((value) => value + 1);
    });
    onCleanup(stop);
  });
  return version;
}

function bookingDate(row: BookingRow): string {
  return new Intl.DateTimeFormat(formatLocale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${isoDate(row.day)}T12:00:00Z`));
}

function statusLabel(row: BookingRow): string {
  return match(row.status)
    .with('cancelled', () => t('bookingDemo.hostStatusCancelled'))
    .with('pending', () => t('bookingDemo.hostStatusPending'))
    .otherwise(() => t('bookingDemo.hostStatusConfirmed'));
}

function busyThisWeek(store: DemoStore): number {
  const monday = mondayOf(todayIn(new Date()));
  const from = Date.parse(`${isoDate(monday)}T00:00:00Z`);
  const to = Date.parse(`${isoDate(addDays(monday, 7))}T00:00:00Z`);
  return connectedBusyCount(store, from, to);
}

export function HostPanel(props: {
  store: DemoStore;
  profileId: string | undefined;
  /** Bookings created after this (ms) are marked new. */
  newSince: number;
  /** The device a booking was last made from, for the live note. */
  lastDevice: string | undefined;
}) {
  const navigate = useNavigate();
  const version = createHostVersion(props.store);
  const bookings = () => {
    version();
    const profileId = props.profileId;
    if (!profileId) return [];
    return bookingsTable(props.store)
      .list((row) => row.profileId === profileId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 12);
  };
  const busy = () => {
    version();
    return busyThisWeek(props.store);
  };
  const isNew = (row: BookingRow) =>
    Date.parse(row.createdAt) >= props.newSince;

  return (
    <Card variant="raised" class="w-full" data-demo-host-panel>
      <Card.Body class="flex flex-col gap-3">
        <div class="flex items-start justify-between gap-2">
          <div class="flex min-w-0 flex-col">
            <h2 class="text-sm font-semibold text-ink">
              {t('bookingDemo.hostTitle')}
            </h2>
            <p class="text-xs text-ink-muted">
              {t('bookingDemo.hostDescription')}
            </p>
          </div>
          <span class="inline-flex shrink-0 items-center gap-1 text-xs text-success">
            <span aria-hidden="true" class="size-1.5 rounded-full bg-success" />
            {t('bookingDemo.hostLive')}
          </span>
        </div>

        <Show
          when={bookings().length > 0}
          fallback={
            <p class="text-sm text-ink-muted">{t('bookingDemo.hostEmpty')}</p>
          }
        >
          <ul class="flex flex-col gap-1.5" data-demo-host-bookings>
            <For each={bookings()}>
              {(row) => (
                <li
                  class={cn(
                    'flex items-start gap-2 rounded-lg px-2 py-1.5',
                    isNew(row) ? 'bg-accent-bg' : 'bg-surface-2'
                  )}
                  data-new={isNew(row) ? '' : undefined}
                >
                  <CalendarIcon class="mt-0.5 size-4 shrink-0 text-ink-muted" />
                  <span class="flex min-w-0 flex-1 flex-col">
                    <span class="truncate text-sm text-ink">{row.title}</span>
                    <span class="truncate text-xs text-ink-muted">
                      {`${row.name} · ${bookingDate(row)} · ${row.start}–${row.end}`}
                    </span>
                    <span class="text-xs text-ink-muted">
                      {statusLabel(row)}
                    </span>
                  </span>
                  <Show when={isNew(row)}>
                    <span class="shrink-0 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-medium text-accent-contrast">
                      {t('bookingDemo.hostNew')}
                    </span>
                  </Show>
                </li>
              )}
            </For>
          </ul>
        </Show>
        <Show when={props.lastDevice}>
          {(device) => <p class="text-xs text-ink-muted">{device()}</p>}
        </Show>

        <div class="flex flex-col gap-1 border-t border-edge-divider pt-3">
          <span class="text-xs font-medium text-ink">
            {t('bookingDemo.hostBusyTitle')}
          </span>
          <span class="text-xs text-ink-muted" data-demo-host-busy={busy()}>
            {busy() > 0
              ? t('bookingDemo.hostBusyCount', { count: busy() })
              : t('bookingDemo.hostBusyNone')}
          </span>
        </div>
      </Card.Body>
      <Card.Footer>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => navigate('/calendar/week')}
        >
          <CalendarIcon class="size-4" />
          {t('bookingDemo.hostOpenCalendar')}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/scheduling')}
        >
          {t('bookingDemo.hostOpenBookings')}
          <ArrowSquareOutIcon class="size-4" />
        </Button>
      </Card.Footer>
    </Card>
  );
}
