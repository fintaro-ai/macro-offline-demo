/**
 * The live editing runner: plays a scene's agent timelines against an editor
 * adapter at a human pace, while the visitor watches the real editor.
 *
 * Framework-free on purpose (state is a snapshot plus `subscribe`, timers and
 * the adapter are injected), so the state machine is tested without a page:
 *
 *   idle -> preparing -> running <-> paused -> finished
 *                  \________\________\______-> stopped | failed
 *
 * - One run at a time. `start` for the scene that is already running (same
 *   agent count) is a no-op that hands back the same run; for another scene it
 *   stops the first and starts the second.
 * - Each agent has its own timeline: parallel scenes start them together, the
 *   others one after the other. Waits are script milliseconds divided by the
 *   run's speed; pausing keeps what is left of a wait, and changing the speed
 *   rescales it.
 * - `stop` and `reset` are idempotent and cancel everything: timers, the
 *   adapter's waits (its signal aborts) and what an action still has in
 *   flight, which no longer touches the page once the run is over.
 * - The session sends no request: it only calls the adapter, which writes to
 *   the demo's own backend.
 */
import { fireAndForget } from '@core/util/fireAndForget';
import {
  atSpeed,
  createRng,
  DEFAULT_LIVE_SPEED,
  planTyping,
  type Rng,
} from './cadence';
import { agentCountFor } from './registry';
import {
  type AdapterEnv,
  type AgentColor,
  type AgentRole,
  type AgentSpec,
  type AgentTimeline,
  type EditorAdapter,
  type LiveLocale,
  type LiveScene,
  type PlanStep,
  type PresenceOverlay,
  pickText,
} from './types';

export type RunStatus =
  | 'idle'
  | 'preparing'
  | 'running'
  | 'paused'
  | 'finished'
  | 'stopped'
  | 'failed';

/** Why the run waits: the visitor pressed pause, or typed in the file. */
export type PauseReason = 'manual' | 'input';

/** Reason codes only: what failed is for the console, not for the page. */
export type FailureCode = 'adapter-missing' | 'prepare' | 'open' | 'edit';

/** What an agent's chip says. */
export type AgentActivity = 'waiting' | 'working' | 'writing' | 'done';

export type AgentState = {
  id: string;
  name: string;
  color: AgentColor;
  role: AgentRole;
  activity: AgentActivity;
  /** What the agent says it does (its last `status` step), if anything. */
  status?: string;
  /** Edits applied so far. */
  edits: number;
  /** The visitor holds this agent alone (`pauseAgent`); the others carry on. */
  held?: boolean;
};

export type SessionSnapshot = {
  /** Counts up with every start: lets a view tell one run from the next. */
  runId: number;
  status: RunStatus;
  sceneId?: string;
  agents: readonly AgentState[];
  speed: number;
  pauseReason?: PauseReason;
  failure?: FailureCode;
};

/** What a finished run leaves for a trace or a test. */
export type RunSummary = {
  runId: number;
  sceneId: string;
  outcome: 'finished' | 'stopped' | 'failed';
  edits: number;
  pauses: number;
  failure?: FailureCode;
};

export type SessionDeps = {
  loadAdapter(kind: LiveScene['kind']): Promise<EditorAdapter>;
  overlay: PresenceOverlay;
  locale(): LiveLocale;
  touch(): boolean;
  /** Calls `onInput` when the visitor edits the file; returns the unsubscribe. */
  watchInput?(onInput: () => void): () => void;
  /** Called when a run ends, however it ends. */
  onEnd?(summary: RunSummary): void;
  /** Called with a failure's cause, for the console and traces. */
  onError?(code: FailureCode, cause: unknown): void;
  speed?: number;
};

export type StartOptions = {
  /** How many agents play; the scene's own limits apply. */
  agents?: number;
  speed?: number;
};

/** One thing an agent does after waiting `scriptMs`. */
type Action = {
  scriptMs: number;
  run: () => void | Promise<void>;
};

const INITIAL: SessionSnapshot = {
  runId: 0,
  status: 'idle',
  agents: [],
  speed: DEFAULT_LIVE_SPEED,
};

/** Statuses in which a run holds the page. */
const ACTIVE: readonly RunStatus[] = ['preparing', 'running', 'paused'];

export function isActiveStatus(status: RunStatus): boolean {
  return ACTIVE.includes(status);
}

/** One agent's timeline as a timer chain that can pause, resume and change speed. */
class TimelineRunner {
  private iterator: Iterator<Action>;
  private current: Action | undefined;
  private remaining = 0;
  private scheduledAt = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private busy = false;
  private paused = true;
  private over = false;

  constructor(
    actions: Iterator<Action>,
    private speed: number,
    private readonly onDone: () => void,
    private readonly onError: (cause: unknown) => void
  ) {
    this.iterator = actions;
  }

  /** Starts, or resumes, the chain. */
  go(): void {
    this.paused = false;
    if (!this.busy && this.timer === undefined) this.schedule();
  }

  /** Holds the chain; what is left of the current wait is kept. */
  hold(): void {
    this.paused = true;
    this.settleTimer();
  }

  /** Continues at another speed: the wait that is left is rescaled. */
  setSpeed(speed: number): void {
    if (this.timer !== undefined) {
      this.settleTimer();
      this.speed = speed;
      this.schedule();
      return;
    }
    this.speed = speed;
  }

  /** Ends the chain for good; nothing in flight touches the page afterwards. */
  cancel(): void {
    this.over = true;
    this.paused = true;
    this.current = undefined;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }

  /** Clears the timer and books the script time that has passed. */
  private settleTimer(): void {
    if (this.timer === undefined) return;
    clearTimeout(this.timer);
    this.timer = undefined;
    const passed = (performance.now() - this.scheduledAt) * this.speed;
    this.remaining = Math.max(0, this.remaining - passed);
  }

  private schedule(): void {
    if (this.over || this.paused) return;
    if (!this.current) {
      const next = this.iterator.next();
      if (next.done) {
        this.over = true;
        this.onDone();
        return;
      }
      this.current = next.value;
      this.remaining = next.value.scriptMs;
    }
    this.scheduledAt = performance.now();
    this.timer = setTimeout(
      () => fireAndForget(this.fire(), 'live-edit-timeline'),
      atSpeed(this.remaining, this.speed)
    );
  }

  private async fire(): Promise<void> {
    this.timer = undefined;
    const action = this.current;
    this.current = undefined;
    if (!action || this.over) return;
    this.busy = true;
    try {
      await action.run();
    } catch (cause) {
      this.busy = false;
      this.over = true;
      this.onError(cause);
      return;
    }
    this.busy = false;
    this.schedule();
  }
}

type Run = {
  id: number;
  scene: LiveScene;
  agents: readonly AgentSpec[];
  adapter: EditorAdapter | undefined;
  env: AdapterEnv;
  abort: AbortController;
  runners: TimelineRunner[];
  unwatchInput: (() => void) | undefined;
  edits: number;
  pauses: number;
  finishedRunners: number;
  /** Agents the visitor holds one by one; a run's resume leaves them held. */
  held: Set<string>;
};

export class LiveEditSession {
  private state: SessionSnapshot = INITIAL;
  private readonly listeners = new Set<(state: SessionSnapshot) => void>();
  private run: Run | undefined;
  /** The scene last played, which `reset` restores. */
  private last: { scene: LiveScene; run: Run | undefined } | undefined;
  private starting: { key: string; promise: Promise<void> } | undefined;
  private runCounter = 0;
  private speed: number;

  constructor(private readonly deps: SessionDeps) {
    this.speed = deps.speed ?? DEFAULT_LIVE_SPEED;
    this.state = { ...INITIAL, speed: this.speed };
  }

  snapshot(): SessionSnapshot {
    return this.state;
  }

  subscribe(listener: (state: SessionSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Whether the scene is the one running or starting. */
  isPlaying(sceneId: string): boolean {
    return isActiveStatus(this.state.status) && this.state.sceneId === sceneId;
  }

  private set(patch: Partial<SessionSnapshot>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of [...this.listeners]) listener(this.state);
  }

  private setAgent(id: string, patch: Partial<AgentState>): void {
    this.set({
      agents: this.state.agents.map((agent) =>
        agent.id === id ? { ...agent, ...patch } : agent
      ),
    });
  }

  /**
   * Starts a scene: prepares its file (restoring the seed), opens it in the
   * app and plays the agents. Resolves once the run is going, or has failed.
   * The same scene with the same agents while it plays is the same run.
   */
  start(scene: LiveScene, options: StartOptions = {}): Promise<void> {
    const count = agentCountFor(scene, options.agents);
    const key = `${scene.id}:${count}`;
    if (this.starting?.key === key && this.state.status === 'preparing') {
      return this.starting.promise;
    }
    if (isActiveStatus(this.state.status)) {
      if (
        this.state.sceneId === scene.id &&
        this.state.agents.length === count
      ) {
        return Promise.resolve();
      }
    }
    const promise = (async () => {
      try {
        this.stop();
        await this.begin(scene, count, options.speed);
      } finally {
        if (this.starting?.key === key) this.starting = undefined;
      }
    })();
    this.starting = { key, promise };
    return promise;
  }

  private envFor(abort: AbortController): AdapterEnv {
    return {
      locale: this.deps.locale(),
      touch: this.deps.touch(),
      signal: abort.signal,
      overlay: this.deps.overlay,
    };
  }

  private async begin(
    scene: LiveScene,
    count: number,
    speed: number | undefined
  ): Promise<void> {
    if (speed !== undefined) this.speed = speed;
    const agents = scene.agents.slice(0, count);
    const abort = new AbortController();
    const run: Run = {
      id: ++this.runCounter,
      scene,
      agents,
      adapter: undefined,
      env: this.envFor(abort),
      abort,
      runners: [],
      unwatchInput: undefined,
      edits: 0,
      pauses: 0,
      finishedRunners: 0,
      held: new Set(),
    };
    this.run = run;
    this.last = { scene, run };
    this.state = {
      runId: run.id,
      status: 'preparing',
      sceneId: scene.id,
      speed: this.speed,
      agents: agents.map((agent) => ({
        id: agent.id,
        name: agent.name,
        color: agent.color,
        role: agent.role,
        activity: 'waiting',
        edits: 0,
      })),
    };
    for (const listener of [...this.listeners]) listener(this.state);

    const current = () => this.run === run && !abort.signal.aborted;
    let adapter: EditorAdapter;
    try {
      adapter = await this.deps.loadAdapter(scene.kind);
    } catch (cause) {
      if (current()) this.fail(run, 'adapter-missing', cause);
      return;
    }
    if (!current()) return;
    run.adapter = adapter;

    try {
      await adapter.prepare(scene.file, run.env);
    } catch (cause) {
      if (current()) this.fail(run, 'prepare', cause);
      return;
    }
    if (!current()) return;
    try {
      await adapter.open(scene.file, run.env);
    } catch (cause) {
      if (current()) this.fail(run, 'open', cause);
      return;
    }
    if (!current()) return;

    run.unwatchInput = this.deps.watchInput?.(() => {
      if (this.run === run) this.pause('input');
    });
    this.set({ status: 'running' });
    this.launch(run);
  }

  /** Builds one runner per agent and starts them: together, or one after the other. */
  private launch(run: Run): void {
    const { scene } = run;
    const timelines = run.agents.map((agent) => ({
      agent,
      timeline: scene.timelines.find((each) => each.agent === agent.id),
    }));
    const runners = timelines.map(({ agent, timeline }, index) => {
      const actions = this.actionsFor(run, agent, timeline);
      return new TimelineRunner(
        actions,
        this.speed,
        () => this.runnerDone(run, index),
        (cause) => this.fail(run, 'edit', cause)
      );
    });
    run.runners = runners;
    if (runners.length === 0) {
      this.finish(run);
      return;
    }
    if (scene.parallel) {
      for (const runner of runners) runner.go();
    } else {
      runners[0]?.go();
    }
  }

  private runnerDone(run: Run, index: number): void {
    if (this.run !== run) return;
    run.finishedRunners += 1;
    this.setAgent(run.agents[index]?.id ?? '', {
      activity: 'done',
      status: undefined,
    });
    this.deps.overlay.place(run.agents[index]?.id ?? '', undefined);
    if (run.finishedRunners >= run.runners.length) {
      this.finish(run);
      return;
    }
    // One after the other: the next agent's turn (the run is not paused here).
    const next = run.agents[index + 1];
    if (!run.scene.parallel && next && !run.held.has(next.id)) {
      run.runners[index + 1]?.go();
    }
  }

  /** The actions of one agent's timeline, made one at a time. */
  private *actionsFor(
    run: Run,
    agent: AgentSpec,
    timeline: AgentTimeline | undefined
  ): Generator<Action> {
    if (!timeline) return;
    const rng = createRng(`${run.scene.id}:${agent.id}:${run.id}`);
    if (timeline.startDelayMs) {
      yield { scriptMs: timeline.startDelayMs, run: () => undefined };
    }
    for (const step of timeline.steps) {
      yield* this.expand(run, agent, step, rng);
    }
  }

  private *expand(
    run: Run,
    agent: AgentSpec,
    step: PlanStep,
    rng: Rng
  ): Generator<Action> {
    const { adapter, env } = run;
    if (!adapter) return;
    const edit = async (op: Parameters<EditorAdapter['apply']>[0]) => {
      await adapter.apply(op, agent, env);
      if (this.run !== run) return;
      run.edits += 1;
      this.setAgent(agent.id, {
        edits:
          (this.state.agents.find((a) => a.id === agent.id)?.edits ?? 0) + 1,
      });
    };

    switch (step.kind) {
      case 'wait':
        yield {
          scriptMs: step.ms,
          run: () => this.setAgent(agent.id, { activity: 'waiting' }),
        };
        return;
      case 'status':
        yield {
          scriptMs: 0,
          run: () =>
            this.setAgent(agent.id, {
              activity: 'working',
              status: pickText(step.text, env.locale),
            }),
        };
        return;
      case 'move':
        yield {
          scriptMs: 0,
          run: () => adapter.presence(agent, step.position, env),
        };
        return;
      case 'op':
        yield {
          scriptMs: 0,
          run: async () => {
            this.setAgent(agent.id, { activity: 'working' });
            await this.guarded(run, () => edit(step.op));
          },
        };
        return;
      case 'type': {
        const ticks = planTyping(pickText(step.text, env.locale), {
          rng,
          pace: step.pace,
          slips: step.slips,
        });
        let first = true;
        for (const tick of ticks) {
          yield {
            scriptMs: tick.delayMs,
            run: async () => {
              if (first) {
                first = false;
                this.setAgent(agent.id, { activity: 'writing' });
              }
              await this.guarded(run, async () => {
                if (tick.remove) {
                  await edit({
                    kind: 'delete',
                    target: step.target,
                    count: tick.remove,
                  });
                }
                if (tick.insert) {
                  await edit({
                    kind: 'insert',
                    target: step.target,
                    text: tick.insert,
                  });
                }
              });
            },
          };
        }
        yield {
          scriptMs: 0,
          run: () => this.setAgent(agent.id, { activity: 'working' }),
        };
        return;
      }
    }
  }

  /** Runs an adapter call; a failure ends the run, a call after the run's end does nothing. */
  private async guarded(run: Run, work: () => Promise<void>): Promise<void> {
    if (this.run !== run) return;
    try {
      await work();
    } catch (cause) {
      if (this.run === run) this.fail(run, 'edit', cause);
    }
  }

  private finish(run: Run): void {
    if (this.run !== run) return;
    this.teardown(run);
    this.set({ status: 'finished', pauseReason: undefined });
    this.report(run, 'finished');
    this.afterFinish(run);
  }

  private fail(run: Run, code: FailureCode, cause: unknown): void {
    if (this.run !== run) return;
    this.deps.onError?.(code, cause);
    this.teardown(run);
    this.set({ status: 'failed', failure: code, pauseReason: undefined });
    this.report(run, 'failed', code);
    this.afterFinish(run);
  }

  /** Cancels timers and watchers and clears the cursors; the run is over. */
  private teardown(run: Run): void {
    run.abort.abort();
    for (const runner of run.runners) runner.cancel();
    run.unwatchInput?.();
    run.unwatchInput = undefined;
    for (const agent of run.agents)
      this.deps.overlay.place(agent.id, undefined);
    this.run = undefined;
  }

  /** Lets the adapter drop what it holds; its failure changes nothing. */
  private afterFinish(run: Run): void {
    const { adapter, scene, env } = run;
    if (!adapter) return;
    try {
      const result = adapter.finish(scene.file, {
        ...env,
        signal: new AbortController().signal,
      });
      if (result) result.catch((cause) => this.deps.onError?.('edit', cause));
    } catch (cause) {
      this.deps.onError?.('edit', cause);
    }
  }

  private report(
    run: Run,
    outcome: RunSummary['outcome'],
    failure?: FailureCode
  ): void {
    this.deps.onEnd?.({
      runId: run.id,
      sceneId: run.scene.id,
      outcome,
      edits: run.edits,
      pauses: run.pauses,
      failure,
    });
  }

  /** Holds the run where it is; a second call keeps the first reason. */
  pause(reason: PauseReason = 'manual'): void {
    const run = this.run;
    if (!run || this.state.status !== 'running') return;
    run.pauses += 1;
    for (const runner of run.runners) runner.hold();
    this.set({ status: 'paused', pauseReason: reason });
  }

  /** Continues a paused run. */
  resume(): void {
    const run = this.run;
    if (!run || this.state.status !== 'paused') return;
    this.set({ status: 'running', pauseReason: undefined });
    if (run.scene.parallel) {
      run.runners.forEach((runner, index) => {
        if (!run.held.has(run.agents[index]?.id ?? '')) runner.go();
      });
      return;
    }
    // One after the other: only the agent whose turn it is.
    const turn = run.agents[run.finishedRunners]?.id ?? '';
    if (!run.held.has(turn)) run.runners[run.finishedRunners]?.go();
  }

  /**
   * Holds one agent where it is while the others carry on (the agent team's
   * board). The run's own pause and resume leave it held. Ignored for an agent
   * that is done, unknown, or already held.
   */
  pauseAgent(id: string): void {
    const run = this.run;
    if (!run || !isActiveStatus(this.state.status)) return;
    const index = run.agents.findIndex((agent) => agent.id === id);
    const state = this.state.agents[index];
    if (index < 0 || !state || state.activity === 'done') return;
    if (run.held.has(id)) return;
    run.held.add(id);
    run.pauses += 1;
    run.runners[index]?.hold();
    this.setAgent(id, { held: true });
  }

  /** Lets a held agent carry on (at once while the run plays, with the run's resume when it is paused). */
  resumeAgent(id: string): void {
    const run = this.run;
    if (!run || !run.held.delete(id)) return;
    this.setAgent(id, { held: false });
    if (this.state.status !== 'running') return;
    const index = run.agents.findIndex((agent) => agent.id === id);
    // One after the other, an agent whose turn has not come waits for it.
    if (run.scene.parallel || index === run.finishedRunners) {
      run.runners[index]?.go();
    }
  }

  /** Changes the speed, for the rest of this run and the next ones. */
  setSpeed(speed: number): void {
    if (!(speed > 0) || speed === this.speed) return;
    this.speed = speed;
    this.run?.runners.forEach((runner) => runner.setSpeed(speed));
    this.set({ speed });
  }

  /** Ends the run where it is: idempotent, and the page keeps what was written. */
  stop(): void {
    const run = this.run;
    if (!run) return;
    this.teardown(run);
    this.set({ status: 'stopped', pauseReason: undefined });
    this.report(run, 'stopped');
    this.afterFinish(run);
  }

  /**
   * Stops and restores the scene's file to its seed, so the next run starts
   * from the same place. Idempotent; the session is idle afterwards.
   */
  async reset(): Promise<void> {
    this.stop();
    const last = this.last;
    if (!last) {
      this.set({
        status: 'idle',
        agents: [],
        sceneId: undefined,
        failure: undefined,
      });
      return;
    }
    const { scene } = last;
    const abort = new AbortController();
    try {
      const adapter =
        last.run?.adapter ?? (await this.deps.loadAdapter(scene.kind));
      await adapter.reset(scene.file, this.envFor(abort));
    } catch (cause) {
      this.deps.onError?.('prepare', cause);
    }
    // A new run may have started while the file was being restored.
    if (this.run) return;
    this.set({
      status: 'idle',
      agents: [],
      sceneId: undefined,
      failure: undefined,
    });
  }

  /** Stops, resets and plays the scene again. */
  async restart(): Promise<void> {
    const last = this.last;
    if (!last) return;
    const count = this.state.agents.length || last.scene.agents.length;
    await this.reset();
    await this.start(last.scene, { agents: count });
  }

  /** Closes a finished, stopped or failed run: the session is idle again. */
  dismiss(): void {
    if (isActiveStatus(this.state.status)) return;
    this.set({
      status: 'idle',
      agents: [],
      sceneId: undefined,
      failure: undefined,
      pauseReason: undefined,
    });
  }

  /** Ends everything and forgets listeners; for teardown. */
  dispose(): void {
    this.stop();
    this.listeners.clear();
  }
}
