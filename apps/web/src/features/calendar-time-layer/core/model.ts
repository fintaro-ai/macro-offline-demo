/**
 * Logged time, drawn on the calendar as a read-only layer beside the events.
 *
 * A time entry carries whole minutes and an `entry_date` with no time of day,
 * so a day's logged time has no start and no end. The layer is therefore
 * all-day only: drawing it as a timed block would invent hours nobody
 * recorded. It is also a record of the past, so it says nothing about whether
 * anyone is free, and never contributes to availability.
 */

/** Source id the whole layer carries; hiding it hides the layer. */
export const TIME_LAYER_SOURCE_ID = 'team-time';

/** Prefix of every per-person visibility-source id. */
export const TIME_LAYER_SOURCE_PREFIX = 'team-time:';

/** Visibility-source id for one person's logged time. */
export function timeLayerSourceId(ownerId: string): string {
  return `${TIME_LAYER_SOURCE_PREFIX}${ownerId}`;
}

/**
 * How much of a person's logged time their team may read. This is Macro's own
 * permission, separate from calendar sharing: a teammate whose calendar is
 * fully shared still shares no time until they allow it.
 */
export type TimeSharing =
  /** The day's total alone. */
  | 'total'
  /** The total and which tasks it went to. */
  | 'details'
  /** Nothing; the person is absent from the layer. */
  | 'none';

/** One person whose logged time the layer may draw. */
export type TimeLayerMember = {
  userId: string;
  /** Display name; the layer falls back to a neutral label when empty. */
  name: string;
  sharing: TimeSharing;
};

/** What one person logged on one day. */
export type SharedTimeDay = {
  userId: string;
  /** The calendar day, as `TimeEntry.date` spells it: `YYYY-MM-DD`. */
  date: string;
  minutes: number;
  /**
   * Where the minutes went. Present only for `details` sharing; a `total`
   * reading carries no tasks, so the layer cannot leak one.
   */
  tasks?: readonly { taskId: string; name: string; minutes: number }[];
};
