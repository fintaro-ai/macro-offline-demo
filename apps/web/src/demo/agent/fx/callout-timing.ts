/**
 * How long the callout beside the agent's target is read before the agent
 * acts there. Script time: the runner divides it by the run's speed, and
 * skipping ahead leaves it out.
 */

const CALLOUT_BASE_MS = 500;
const CALLOUT_PER_WORD_MS = 160;
/** Even a long line holds the hand no longer than this. */
const CALLOUT_LONGEST_MS = 2200;

/** Reading time for a callout's line, at speed 1. */
export function calloutReadMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) return 0;
  return Math.min(
    CALLOUT_BASE_MS + words * CALLOUT_PER_WORD_MS,
    CALLOUT_LONGEST_MS
  );
}

/**
 * What is left of a callout's reading time once it has been on screen for
 * `shownMs` of real time at `speed`: the time the agent still waits before
 * it presses, types or moves on.
 */
export function calloutLeftMs(
  text: string,
  shownMs: number,
  speed: number
): number {
  return Math.max(calloutReadMs(text) - shownMs * Math.max(speed, 0.1), 0);
}
