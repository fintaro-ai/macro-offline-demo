/**
 * The time of day in a film. Its story goes on to the evening in a few
 * minutes, and the page would write the morning's time beside everything.
 * Live, the visitor's own clock counts and nothing here does anything.
 */
import { type AgentStep, call } from '../core/script';
import { passTime } from './recording';

const MINUTE_MS = 60 * 1000;

/** How far it is from `now` to `time` ("14:05") on the same day, never back. */
export function msUntil(time: string, now: Date): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  const then = new Date(now);
  then.setHours(hours, minutes, 0, 0);
  return Math.max(then.getTime() - now.getTime(), 0);
}

/** An act begins: it is at least this late. */
export function dayMovesTo(time: string | undefined): void {
  if (time) passTime(msUntil(time, new Date()));
}

/** Within an act: what comes next happens some minutes later. */
export function later(minutes: number): AgentStep {
  return call(() => passTime(minutes * MINUTE_MS), {
    label: `${minutes} minutes later`,
  });
}
