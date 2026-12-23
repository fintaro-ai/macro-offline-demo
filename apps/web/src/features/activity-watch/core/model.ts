/**
 * ActivityWatch records what a computer was doing, as events on buckets: a
 * window watcher says which application had focus, an AFK watcher says
 * whether anyone was there. Each event is a point in time with a duration.
 *
 * Macro's time tracking is the opposite shape. A `TimeEntry` carries whole
 * minutes against one task on one calendar day, and its `date` has no time of
 * day at all. Nothing here may invent a task, and nothing may log by itself:
 * this layer turns recorded activity into a day's worth of *candidates* that a
 * person confirms.
 */

/** Smallest run of activity worth showing; shorter ones are noise. */
export const MIN_BLOCK_MINUTES = 5;

/** A gap this short inside one activity does not break its block. */
export const DEFAULT_GAP_TOLERANCE_MINUTES = 5;

/** The backend refuses an entry above a full day (`MAX_ENTRY_MINUTES`). */
export const MAX_ENTRY_MINUTES = 24 * 60;

/** One ActivityWatch event, as the local server reports it. */
export type ActivityEvent = {
  id: string;
  /** The watcher it came from, e.g. `aw-watcher-window_host`. */
  bucket: string;
  /** Application or site that had focus. */
  app: string;
  /** Window or page title, which the person may not want to share. */
  title?: string;
  start: Date;
  /** Length in seconds, as ActivityWatch stores it. */
  durationSeconds: number;
};

/** Adjacent activity for one application, merged across short gaps. */
export type ActivityBlock = {
  /** Stable across a re-merge of the same events: bucket, app and start. */
  id: string;
  app: string;
  start: Date;
  end: Date;
  minutes: number;
  /** Every event the block was merged from, oldest first. */
  eventIds: string[];
};

/**
 * What a day's recorded activity amounts to beside what is already logged.
 *
 * `logged` and `recorded` are independent readings of the same day, so one
 * can exceed the other: time logged by hand on a computer that was off is
 * `unrecorded`, activity nobody has logged yet is `unlogged`.
 */
export type DayCoverage = {
  /** Minutes of `TimeEntry` on this day, the figure the app already shows. */
  loggedMinutes: number;
  /** Minutes of merged activity blocks on this day. */
  recordedMinutes: number;
  /** Recorded minutes beyond what is logged, so what a person could add. */
  unloggedMinutes: number;
  /** Logged minutes beyond what was recorded; never a reason to change one. */
  unrecordedMinutes: number;
};

/**
 * A block offered for logging. `taskId` is `null` until a person picks one,
 * and an entry cannot be written without it, because `TimeEntry` requires a
 * task. A suggestion is never sent on its own.
 */
export type TimeEntrySuggestion = {
  blockId: string;
  taskId: string | null;
  /** The calendar day the block belongs to, as `YYYY-MM-DD`. */
  date: string;
  minutes: number;
  /** Shown as the entry's note; the app it came from, never a window title. */
  app: string;
};
