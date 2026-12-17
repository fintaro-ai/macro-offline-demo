import { useFeatureFlag } from '@app/lib/analytics/posthog';
import { formatLocale, t } from '@app/lib/i18n';
import { enableUserAvailability } from '@core/constant/featureFlags';
import { useAvailabilityQuery } from '@queries/availability/availability';
import { queryReadyGate } from '@queries/gate';
import { Tooltip } from '@ui';
import {
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  Show,
} from 'solid-js';
import { AvailabilityDot } from '../components/AvailabilityDot';
import {
  type AvailabilityKind,
  type AvailabilityStatus,
  activeStatus,
  endsAt,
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
function availabilityLabel(status: AvailabilityStatus): string {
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
 * A person's availability on the corner of their avatar, behind
 * `enable-user-availability`. With the flag off nothing is read and nothing is
 * drawn, so the row renders exactly as it does without this feature.
 *
 * Nothing is drawn for someone who is free either: a mark on everyone is
 * noise, and the point is to say when a message costs something. Somebody
 * sitting in a room is left out of the list by the server, which is the only
 * reader that knows every room (rule 3 in `core/status.ts`).
 *
 * Rule 1, that every status ends, is this component's to keep: it resolves
 * `until` against its own clock as it renders, and waits for the exact moment
 * a shown status runs out, so the dot goes by itself without polling.
 *
 * `class` places the mark (the host positions it over the avatar), so it goes
 * on the tooltip's span, which is the element the host lays out.
 */
export function UserAvailability(props: { userId: string; class?: string }) {
  const flag = useFeatureFlag(enableUserAvailability);
  const shows = () => flag().enabled;
  const statuses = useAvailabilityQuery(shows);
  const [tick, setTick] = createSignal(0);
  const stored = createMemo(() => {
    // A failed poll must not blank a dot the cache still holds (FE-48), so
    // this gates on the query being ready, not on its last read succeeding.
    if (!shows() || !queryReadyGate(statuses)) return undefined;
    return statusesByUser(statuses.data).get(props.userId);
  });
  const current = createMemo(() => {
    tick();
    return activeStatus(stored(), new Date());
  });

  // The one imperative part: a timer for the moment this status runs out.
  createEffect(
    on([stored, tick], ([status]) => {
      const ends = endsAt(status);
      if (ends === undefined) return;
      const waitMs = ends - Date.now();
      if (waitMs <= 0) return;
      // A wait past the 32-bit timer limit would fire at once and spin, so a
      // distant end is woken for in steps.
      const timer = globalThis.setTimeout(
        () => setTick((count) => count + 1),
        Math.min(waitMs, 2_147_483_647)
      );
      onCleanup(() => globalThis.clearTimeout(timer));
    })
  );

  return (
    <Show when={current()}>
      {(status) => (
        <Tooltip
          as="span"
          label={availabilityLabel(status())}
          placement="right"
          class={props.class}
        >
          <AvailabilityDot
            kind={status().kind}
            label={availabilityLabel(status())}
          />
        </Tooltip>
      )}
    </Show>
  );
}
