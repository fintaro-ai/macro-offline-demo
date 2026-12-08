/**
 * The pilot's task list as pure data: a task is a plan with each step queued,
 * running or done, and one task runs at a time while the rest wait their
 * turn. The runner (`pilot-runner.ts`) moves it on a timer; the panel and the
 * timeline draw it. Nothing here keeps time or touches the desk.
 */
import type { Plan, PlanId } from './pilot-plans';

export type StepStatus = 'queued' | 'running' | 'done';
export type TaskStatus = 'queued' | 'running' | 'done';

export type TaskStep = {
  id: string;
  status: StepStatus;
  /** The figure the step reported once done. */
  count: number;
};

export type PilotTask = {
  id: number;
  plan: PlanId;
  status: TaskStatus;
  steps: TaskStep[];
  /** When it began (epoch ms), for the timeline. */
  startedAt: number;
  /** The window arrangements it made, which undo can take back. */
  arranged: number;
  /** Whether those arrangements are taken back now. */
  undone: boolean;
};

/** How many tasks the list keeps, newest first. */
export const TASK_LIMIT = 8;

/** A task of `plan`, every step queued; it starts when it is first in line. */
export function newTask(id: number, plan: Plan, at: number): PilotTask {
  return {
    id,
    plan: plan.id,
    status: 'queued',
    steps: plan.steps.map((step) => ({
      id: step.id,
      status: 'queued',
      count: 0,
    })),
    startedAt: at,
    arranged: 0,
    undone: false,
  };
}

/** The task starts: it and its first step run. */
export function startTask(task: PilotTask, at: number): PilotTask {
  const [first, ...rest] = task.steps;
  if (!first) return { ...task, status: 'done', startedAt: at };
  return {
    ...task,
    status: 'running',
    startedAt: at,
    steps: [{ ...first, status: 'running' }, ...rest],
  };
}

/** The step running now, if the task has one. */
export function runningStep(task: PilotTask): TaskStep | undefined {
  return task.steps.find((step) => step.status === 'running');
}

/**
 * The running step is done and reports `count`; the next one runs, or the
 * task is done when none is left.
 */
export function finishStep(task: PilotTask, count: number): PilotTask {
  const index = task.steps.findIndex((step) => step.status === 'running');
  if (index < 0) return task;
  const steps = task.steps.map((step, at): TaskStep => {
    if (at === index) return { ...step, status: 'done', count };
    if (at === index + 1) return { ...step, status: 'running' };
    return step;
  });
  const last = index === task.steps.length - 1;
  return { ...task, steps, status: last ? 'done' : 'running' };
}

/**
 * A new task joins the list, newest first. Only finished tasks fall off the
 * end, so a task still queued or running is never dropped.
 */
export function addTask(
  tasks: readonly PilotTask[],
  task: PilotTask
): PilotTask[] {
  let finished = 0;
  return [task, ...tasks].filter((each) => {
    if (each.status !== 'done') return true;
    finished += 1;
    return finished <= TASK_LIMIT;
  });
}

/** Replaces the task with `task`'s id. */
export function replaceTask(
  tasks: readonly PilotTask[],
  task: PilotTask
): PilotTask[] {
  return tasks.map((each) => (each.id === task.id ? task : each));
}

/** The task running now. */
export function runningTask(
  tasks: readonly PilotTask[]
): PilotTask | undefined {
  return tasks.find((task) => task.status === 'running');
}

/** The oldest queued task: the one that starts next. */
export function nextQueued(tasks: readonly PilotTask[]): PilotTask | undefined {
  return [...tasks].reverse().find((task) => task.status === 'queued');
}

/** One more arrangement the task made. */
export function markArranged(task: PilotTask): PilotTask {
  return { ...task, arranged: task.arranged + 1 };
}

/** Whether the timeline can take the task's arrangements back. */
export function canUndo(task: PilotTask): boolean {
  return task.status === 'done' && task.arranged > 0 && !task.undone;
}

/** Whether the timeline can put them back again. */
export function canRedo(task: PilotTask): boolean {
  return task.status === 'done' && task.arranged > 0 && task.undone;
}

/** Undo or redo sets the flag; the desk ops are the runner's. */
export function withUndone(task: PilotTask, undone: boolean): PilotTask {
  return { ...task, undone };
}

/** The share of a task's steps that are done, 0…1. */
export function progressOf(task: PilotTask): number {
  if (task.steps.length === 0) return 1;
  return (
    task.steps.filter((step) => step.status === 'done').length /
    task.steps.length
  );
}

/** What the saved log keeps of a finished task. */
export type LogEntry = { plan: PlanId; at: number };

/** The log of finished tasks, newest first. */
export function logOf(tasks: readonly PilotTask[]): LogEntry[] {
  return tasks
    .filter((task) => task.status === 'done')
    .map((task) => ({ plan: task.plan, at: task.startedAt }));
}
