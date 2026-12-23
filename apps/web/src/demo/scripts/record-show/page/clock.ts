/**
 * The page's time while a show is filmed: its timers, intervals, animation
 * frames and idle work. Until `freeze` everything runs on the browser's own
 * clock; from then on time stands still, and `advance` moves it to the next
 * frame of the film, however long the browser takes to draw it.
 */

export type NativeTime = {
  /** Milliseconds, as `performance.now()`. */
  now: () => number;
  setTimeout: (run: () => void, ms: number) => number;
  clearTimeout: (handle: number) => void;
  requestFrame: (run: (at: number) => void) => number;
  cancelFrame: (handle: number) => void;
  /** A task of its own: every promise and message before it has had its turn. */
  hop: () => Promise<void>;
  report: (error: unknown) => void;
};

export type TimerSpec = {
  run: () => void;
  delay: number;
  /** An interval: due again after `delay`. */
  repeat?: boolean;
  /** False once the window that set it is gone. */
  alive?: () => boolean;
};

type Timer = TimerSpec & {
  due: number;
  /** How many timers set each other up to this one. */
  depth: number;
  native: number | undefined;
};

type Frame = { run: (at: number) => void; native: number | undefined };

/** The HTML standard: timers this deep in a chain wait at least so long. */
const DEEP_CHAIN = 5;
const DEEP_CHAIN_MS = 4;
/** Timers that keep setting each other end the frame after this many. */
const MOST_TIMERS_PER_FRAME = 5000;

export class ShowClock {
  private readonly timers = new Map<number, Timer>();
  private readonly frames = new Map<number, Frame>();
  private lastId = 0;
  /** The depth of the timer that runs right now. */
  private depth = 0;
  /** Undefined while the browser's own clock runs. */
  private stopped: number | undefined;

  constructor(private readonly native: NativeTime) {}

  get frozen(): boolean {
    return this.stopped !== undefined;
  }

  now(): number {
    return this.stopped ?? this.native.now();
  }

  setTimer(spec: TimerSpec): number {
    const wanted = Number.isFinite(spec.delay) ? Math.max(spec.delay, 0) : 0;
    const delay =
      this.depth >= DEEP_CHAIN ? Math.max(wanted, DEEP_CHAIN_MS) : wanted;
    this.lastId += 1;
    const id = this.lastId;
    this.timers.set(id, {
      ...spec,
      delay,
      due: this.now() + delay,
      depth: this.depth + 1,
      native: undefined,
    });
    this.arm(id);
    return id;
  }

  clearTimer(id: number): void {
    const timer = this.timers.get(id);
    if (timer?.native !== undefined) this.native.clearTimeout(timer.native);
    this.timers.delete(id);
  }

  requestFrame(run: (at: number) => void): number {
    this.lastId += 1;
    const id = this.lastId;
    const frame: Frame = { run, native: undefined };
    this.frames.set(id, frame);
    if (!this.frozen) {
      frame.native = this.native.requestFrame((at) => {
        this.frames.delete(id);
        run(at);
      });
    }
    return id;
  }

  cancelFrame(id: number): void {
    const frame = this.frames.get(id);
    if (frame?.native !== undefined) this.native.cancelFrame(frame.native);
    this.frames.delete(id);
  }

  /** Time stands still from here; what was waiting keeps its due time. */
  freeze(): number {
    if (this.stopped !== undefined) return this.stopped;
    this.stopped = Math.ceil(this.native.now());
    for (const timer of this.timers.values()) {
      if (timer.native !== undefined) this.native.clearTimeout(timer.native);
      timer.native = undefined;
    }
    for (const frame of this.frames.values()) {
      if (frame.native !== undefined) this.native.cancelFrame(frame.native);
      frame.native = undefined;
    }
    return this.stopped;
  }

  /**
   * Moves time to `to`: the timers due on the way run in order, each at its
   * own time, then the animation frames, then what those left for right away.
   * `settle` waits for work the browser does outside this clock.
   */
  async advance(to: number, settle: () => Promise<void>): Promise<void> {
    await this.runTimers(to);
    this.stopped = to;

    // Frames asked for from here on belong to the next frame of the film.
    for (const [id, frame] of [...this.frames]) {
      if (!this.frames.delete(id)) continue;
      this.call(() => frame.run(to));
      await this.native.hop();
    }
    await settle();
    while (this.hasDue(to)) {
      await this.runTimers(to);
      await settle();
    }
  }

  private hasDue(to: number): boolean {
    return [...this.timers.values()].some((timer) => timer.due <= to);
  }

  private next(to: number): [number, Timer] | undefined {
    let first: [number, Timer] | undefined;
    // Ids grow, so of two timers due together the older one comes first.
    for (const [id, timer] of this.timers) {
      if (timer.due > to) continue;
      const earlier =
        !first ||
        timer.due < first[1].due ||
        (timer.due === first[1].due && id < first[0]);
      if (earlier) first = [id, timer];
    }
    return first;
  }

  private async runTimers(to: number): Promise<void> {
    for (let count = 0; count < MOST_TIMERS_PER_FRAME; count += 1) {
      const next = this.next(to);
      if (!next) return;
      const [id, timer] = next;
      this.stopped = Math.max(this.now(), timer.due);
      this.fire(id, timer);
      await this.native.hop();
      this.depth = 0;
    }
    throw new Error(`more than ${MOST_TIMERS_PER_FRAME} timers in one frame`);
  }

  private arm(id: number): void {
    const timer = this.timers.get(id);
    if (!timer || this.frozen) return;
    timer.native = this.native.setTimeout(
      () => {
        this.fire(id, timer);
        this.depth = 0;
      },
      Math.max(timer.due - this.native.now(), 0)
    );
  }

  private fire(id: number, timer: Timer): void {
    timer.native = undefined;
    if (timer.alive?.() === false) {
      this.timers.delete(id);
      return;
    }
    if (timer.repeat) {
      timer.depth += 1;
      const least = timer.depth > DEEP_CHAIN ? DEEP_CHAIN_MS : 1;
      timer.due = this.now() + Math.max(timer.delay, least);
      this.arm(id);
    } else {
      this.timers.delete(id);
    }
    this.depth = timer.depth;
    this.call(timer.run);
  }

  /** As in a browser, one failing callback does not stop the others. */
  private call(run: () => void): void {
    try {
      run();
    } catch (error) {
      this.native.report(error);
    }
  }
}
