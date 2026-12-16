import { useFeatureFlag } from '@app/lib/analytics/posthog';
import { formatLocale, t } from '@app/lib/i18n';
import { enableUserAvailability } from '@core/constant/featureFlags';
import { useAvailabilityQuery } from '@queries/availability/availability';
import { Tooltip } from '@ui';
import { createMemo, Show } from 'solid-js';
import { AvailabilityDot } from '../components/AvailabilityDot';
import {
  type AvailabilityKind,
  type AvailabilityStatus,
  activeStatus,
  statusesByUser,
} from '../core/status';

const KIND_LABEL: Record<AvailabilityKind, () => string> = {
  free: () => t('availability.free'),
  focus: () => t('availability.focus'),
  break: () => t('availability.break'),
  dnd: () => t('availability.dnd'),
};

function endTime(until: string): string | undefined {
  const parsed = Date.parse(until);
  if (!Number.isFinite(parsed)) return undefined;
  return new Intl.DateTimeFormat(formatLocale(), {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(parsed));
}

/** The one line a status reads as: the state, the person's note, the end. */
export function availabilityLabel(status: AvailabilityStatus): string {
  const state = KIND_LABEL[status.kind]();
  const time = status.until ? endTime(status.until) : undefined;
  if (status.note && time)
    return t('availability.withNoteUntil', {
      status: state,
      note: status.note,
      time,
    });
  if (status.note)
    return t('availability.withNote', { status: state, note: status.note });
  if (time) return t('availability.until', { status: state, time });
  return state;
}

/**
 * A person's availability beside their name, behind
 * `enable-user-availability`. Nothing is drawn for someone who is free or
 * who is sitting in a room: a mark on everyone is noise, and the point is
 * to say when a message costs something.
 *
 * Expiry is resolved as the component renders, against its own clock, so a
 * status that runs out needs no event; the query's own refetch is what makes
 * it tick, which is accurate to about two minutes and costs no timer.
 */
export function UserAvailability(props: {
  userId: string;
  /** They are in a call right now, which answers for them. */
  inRoom?: boolean;
  class?: string;
}) {
  const flag = useFeatureFlag(enableUserAvailability);
  const statuses = useAvailabilityQuery();
  const byUser = createMemo(() =>
    flag().enabled && statuses.isSuccess
      ? statusesByUser(statuses.data)
      : new Map<string, AvailabilityStatus>()
  );
  const current = () =>
    activeStatus(byUser().get(props.userId), new Date(), {
      inRoom: props.inRoom,
    });

  return (
    <Show when={current()}>
      {(status) => (
        <Tooltip
          as="span"
          label={availabilityLabel(status())}
          placement="right"
        >
          <AvailabilityDot
            kind={status().kind}
            label={availabilityLabel(status())}
            class={props.class}
          />
        </Tooltip>
      )}
    </Show>
  );
}
