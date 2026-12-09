/**
 * Runs the pilot's tasks: one at a time, a step every `PILOT_STEP_MS`. A
 * step opens or raises a Macro window through the host (the shell's engine
 * ops), reads its figure from the world, and the next step follows. The
 * person can take over: watching off stops the clock where it is (the
 * running step stays running, no window moves), and watching on goes on from
 * that step. The host owns the desk; the runner owns the order and the time.
 */
import { Telemetry } from '@macro-inc/observability';
import { createSignal } from 'solid-js';
import {
  addTask,
  arrangedOn,
  finishStep,
  newTask,
  nextQueued,
  type PilotTask,
  redoTarget,
  replaceTask,
  runningStep,
  runningTask,
  staleAll,
  startTask,
  undoTarget,
  withUndone,
} from './pilot';
import { metricOf, type Plan, type PlanStep, planOf } from './pilot-plans';
import type { PilotWorld } from './pilot-world';

/** How long each step takes before the next one. */
export const PILOT_STEP_MS = 1500;
/** How often a task that has no desk yet looks again. */
export const PILOT_READY_MS = 250;

/** What the runner asks of the desk and the world. */
export type PilotHost = {
  world: () => PilotWorld;
  /**
   * Whether the desk is there to work on (the frame has reported its
   * modules). A task waits for it before its first step; left out, always.
   */
  ready?: () => boolean;
  /** Whether the module lives in this frame (a hidden one is skipped). */
  has: (module: string) => boolean;
  /**
   * Opens or raises the module's window, snapped to `zone` where the desk
   * allows; calls `arranged` once for each arrangement it really made.
   */
  open: (module: string, zone: PlanStep['zone'], arranged: () => void) => void;
  focus: (module: string) => void;
  /** Takes `times` window arrangements back, or puts them back. */
  undo: (times: number) => void;
  redo: (times: number) => void;
};

export type PilotOptions = {
  host: PilotHost;
  watching: boolean;
  now?: () => number;
  stepMs?: number;
  /** The watching switch moved (the shell saves it). */
  onWatching?: (watching: boolean) => void;
  /** A task finished (the shell logs it). */
  onDone?: (task: PilotTask) => void;
};

export type Pilot = {
  tasks: () => readonly PilotTask[];
  watching: () => boolean;
  run: (plan: Plan) => void;
  setWatching: (watching: boolean) => void;
  undo: (id: number) => void;
  redo: (id: number) => void;
  /**
   * The person arranged windows themselves: the pilot's earlier
   * arrangements lie under theirs on the frame's one undo stack, so they can
   * no longer be taken back alone.
   */
  userArranged: () => void;
  dispose: () => void;
};

export function createPilot(options: PilotOptions): Pilot {
  const now = options.now ?? Date.now;
  const stepMs = options.stepMs ?? PILOT_STEP_MS;
  const [tasks, setTasks] = createSignal<readonly PilotTask[]>([]);
  const [watching, setWatchingSignal] = createSignal(options.watching);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let counter = 0;
  /** The running task's span: its plan, steps and how many times it was taken over. */
  let span: ReturnType<typeof Telemetry.span> | undefined;
  let takeovers = 0;

  const endSpan = (outcome: 'done' | 'dropped') => {
    if (!span) return;
    span.setAttr('pilot.takeovers', takeovers);
    span.setAttr('pilot.outcome', outcome);
    span.end();
    span = undefined;
    takeovers = 0;
  };

  const update = (id: number, change: (task: PilotTask) => PilotTask) => {
    const task = tasks().find((each) => each.id === id);
    if (task) setTasks(replaceTask(tasks(), change(task)));
  };

  /** The running step's work on the desk. */
  const perform = (task: PilotTask) => {
    const index = task.steps.findIndex((step) => step.status === 'running');
    const step = planOf(task.plan)?.steps[index];
    if (!step || !options.host.has(step.module)) return;
    if (step.kind === 'focus') {
      options.host.focus(step.module);
      return;
    }
    options.host.open(step.module, step.zone, () =>
      setTasks(arrangedOn(tasks(), task.id))
    );
  };

  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(tick, stepMs);
  };

  /** Works the running step once the desk is there, then times it. */
  const begin = (task: PilotTask) => {
    clearTimeout(timer);
    if (options.host.ready && !options.host.ready()) {
      timer = setTimeout(() => begin(task), PILOT_READY_MS);
      return;
    }
    perform(task);
    schedule();
  };

  /** The next waiting task starts, or nothing runs. */
  const startNext = () => {
    const next = nextQueued(tasks());
    if (!next) return;
    const started = startTask(next, now());
    setTasks(replaceTask(tasks(), started));
    span = Telemetry.span('lotse.pilot_task');
    span.setAttr('pilot.plan', started.plan);
    span.setAttr('pilot.steps', started.steps.length);
    begin(started);
  };

  function tick() {
    timer = undefined;
    if (!watching()) return;
    const current = runningTask(tasks());
    const step = current && runningStep(current);
    if (!current || !step) return;
    const plan = planOf(current.plan)?.steps.find(
      (each) => each.id === step.id
    );
    const count = plan ? metricOf(plan, options.host.world()) : 0;
    const advanced = finishStep(current, count);
    setTasks(replaceTask(tasks(), advanced));
    if (advanced.status === 'done') {
      endSpan('done');
      options.onDone?.(advanced);
      startNext();
      return;
    }
    perform(advanced);
    schedule();
  }

  const setWatching = (next: boolean) => {
    if (next === watching()) return;
    setWatchingSignal(next);
    options.onWatching?.(next);
    if (!next) {
      takeovers += 1;
      clearTimeout(timer);
      timer = undefined;
      return;
    }
    const current = runningTask(tasks());
    if (current) {
      // Back from the person: the step goes on where it stopped.
      begin(current);
    } else {
      startNext();
    }
  };

  return {
    tasks,
    watching,
    run: (plan) => {
      counter += 1;
      const task = newTask(counter, plan, now());
      setTasks(addTask(tasks(), task));
      // Handing the pilot a task hands it the desk.
      if (!watching()) {
        setWatching(true);
        return;
      }
      if (!runningTask(tasks())) startNext();
    },
    setWatching,
    undo: (id) => {
      const task = undoTarget(tasks());
      if (!task || task.id !== id) return;
      options.host.undo(task.arranged);
      update(id, (each) => withUndone(each, true));
    },
    redo: (id) => {
      const task = redoTarget(tasks());
      if (!task || task.id !== id) return;
      options.host.redo(task.arranged);
      update(id, (each) => withUndone(each, false));
    },
    userArranged: () => {
      const next = staleAll(tasks());
      if (next !== tasks()) setTasks(next);
    },
    dispose: () => {
      endSpan('dropped');
      clearTimeout(timer);
      timer = undefined;
    },
  };
}
