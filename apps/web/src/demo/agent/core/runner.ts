/**
 * Runs a script step by step against a driver: the state machine behind the
 * live agent's controls (pause, resume, next, previous, speed, stop) and
 * behind every step's timeout and recovery. Pure: the driver does the DOM
 * work (`runtime/driver.ts`); tests pass a fake one.
 */
import type { AgentScript, AgentStep, StepKind } from './script';

export type RunStatus =
  | 'idle'
  | 'running'
  /** The visitor pressed pause. */
  | 'paused'
  /** The visitor used the mouse or keyboard: the agent waits for them. */
  | 'takeover'
  | 'done'
  | 'failed'
  | 'stopped';

export type StepOutcome = {
  scene: number;
  step: number;
  kind: StepKind;
  label: string;
  /** `not-needed`: the step's `when` said no. */
  status: 'ok' | 'skipped' | 'failed' | 'not-needed';
  attempts: number;
  ms: number;
  detail?: string;
};

export type RunSnapshot = {
  status: RunStatus;
  scriptId: string;
  sceneIndex: number;
  sceneCount: number;
  stepIndex: number;
  stepCount: number;
  speed: number;
  outcomes: readonly StepOutcome[];
  /** Why the run failed, for the visitor. */
  error?: string;
};

export type RunResult = {
  status: 'done' | 'failed' | 'stopped';
  outcomes: readonly StepOutcome[];
  error?: string;
};

/** What a step gets from the runner while it is performed. */
export type StepEnv = {
  /** Aborted when the step timed out, the run stopped or jumped elsewhere. */
  signal: AbortSignal;
  speed: () => number;
  /** Skipping ahead: no animation, no narration hold. */
  instant: () => boolean;
  /** Waits `ms` of script time: shorter at higher speed, held while paused. */
  sleep: (ms: number) => Promise<void>;
  /**
   * Waits `ms` as a step's limit counts them: real time, held while paused.
   * Returns early once `cancel` aborts.
   */
  elapse: (ms: number, cancel: AbortSignal) => Promise<void>;
};

export type AgentDriver = {
  /** Performs the step; rejects with the reason when it cannot. */
  perform: (step: AgentStep, env: StepEnv) => Promise<void>;
  /** Whether the step's `when` lets it run now. */
  applies: (step: AgentStep) => boolean;
  /** Closes what a half-finished scene left open, before a scene (re)starts. */
  settle: (env: StepEnv) => Promise<void>;
  /** Tells the visitor that a step was skipped. */
  noteSkipped: (label: string) => void;
};

/** A step that could not be done; `message` says what was expected. */
export class AgentStepError extends Error {
  override name = 'AgentStepError';
}

export type RunnerOptions = {
  speed?: number;
  onChange?: (snapshot: RunSnapshot) => void;
};

const DEFAULT_RETRIES = 1;

/** How long an aborted step gets to say why it could not finish. */
const ABORT_GRACE_MS = 100;

const TIMED_OUT = Symbol('timed out');

/** The bubble stays long enough to read: a base plus time per word. */
export function sayHoldMs(text: string): number {
  const words = text.trim().split(/\s+/).length;
  return Math.min(1200 + words * 240, 9000);
}

/** How long a step may take at `speed`, unless the step says so itself. */
export function stepTimeoutMs(step: AgentStep, speed: number): number {
  if (step.timeoutMs !== undefined) return step.timeoutMs;
  const scaled = (ms: number) => ms / Math.max(speed, 0.1);

  if (step.kind === 'say') {
    return scaled(step.holdMs ?? sayHoldMs(step.text)) + 5000;
  }
  if (step.kind === 'pause') return scaled(step.ms) + 5000;
  if (step.kind === 'type') {
    const text = typeof step.text === 'string' ? step.text : '';
    return 12_000 + scaled(Math.max(text.length, 40) * 160);
  }
  if (step.kind === 'navigate') return 15_000;
  if (step.kind === 'call') return 30_000;
  if (step.kind === 'press' || step.kind === 'assert') return 6000;
  return 12_000;
}

export function stepLabel(step: AgentStep): string {
  if (step.label) return step.label;
  if (step.kind === 'navigate') return `navigate ${step.route}`;
  if (step.kind === 'say') return `say "${step.text.slice(0, 48)}"`;
  if (step.kind === 'press') return `press ${step.key}`;
  if (step.kind === 'pause') return `pause ${step.ms} ms`;
  if (step.kind === 'assert') return `assert ${step.message}`;
  return step.kind;
}

type Deferred = { promise: Promise<void>; resolve: () => void };

function deferred(): Deferred {
  let resolve = () => {};
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** Thrown inside the run loop when the controls redirect it. */
class Redirected extends Error {
  constructor(readonly to: 'stop' | 'jump') {
    super(to);
  }
}

/** Marks a promise as watched; its rejection is handled where it is raced. */
function ignoreRejection(promise: Promise<unknown>): void {
  promise.catch(() => undefined);
}

/** What a promise rejected with, or undefined when it resolved. */
async function failureOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
    return undefined;
  } catch (error) {
    return error;
  }
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class ScriptRunner {
  private status: RunStatus = 'idle';
  private sceneIndex = 0;
  private stepIndex = 0;
  private speed: number;
  private readonly outcomes: StepOutcome[] = [];
  private error: string | undefined;

  /** Scene the controls asked for; the loop goes there at its next check. */
  private jumpTo: number | undefined;
  private stopRequested = false;
  /** Skipping ahead to the end of the current scene. */
  private fastForward = false;
  /** A "next" pressed while paused: pause again where the next scene starts. */
  private pauseAtSceneStart = false;
  /** The visitor took over during this scene; a failing step restarts it once. */
  private disturbed = false;
  private restartedAfterTakeover = false;

  /** Resolved whenever pause, speed, jump or stop change what waiting means. */
  private changed = deferred();
  private stepAbort: AbortController | undefined;
  private finished: Promise<RunResult> | undefined;

  constructor(
    private readonly script: AgentScript,
    private readonly driver: AgentDriver,
    private readonly options: RunnerOptions = {}
  ) {
    this.speed = options.speed ?? 1;
  }

  snapshot(): RunSnapshot {
    return {
      status: this.status,
      scriptId: this.script.id,
      sceneIndex: Math.min(this.sceneIndex, this.script.scenes.length - 1),
      sceneCount: this.script.scenes.length,
      stepIndex: this.stepIndex,
      stepCount: this.script.scenes[this.sceneIndex]?.steps.length ?? 0,
      speed: this.speed,
      outcomes: [...this.outcomes],
      error: this.error,
    };
  }

  /** Runs the script to its end; resolves with what happened, never rejects. */
  start(): Promise<RunResult> {
    this.finished ??= this.run();
    return this.finished;
  }

  pause(reason: 'paused' | 'takeover' = 'paused'): void {
    if (this.status !== 'running') return;
    if (reason === 'takeover') this.disturbed = true;
    this.setStatus(reason);
    this.signalChange();
  }

  resume(): void {
    if (this.status !== 'paused' && this.status !== 'takeover') return;
    this.setStatus('running');
    this.signalChange();
  }

  /** Finishes the current scene at once and goes on with the next one. */
  next(): void {
    if (!this.active()) return;
    if (this.status !== 'running') {
      this.pauseAtSceneStart = true;
      this.setStatus('running');
    }
    this.fastForward = true;
    this.signalChange();
  }

  /** Restarts the current scene, or the one before when it has just begun. */
  previous(): void {
    if (!this.active()) return;
    const justBegun = this.stepIndex <= 1;
    const target = justBegun ? this.sceneIndex - 1 : this.sceneIndex;
    this.goToScene(Math.max(target, 0));
  }

  goToScene(index: number): void {
    if (!this.active()) return;
    if (index < 0 || index >= this.script.scenes.length) return;
    this.jumpTo = index;
    this.fastForward = false;
    this.stepAbort?.abort();
    this.signalChange();
    this.notify();
  }

  setSpeed(speed: number): void {
    if (!(speed > 0)) return;
    this.speed = speed;
    this.signalChange();
    this.notify();
  }

  stop(): void {
    if (!this.active()) return;
    this.stopRequested = true;
    this.stepAbort?.abort();
    this.signalChange();
  }

  private active(): boolean {
    return (
      this.status === 'running' ||
      this.status === 'paused' ||
      this.status === 'takeover'
    );
  }

  private setStatus(status: RunStatus): void {
    this.status = status;
    this.notify();
  }

  private notify(): void {
    this.options.onChange?.(this.snapshot());
  }

  private signalChange(): void {
    const previous = this.changed;
    this.changed = deferred();
    previous.resolve();
  }

  /** Returns when the run may go on; throws when it was redirected. */
  private async gate(): Promise<void> {
    while (true) {
      if (this.stopRequested) throw new Redirected('stop');
      if (this.jumpTo !== undefined) throw new Redirected('jump');
      if (this.status === 'running') return;
      await this.changed.promise;
    }
  }

  /**
   * Waits `ms`, held while paused. Script time (`scaled`) passes faster at a
   * higher speed and not at all while skipping ahead; a timeout does not.
   * Returns early once `cancel` aborts (the step it timed is over).
   */
  private async wait(
    ms: number,
    scaled: boolean,
    cancel?: AbortSignal
  ): Promise<void> {
    let remaining = ms;
    const cancelled = new Promise<void>((resolve) => {
      cancel?.addEventListener('abort', () => resolve(), { once: true });
    });

    while (remaining > 0) {
      if (cancel?.aborted) return;
      await this.gate();
      if (scaled && this.fastForward) return;

      const rate = scaled ? this.speed : 1;
      const started = Date.now();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const elapsed = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, remaining / rate);
      });

      await Promise.race([elapsed, this.changed.promise, cancelled]);
      clearTimeout(timer);
      remaining -= (Date.now() - started) * rate;
    }
    if (cancel?.aborted) return;
    await this.gate();
  }

  private env(signal: AbortSignal): StepEnv {
    return {
      signal,
      speed: () => this.speed,
      instant: () => this.fastForward,
      sleep: async (ms) => {
        await this.wait(ms, true, signal);
        if (signal.aborted) throw new DOMException('aborted', 'AbortError');
      },
      elapse: (ms, cancel) => this.wait(ms, false, cancel),
    };
  }

  /** One attempt at a step, bounded by its timeout. */
  private async attempt(step: AgentStep): Promise<void> {
    const controller = new AbortController();
    this.stepAbort = controller;
    const limit = stepTimeoutMs(step, this.speed);

    const work = this.driver.perform(step, this.env(controller.signal));
    const clock = new AbortController();
    const timeout = this.expire(limit, clock.signal);
    // Whichever loses the race still settles; that is not an error here.
    ignoreRejection(work);
    ignoreRejection(timeout);

    try {
      const winner = await Promise.race([work, timeout]);
      if (winner !== TIMED_OUT) return;

      // Out of time: the aborted step says what it was waiting for, if it
      // answers promptly; a step that ignores the abort is left behind.
      controller.abort();
      const reason = await Promise.race([
        failureOf(work),
        new Promise<undefined>((resolve) => {
          setTimeout(resolve, ABORT_GRACE_MS);
        }),
      ]);
      const waited = `after ${Math.round(limit / 1000)} s`;
      if (reason instanceof AgentStepError) {
        throw new AgentStepError(`${reason.message} (${waited})`);
      }
      throw new AgentStepError(`timed out ${waited}`);
    } catch (error) {
      // An abort the controls caused is a redirect, not the step's failure.
      if (!(error instanceof AgentStepError)) await this.gate();
      throw error;
    } finally {
      clock.abort();
      controller.abort();
      this.stepAbort = undefined;
    }
  }

  private async expire(
    limit: number,
    cancel: AbortSignal
  ): Promise<typeof TIMED_OUT> {
    await this.wait(limit, false, cancel);
    return TIMED_OUT;
  }

  private record(
    step: AgentStep,
    status: StepOutcome['status'],
    attempts: number,
    started: number,
    detail?: string
  ): void {
    this.outcomes.push({
      scene: this.sceneIndex,
      step: this.stepIndex,
      kind: step.kind,
      label: stepLabel(step),
      status,
      attempts,
      ms: Date.now() - started,
      detail,
    });
  }

  /** Performs one step with its retries; returns false when it failed. */
  private async runStep(step: AgentStep): Promise<boolean> {
    const started = Date.now();
    if (step.when && !this.driver.applies(step)) {
      this.record(step, 'not-needed', 0, started);
      return true;
    }

    const attempts = 1 + (step.retries ?? DEFAULT_RETRIES);
    let failure = '';

    for (let attempt = 1; attempt <= attempts; attempt++) {
      await this.gate();
      try {
        await this.attempt(step);
        this.record(step, 'ok', attempt, started);
        return true;
      } catch (error) {
        if (error instanceof Redirected) throw error;
        failure = describeError(error);
      }
    }

    if (step.onFail === 'skip') {
      this.record(step, 'skipped', attempts, started, failure);
      this.driver.noteSkipped(stepLabel(step));
      return true;
    }
    this.record(step, 'failed', attempts, started, failure);
    this.error = `${stepLabel(step)}: ${failure}`;
    return false;
  }

  /** Runs the current scene from `stepIndex`; returns false when a step failed. */
  private async runScene(): Promise<boolean> {
    const current = this.script.scenes[this.sceneIndex];
    if (!current) return true;

    while (this.stepIndex < current.steps.length) {
      const step = current.steps[this.stepIndex];
      if (!step) break;
      this.notify();

      const done = await this.runStep(step);
      if (!done) {
        // The visitor changed the screen under the scene: start it over once.
        if (this.disturbed && !this.restartedAfterTakeover) {
          this.restartedAfterTakeover = true;
          this.error = undefined;
          this.jumpTo = this.sceneIndex;
          throw new Redirected('jump');
        }
        return false;
      }
      this.stepIndex += 1;
    }
    return true;
  }

  private async settle(): Promise<void> {
    const controller = new AbortController();
    try {
      await this.driver.settle(this.env(controller.signal));
    } catch (error) {
      if (error instanceof Redirected) throw error;
      // A screen that will not settle shows in the scene's first step.
    }
  }

  private async run(): Promise<RunResult> {
    this.setStatus('running');
    let result: RunResult['status'] = 'done';

    // A run starts from a screen in order: one stopped half-way before it
    // may have left a dialog, a menu or a sheet open.
    try {
      await this.settle();
    } catch {
      // Stopped or redirected while settling: the loop's first step sees it.
    }

    while (this.sceneIndex < this.script.scenes.length) {
      try {
        const completed = await this.runScene();
        if (!completed) {
          result = 'failed';
          break;
        }

        this.sceneIndex += 1;
        this.stepIndex = 0;
        this.fastForward = false;
        this.disturbed = false;
        this.restartedAfterTakeover = false;

        const more = this.sceneIndex < this.script.scenes.length;
        if (this.pauseAtSceneStart && more) {
          this.pauseAtSceneStart = false;
          this.setStatus('paused');
        }
      } catch (error) {
        if (!(error instanceof Redirected)) throw error;
        if (this.stopRequested) {
          result = 'stopped';
          break;
        }

        // A jump: put the screen in order, then start the scene asked for.
        const target = this.jumpTo ?? this.sceneIndex;
        this.jumpTo = undefined;
        this.sceneIndex = target;
        this.stepIndex = 0;
        this.disturbed = false;
        this.notify();
        try {
          await this.settle();
        } catch {
          // Redirected again while settling: the loop's next check sees it.
        }
      }
    }

    this.setStatus(result);
    return { status: result, outcomes: [...this.outcomes], error: this.error };
  }
}
