import { localDay } from '../../time-tracking/core/entry-days';
import type { ActivityBlock, DayCoverage } from './model';

const MS_PER_MINUTE = 60_000;

/** The calendar day a moment falls on locally, as `TimeEntry.date` spells it. */
export { localDay as dayKey };

/** Group blocks by the calendar day they were cut to. */
export function blocksByDay(
  blocks: readonly ActivityBlock[]
): Map<string, ActivityBlock[]> {
  const byDay = new Map<string, ActivityBlock[]>();
  for (const block of blocks) {
    const key = localDay(block.start);
    const day = byDay.get(key);
    if (day) day.push(block);
    else byDay.set(key, [block]);
  }
  return byDay;
}

/**
 * Minutes of recorded activity in these blocks, counting each minute of the
 * clock once.
 *
 * Blocks are per application, so an editor and a browser used in the same
 * hour are two blocks over the same hour. Adding their minutes would report
 * two hours of a one-hour afternoon and inflate what looks unlogged, so the
 * blocks are unioned over wall-clock time first.
 */
export function recordedMinutes(blocks: readonly ActivityBlock[]): number {
  const spans = [...blocks]
    .map((block) => [block.start.getTime(), block.end.getTime()] as const)
    .sort(([leftStart], [rightStart]) => leftStart - rightStart);

  let covered = 0;
  let spanStart: number | undefined;
  let spanEnd = 0;
  for (const [start, end] of spans) {
    if (spanStart === undefined || start > spanEnd) {
      if (spanStart !== undefined) covered += spanEnd - spanStart;
      spanStart = start;
      spanEnd = end;
      continue;
    }
    if (end > spanEnd) spanEnd = end;
  }
  if (spanStart !== undefined) covered += spanEnd - spanStart;

  return Math.floor(covered / MS_PER_MINUTE);
}

/**
 * Read one day's recorded activity against the minutes already logged there.
 * Both readings stand on their own, so each difference is reported separately
 * rather than netted into one number that hides which way it went.
 */
export function dayCoverage(
  blocks: readonly ActivityBlock[],
  loggedMinutes: number
): DayCoverage {
  const recorded = recordedMinutes(blocks);
  return {
    loggedMinutes,
    recordedMinutes: recorded,
    unloggedMinutes: Math.max(0, recorded - loggedMinutes),
    unrecordedMinutes: Math.max(0, loggedMinutes - recorded),
  };
}
