import { addDays, addMilliseconds, startOfDay } from 'date-fns';
import {
  type ActivityBlock,
  type ActivityEvent,
  DEFAULT_GAP_TOLERANCE_MINUTES,
  MIN_BLOCK_MINUTES,
} from './model';

const MS_PER_MINUTE = 60_000;

export type MergeOptions = {
  /** A gap up to this many minutes keeps one block; default 5. */
  gapToleranceMinutes?: number;
  /** Blocks shorter than this are dropped; default `MIN_BLOCK_MINUTES`. */
  minBlockMinutes?: number;
};

type OpenBlock = {
  app: string;
  start: Date;
  end: Date;
  eventIds: string[];
};

/**
 * Whole minutes, rounded down. A suggestion must never offer more time than
 * was recorded, and the pieces of a split block must never add up to more
 * than the block they came from.
 */
function minutesBetween(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / MS_PER_MINUTE);
}

function seal(block: OpenBlock): ActivityBlock {
  return {
    id: `${block.app}@${block.start.toISOString()}`,
    app: block.app,
    start: block.start,
    end: block.end,
    minutes: minutesBetween(block.start, block.end),
    eventIds: [...block.eventIds],
  };
}

/**
 * Cut a block at every local midnight it crosses, so each piece belongs to one
 * calendar day. A `TimeEntry` carries one date, so a block that spans midnight
 * could otherwise be logged against either day.
 */
function splitAtMidnight(block: ActivityBlock): ActivityBlock[] {
  const pieces: ActivityBlock[] = [];
  let pieceStart = block.start;
  while (pieceStart < block.end) {
    // The next local midnight, not 24 fixed hours: a day is 23 or 25 hours
    // where the clocks change, and fixed hours then land before the day it
    // started in has ended, which cuts nothing and never terminates.
    const nextMidnight = addDays(startOfDay(pieceStart), 1);
    const pieceEnd = nextMidnight < block.end ? nextMidnight : block.end;
    if (pieceEnd <= pieceStart) break;
    pieces.push({
      ...block,
      id: `${block.app}@${pieceStart.toISOString()}`,
      start: pieceStart,
      end: pieceEnd,
      minutes: minutesBetween(pieceStart, pieceEnd),
    });
    pieceStart = pieceEnd;
  }
  return pieces;
}

/**
 * Merge raw ActivityWatch events into the runs of work a person would
 * recognise: one block per application, joined across gaps of a few minutes,
 * cut at midnight, with the short ones dropped.
 *
 * Events may arrive in any order and may overlap, because separate watchers
 * report the same seconds; an overlap extends the block rather than counting
 * twice.
 */
export function mergeActivityEvents(
  events: readonly ActivityEvent[],
  options: MergeOptions = {}
): ActivityBlock[] {
  const gapTolerance =
    (options.gapToleranceMinutes ?? DEFAULT_GAP_TOLERANCE_MINUTES) *
    MS_PER_MINUTE;
  const floor = options.minBlockMinutes ?? MIN_BLOCK_MINUTES;

  const ordered = [...events]
    .filter((event) => event.durationSeconds > 0)
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  const open = new Map<string, OpenBlock>();
  const sealed: ActivityBlock[] = [];

  for (const event of ordered) {
    const end = addMilliseconds(event.start, event.durationSeconds * 1000);
    const current = open.get(event.app);
    if (
      current &&
      event.start.getTime() - current.end.getTime() <= gapTolerance
    ) {
      if (end > current.end) current.end = end;
      current.eventIds.push(event.id);
      continue;
    }
    if (current) sealed.push(seal(current));
    open.set(event.app, {
      app: event.app,
      start: event.start,
      end,
      eventIds: [event.id],
    });
  }
  for (const current of open.values()) sealed.push(seal(current));

  // The floor judges the run a person worked, before it is cut at midnight:
  // cutting first lets both pieces of a long block fall under it and vanish.
  return sealed
    .filter((block) => block.minutes >= floor)
    .flatMap(splitAtMidnight)
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}
