import { t } from '@app/lib/i18n';
import Calendar from '@icon/system/regular/calendar-blank.svg';
import { Button, Tabs } from '@ui';
import { For, Show } from 'solid-js';
import { match } from 'ts-pattern';
import {
  type BookingDateGroup,
  type BookingTab,
  bookingTabLabel,
} from '../core/booking-list';
import type { Booking, SchedulingMember } from '../core/types';
import { BookingCard } from './booking-card';

function emptyTitle(tab: BookingTab) {
  return match(tab)
    .with('Upcoming', () => t('scheduling.noUpcomingBookings'))
    .with('Unconfirmed', () => t('scheduling.noUnconfirmedBookings'))
    .with('Past', () => t('scheduling.noPastBookings'))
    .with('Cancelled', () => t('scheduling.noCancelledBookings'))
    .with('Needs attention', () => t('scheduling.noBookingsNeedAttention'))
    .exhaustive();
}

function emptyHint(tab: BookingTab) {
  return match(tab)
    .with('Upcoming', () => t('scheduling.upcomingEmptyHint'))
    .with('Unconfirmed', () => t('scheduling.unconfirmedEmptyHint'))
    .with('Past', () => t('scheduling.pastEmptyHint'))
    .with('Cancelled', () => t('scheduling.cancelledEmptyHint'))
    .with('Needs attention', () => t('scheduling.bookingsUpToDate'))
    .exhaustive();
}

export function BookingsPanel(props: {
  hideTabs?: boolean;
  groups: BookingDateGroup[];
  tabs: { value: BookingTab; count: number }[];
  tab: BookingTab;
  search: string;
  eventId: string;
  timeZone: string;
  /** A 12-hour (`true`) or 24-hour (`false`) clock; the locale's when unset. */
  hour12?: boolean;
  count: number;
  loading?: boolean;
  error?: string;
  canManageBookings: boolean;
  currentUserId: string;
  members: SchedulingMember[];
  busyId: string;
  onTab: (tab: BookingTab) => void;
  onClear: () => void;
  onView: (
    booking: Booking,
    opener?: HTMLElement,
    confirmCancel?: boolean
  ) => void;
  onApprove: (id: string) => void;
  onManage: (id: string) => void;
}) {
  const filtered = () => !!props.search.trim() || props.eventId !== 'all';
  return (
    <div class="@container/bookings flex min-w-0 flex-col gap-5">
      <Show when={!props.hideTabs}>
        <BookingStatusTabs
          tabs={props.tabs}
          tab={props.tab}
          onTab={props.onTab}
        />
      </Show>
      <Show when={props.tab === 'Needs attention'}>
        <p class="text-sm text-ink-muted">
          {t('scheduling.needsAttentionHint')}
        </p>
      </Show>
      <For
        each={props.groups.map((group) => group.date)}
        fallback={
          <Show when={!props.loading && !props.error}>
            <div class="flex flex-col items-center gap-3 px-6 py-12 text-center">
              <Calendar aria-hidden="true" class="size-7 text-ink-muted" />
              <h2 class="text-sm font-medium">
                {filtered()
                  ? t('scheduling.noMatchingBookings')
                  : emptyTitle(props.tab)}
              </h2>
              <p class="max-w-sm text-sm text-ink-muted">
                {filtered()
                  ? t('scheduling.tryOtherBookingSearch')
                  : emptyHint(props.tab)}
              </p>
              <Show when={filtered()}>
                <Button variant="ghost" size="md" onClick={props.onClear}>
                  {t('scheduling.clearFilters')}
                </Button>
              </Show>
            </div>
          </Show>
        }
      >
        {(date) => {
          // Stable date keys retain unrelated cards when a booking changes.
          const group = () => props.groups.find((group) => group.date === date);
          return (
            <section aria-label={group()?.label} class="min-w-0">
              <h2 class="sr-only">{group()?.label}</h2>
              <div class="flex min-w-0 flex-col gap-3">
                <For each={group()?.bookings ?? []}>
                  {(booking) => (
                    <BookingCard
                      booking={booking}
                      timeZone={props.timeZone}
                      hour12={props.hour12}
                      canManageBookings={props.canManageBookings}
                      currentUserId={props.currentUserId}
                      busyId={props.busyId}
                      hostNames={booking.hosts
                        .map((id) => {
                          const member = props.members.find(
                            (member) => member.id === id
                          );
                          return (
                            member?.name ||
                            member?.email ||
                            t('scheduling.calendarHost')
                          );
                        })
                        .join(', ')}
                      onView={props.onView}
                      onApprove={props.onApprove}
                      onManage={props.onManage}
                    />
                  )}
                </For>
              </div>
            </section>
          );
        }}
      </For>
      <Show when={!props.loading && !props.error}>
        <p class="px-2 text-xs text-ink-muted">
          {t('scheduling.bookingsFooter', {
            count: props.count,
            zone: props.timeZone.replaceAll('_', ' '),
          })}
        </p>
      </Show>
    </div>
  );
}

export function BookingStatusTabs(props: {
  tabs: { value: BookingTab; count: number }[];
  tab: BookingTab;
  onTab: (tab: BookingTab) => void;
}) {
  return (
    <div class="-m-1 max-w-full overflow-x-auto p-1 [scrollbar-width:none]">
      <Tabs
        aria-label={t('scheduling.bookingStatus')}
        options={props.tabs.map((tab) => ({
          value: tab.value,
          label: bookingTabLabel(tab.value),
          count: tab.count,
        }))}
        value={props.tab}
        onChange={props.onTab}
      />
    </div>
  );
}
