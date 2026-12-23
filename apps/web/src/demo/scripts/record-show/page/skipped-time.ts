/**
 * Time that passes on the page and not in the film: while the next screen
 * opens out of sight there is nothing to see. Pure.
 */

type Skip = { at: number; ms: number };

export class SkippedTime {
  private readonly skips: Skip[] = [];

  /** All of it so far. */
  get ms(): number {
    return this.before(Number.POSITIVE_INFINITY);
  }

  /** The page's clock goes on from `at` by `ms`, and the film does not. */
  add(at: number, ms: number): void {
    this.skips.push({ at, ms });
  }

  /** How much of it lies before `at`: what happened in it, at its beginning. */
  before(at: number): number {
    return this.skips.reduce(
      (sum, skip) => sum + Math.min(Math.max(at - skip.at, 0), skip.ms),
      0
    );
  }
}
