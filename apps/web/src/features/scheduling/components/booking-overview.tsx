import { formatLocale, t } from '@app/lib/i18n';
import CheckCircle from '@icon/system/regular/check-circle.svg';
import Globe from '@icon/system/regular/globe.svg';
import Warning from '@icon/system/regular/warning.svg';
import { Button, Card, cn } from '@ui';
import { For, type JSX, Match, Show, Switch } from 'solid-js';
import { zoneLabel } from '../core/booking-display';
import type {
  OverviewConnection,
  OverviewCounts,
  OverviewOpenItem,
} from '../core/booking-overview';

export type BookingOverviewData = {
  counts: OverviewCounts;
  connections: OverviewConnection[];
  openItems: OverviewOpenItem[];
  /** The zone the viewer's own calendar reads in. */
  viewerZone: string;
  /** The zone guests see times in on the public page. */
  guestZone: string;
};

function openText(item: OverviewOpenItem): string {
  switch (item.kind) {
    case 'pending':
      return t('bookingUx.overviewOpenPending', { count: item.count });
    case 'failed':
      return t('bookingUx.overviewOpenFailed', { count: item.count });
    case 'disabled':
      return t('bookingUx.overviewOpenDisabled', { count: item.count });
    case 'reconnect':
      return t('bookingUx.overviewOpenReconnect', { count: item.count });
    case 'noConnection':
      return t('bookingUx.overviewOpenNoConnection');
  }
}

function Counter(props: { label: string; value: number }) {
  return (
    <Card variant="raised" data-overview-counter>
      <Card.Body class="flex flex-col gap-1">
        <span class="text-3xl font-semibold tabular-nums tracking-tight">
          {props.value}
        </span>
        <span class="text-sm text-ink-muted">{props.label}</span>
      </Card.Body>
    </Card>
  );
}

function Section(props: {
  title: string;
  children: JSX.Element;
  class?: string;
}) {
  return (
    <Card variant="raised" class={props.class}>
      <Card.Header>
        <h3 class="text-sm font-medium">{props.title}</h3>
      </Card.Header>
      <Card.Body class="pt-0">{props.children}</Card.Body>
    </Card>
  );
}

function ZoneRow(props: { label: string; zone: string }) {
  return (
    <div class="flex min-w-0 flex-col gap-0.5 @md:flex-row @md:items-center @md:justify-between @md:gap-4">
      <dt class="text-ink-muted">{props.label}</dt>
      <dd class="min-w-0 break-words font-medium">
        {zoneLabel(props.zone, formatLocale())}
      </dd>
    </div>
  );
}

/**
 * The "Termine und Buchung" page: what is booked, which calendars take
 * bookings, which time zone guests see, and what still needs the host.
 */
export function BookingOverview(props: {
  data?: BookingOverviewData;
  onShowBookings: () => void;
  onShowLinks: () => void;
  /** Where calendars are connected; without it those items carry no button. */
  onOpenCalendarSettings?: () => void;
}) {
  return (
    <section
      data-booking-overview
      aria-labelledby="booking-overview-title"
      class="@container mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-4 py-4"
    >
      <div>
        <h2
          id="booking-overview-title"
          class="text-xl font-semibold tracking-tight"
        >
          {t('bookingUx.overviewTitle')}
        </h2>
        <p class="mt-1 text-sm text-ink-muted">{t('bookingUx.overviewHint')}</p>
      </div>
      <Show
        when={props.data}
        fallback={
          <div
            role="status"
            aria-label={t('bookingUx.overviewLoading')}
            class="flex flex-col gap-4"
          >
            <div class="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
              <For each={[0, 1, 2, 3]}>
                {() => (
                  <div class="skeleton-shimmer h-[88px] rounded-xl bg-skeleton" />
                )}
              </For>
            </div>
            <div class="skeleton-shimmer h-32 rounded-xl bg-skeleton" />
            <div class="skeleton-shimmer h-24 rounded-xl bg-skeleton" />
          </div>
        }
      >
        {(data) => (
          <>
            <div class="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
              <Counter
                label={t('bookingUx.overviewUpcoming')}
                value={data().counts.upcoming}
              />
              <Counter
                label={t('bookingUx.overviewToday')}
                value={data().counts.today}
              />
              <Counter
                label={t('bookingUx.overviewPending')}
                value={data().counts.pending}
              />
              <Counter
                label={t('bookingUx.overviewLinks')}
                value={data().counts.links}
              />
            </div>
            <div class="grid gap-4 @2xl:grid-cols-2">
              <Section title={t('bookingUx.overviewConnections')}>
                <Show
                  when={data().connections.length}
                  fallback={
                    <p class="text-sm text-ink-muted">
                      {t('bookingUx.overviewNoConnections')}
                    </p>
                  }
                >
                  <ul class="flex flex-col gap-2 text-sm">
                    <For each={data().connections}>
                      {(connection) => (
                        <li
                          data-connection-status={connection.status}
                          class="flex min-w-0 items-center justify-between gap-3"
                        >
                          <span class="min-w-0 break-words">
                            {connection.address}
                          </span>
                          <span
                            class={cn(
                              'flex shrink-0 items-center gap-1.5 text-xs',
                              connection.status === 'ready'
                                ? 'text-success'
                                : 'text-failure'
                            )}
                          >
                            <Switch>
                              <Match when={connection.status === 'ready'}>
                                <CheckCircle class="size-4" />
                                {t('bookingUx.overviewConnectionReady')}
                              </Match>
                              <Match when={true}>
                                <Warning class="size-4" />
                                {t('bookingUx.overviewConnectionAttention')}
                              </Match>
                            </Switch>
                          </span>
                        </li>
                      )}
                    </For>
                  </ul>
                </Show>
              </Section>
              <Section title={t('bookingUx.overviewZoneHeading')}>
                <dl class="flex flex-col gap-3 text-sm">
                  <ZoneRow
                    label={t('bookingUx.overviewYourZone')}
                    zone={data().viewerZone}
                  />
                  <ZoneRow
                    label={t('bookingUx.overviewGuestZone')}
                    zone={data().guestZone}
                  />
                </dl>
                <Show when={data().viewerZone !== data().guestZone}>
                  <p class="mt-3 flex items-start gap-2 text-xs text-ink-muted">
                    <Globe class="mt-0.5 size-4 shrink-0" />
                    {t('bookingUx.overviewZonesDiffer')}
                  </p>
                </Show>
              </Section>
            </div>
            <Section title={t('bookingUx.overviewOpenHeading')}>
              <Show
                when={data().openItems.length}
                fallback={
                  <p class="text-sm text-ink-muted">
                    {t('bookingUx.overviewOpenEmpty')}
                  </p>
                }
              >
                <ul class="flex flex-col divide-y divide-edge-divider text-sm">
                  <For each={data().openItems}>
                    {(item) => (
                      <li
                        data-open-item={item.kind}
                        class="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0"
                      >
                        <span class="min-w-0 break-words">
                          {openText(item)}
                        </span>
                        <Switch>
                          <Match
                            when={
                              item.kind === 'noConnection' ||
                              item.kind === 'reconnect'
                            }
                          >
                            <Show when={props.onOpenCalendarSettings}>
                              {(open) => (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => open()()}
                                >
                                  {t('bookingUx.overviewOpenCalendarSettings')}
                                </Button>
                              )}
                            </Show>
                          </Match>
                          <Match when={true}>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={
                                item.kind === 'disabled'
                                  ? props.onShowLinks
                                  : props.onShowBookings
                              }
                            >
                              {item.kind === 'disabled'
                                ? t('bookingUx.overviewShowLinks')
                                : t('bookingUx.overviewShowBookings')}
                            </Button>
                          </Match>
                        </Switch>
                      </li>
                    )}
                  </For>
                </ul>
              </Show>
            </Section>
          </>
        )}
      </Show>
    </section>
  );
}
