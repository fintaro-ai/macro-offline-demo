import { addDays, format, parseISO } from 'date-fns';
import { formatLength } from '../../time-tracking/core/format-length';
import {
  type SharedTimeDay,
  type TimeLayerMember,
  timeLayerSourceId,
} from './model';

const TIME_LAYER_FALLBACK_NAME = 'Teammate';

/**
 * The people the layer may draw: only those who share a total or its details.
 * Everyone else is absent, so no empty row can hint at what they did.
 */
export function drawableMembers(
  members: readonly TimeLayerMember[]
): TimeLayerMember[] {
  // An allowlist, so a sharing value this build does not know — a state a
  // later server adds, or a setting nobody has written yet — draws nothing
  // rather than everything. A second record saying 'none' wins over any
  // other, so a stale row cannot resurrect a share the person withdrew.
  const withheld = new Set(
    members
      .filter((member) => member.sharing === 'none')
      .map((member) => member.userId)
  );
  return members.filter(
    (member) =>
      !withheld.has(member.userId) &&
      (member.sharing === 'total' || member.sharing === 'details')
  );
}

/** Tasks shown under the total, longest first, for `details` sharing only. */
function describeTasks(day: SharedTimeDay, member: TimeLayerMember): string {
  if (member.sharing !== 'details' || !day.tasks?.length) return '';
  return [...day.tasks]
    .sort((left, right) => right.minutes - left.minutes)
    .map((task) => `${task.name}: ${formatLength(task.minutes)}`)
    .join('\n');
}

/**
 * One readable day of shared time: what the layer says, with no calendar or
 * wire type in sight, so a schema rename cannot reach these tests.
 */
export type TimeLayerDay = {
  ownerId: string;
  /** The person's display name, for the per-person source's label. */
  ownerName: string;
  /** Per-person visibility-source id, as the out-of-office overlay has. */
  sourceId: string;
  /** `YYYY-MM-DD`. */
  date: string;
  /** The day after `date`, because an all-day end is exclusive. */
  endDate: string;
  title: string;
  /** The tasks under the total; absent unless the person shares details. */
  description?: string;
  /** How much the viewer may read: a total alone, or its details. */
  kind: 'busy' | 'details';
};

function toLayerDay(
  day: SharedTimeDay,
  member: TimeLayerMember
): TimeLayerDay | undefined {
  const start = parseISO(day.date);
  if (Number.isNaN(start.getTime()) || day.minutes <= 0) return undefined;

  const name = member.name || TIME_LAYER_FALLBACK_NAME;
  const description = describeTasks(day, member);

  return {
    ownerId: member.userId,
    ownerName: name,
    sourceId: timeLayerSourceId(member.userId),
    date: day.date,
    endDate: format(addDays(start, 1), 'yyyy-MM-dd'),
    title: `${name}: ${formatLength(day.minutes)}`,
    kind: member.sharing === 'details' ? 'details' : 'busy',
    ...(description ? { description } : {}),
  };
}

/**
 * The days the layer may draw, for the people who share them. A day whose
 * person does not share, or that carries no minutes, draws nothing.
 */
export function timeLayerDays(
  days: readonly SharedTimeDay[],
  members: readonly TimeLayerMember[]
): TimeLayerDay[] {
  const byId = new Map(
    drawableMembers(members).map((member) => [member.userId, member])
  );
  return days
    .flatMap((day) => {
      const member = byId.get(day.userId);
      const layerDay = member ? toLayerDay(day, member) : undefined;
      return layerDay ? [layerDay] : [];
    })
    .sort(
      (left, right) =>
        left.date.localeCompare(right.date) ||
        left.title.localeCompare(right.title)
    );
}
