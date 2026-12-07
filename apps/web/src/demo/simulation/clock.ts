/**
 * The simulation's clock: waits in simulated milliseconds that a presenter
 * can pause, speed up or skip. Every wait of the simulation goes through
 * one clock, so a pause freezes a running agent turn mid-stream and a
 * speed change rescales what is left of every pending wait.
 *
 * Two kinds of wait:
 * - `gap`: the pause before the next step. `step()` ends it at once.
 * - `beat`: a pause inside a step (a colleague typing, a tool running).
 *
 * A manual clock (tests, `?demo-fast`) never ends a gap by itself, only
 * through `step()`, and ends beats at once unless it is paused. Timers and
 * the time source are injectable for tests.
 */

export type SimSpeed = 0.5 | 1 | 2 | 4;

export const SIM_SPEEDS: readonly SimSpeed[] = [0.5, 1, 2, 4];

export function isSimSpeed(value: unknown): value is SimSpeed {
  return SIM_SPEEDS.includes(value as SimSpeed);
}

export type SimWaitKind = 'gap' | 'beat';

export type SimTimers = {
  now(): number;
  set(run: () => void, ms: number): unknown;
  clear(handle: unknown): void;
};

const BROWSER_TIMERS: SimTimers = {
  now: () => Date.now(),
  set: (run, ms) => setTimeout(run, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

type Waiter = {
  kind: SimWaitKind;
  /** Simulated milliseconds still to wait. */
  remaining: number;
  /** Real time the running timer started at. */
  startedAt?: number;
  handle?: unknown;
  resolve(): void;
};

export type SimClockOptions = {
  timers?: SimTimers;
  manual?: boolean;
  speed?: SimSpeed;
  paused?: boolean;
};

export class SimClock {
  readonly manual: boolean;
  private readonly timers: SimTimers;
  private readonly waiters = new Set<Waiter>();
  private readonly listeners = new Set<() => void>();
  private currentSpeed: SimSpeed;
  private isPaused: boolean;

  constructor(options: SimClockOptions = {}) {
    this.timers = options.timers ?? BROWSER_TIMERS;
    this.manual = options.manual ?? false;
    this.currentSpeed = options.speed ?? 1;
    this.isPaused = options.paused ?? false;
  }

  get speed(): SimSpeed {
    return this.currentSpeed;
  }

  get paused(): boolean {
    return this.isPaused;
  }

  /** Resolves after `ms` simulated milliseconds of running time. */
  wait(ms: number, kind: SimWaitKind = 'beat'): Promise<void> {
    return new Promise<void>((resolve) => {
      const waiter: Waiter = {
        kind,
        remaining: Math.max(0, ms),
        resolve: () => {
          this.waiters.delete(waiter);
          resolve();
          this.changed();
        },
      };
      this.waiters.add(waiter);
      this.arm(waiter);
      this.changed();
    });
  }

  pause(): void {
    if (this.isPaused) return;
    for (const waiter of this.waiters) this.disarm(waiter);
    this.isPaused = true;
    this.changed();
  }

  resume(): void {
    if (!this.isPaused) return;
    this.isPaused = false;
    for (const waiter of [...this.waiters]) this.arm(waiter);
    this.changed();
  }

  setSpeed(speed: SimSpeed): void {
    if (speed === this.currentSpeed) return;
    for (const waiter of this.waiters) this.disarm(waiter);
    this.currentSpeed = speed;
    for (const waiter of [...this.waiters]) this.arm(waiter);
    this.changed();
  }

  /** Ends the pending gaps now; true when there was one. */
  step(): boolean {
    const gaps = [...this.waiters].filter((waiter) => waiter.kind === 'gap');
    for (const waiter of gaps) {
      this.disarm(waiter);
      waiter.resolve();
    }
    return gaps.length > 0;
  }

  /** Ends every pending wait; callers check whether they were stopped. */
  release(): void {
    for (const waiter of [...this.waiters]) {
      this.disarm(waiter);
      waiter.resolve();
    }
  }

  /** How many waits of a kind are pending. */
  pending(kind?: SimWaitKind): number {
    return [...this.waiters].filter((waiter) => !kind || waiter.kind === kind)
      .length;
  }

  /** Simulated milliseconds until the next gap ends, if one is pending. */
  nextGapIn(): number | undefined {
    const now = this.timers.now();
    const left = [...this.waiters]
      .filter((waiter) => waiter.kind === 'gap')
      .map((waiter) =>
        waiter.startedAt === undefined
          ? waiter.remaining
          : Math.max(
              0,
              waiter.remaining - (now - waiter.startedAt) * this.currentSpeed
            )
      );
    return left.length ? Math.min(...left) : undefined;
  }

  /** Listens to pauses, speed changes and waits; returns the unsubscribe. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private arm(waiter: Waiter): void {
    if (this.isPaused || waiter.handle !== undefined) return;
    if (this.manual) {
      if (waiter.kind === 'beat') queueMicrotask(() => waiter.resolve());
      return;
    }
    waiter.startedAt = this.timers.now();
    waiter.handle = this.timers.set(
      () => waiter.resolve(),
      waiter.remaining / this.currentSpeed
    );
  }

  private disarm(waiter: Waiter): void {
    if (waiter.handle === undefined) return;
    this.timers.clear(waiter.handle);
    const elapsed = this.timers.now() - (waiter.startedAt ?? this.timers.now());
    waiter.remaining = Math.max(
      0,
      waiter.remaining - elapsed * this.currentSpeed
    );
    waiter.handle = undefined;
    waiter.startedAt = undefined;
  }

  private changed(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (error) {
        console.error('[demo] simulation clock listener failed', error);
      }
    }
  }
}
