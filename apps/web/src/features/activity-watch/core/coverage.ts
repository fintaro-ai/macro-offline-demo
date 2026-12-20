import { format } from 'date-fns';
import type { ActivityBlock, DayCoverage } from './model';

/** The calendar day a moment falls on locally, as `TimeEntry.date` spells it. */
export function dayKey(moment: Date): string {
  return format(moment, 'yyyy-MM-dd');
}

/** Group blocks by the calendar day they were cut to. */
export function blocksByDay(
  blocks: readonly ActivityBlock[]
): Map<string, ActivityBlock[]> {
  const byDay = new Map<string, ActivityBlock[]>();
  for (const block of blocks) {
    const key = dayKey(block.start);
    const day = byDay.get(key);
    if (day) day.push(block);
    else byDay.set(key, [block]);
  }
  return byDay;
}

/** Minutes of recorded activity in these blocks. */
export function recordedMinutes(blocks: readonly ActivityBlock[]): number {
  return blocks.reduce((total, block) => total + block.minutes, 0);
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
