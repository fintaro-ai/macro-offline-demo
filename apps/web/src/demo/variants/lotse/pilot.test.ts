/** The pilot's task list: steps, the queue and what undo may take back. */
import { describe, expect, it } from 'vitest';
import {
  addTask,
  arrangedOn,
  canRedo,
  canUndo,
  finishStep,
  logOf,
  newTask,
  nextQueued,
  type PilotTask,
  progressOf,
  redoTarget,
  runningStep,
  runningTask,
  staleAll,
  startTask,
  TASK_LIMIT,
  undoTarget,
  withUndone,
} from './pilot';
import { PLANS, planOf } from './pilot-plans';

const WEEK = planOf('week') ?? PLANS[0];

describe('a task', () => {
  it('starts with its first step running and the rest queued', () => {
    const queued = newTask(1, WEEK, 100);
    expect(queued.status).toBe('queued');
    expect(queued.steps.every((step) => step.status === 'queued')).toBe(true);
    const started = startTask(queued, 200);
    expect(started.status).toBe('running');
    expect(started.startedAt).toBe(200);
    expect(started.steps.map((step) => step.status)).toEqual([
      'running',
      'queued',
      'queued',
      'queued',
    ]);
  });

  it('moves on one step at a time and is done after the last', () => {
    let task = startTask(newTask(1, WEEK, 0), 0);
    task = finishStep(task, 9);
    expect(task.steps[0]).toEqual({ id: 'calendar', status: 'done', count: 9 });
    expect(runningStep(task)?.id).toBe('tasks');
    expect(progressOf(task)).toBe(0.25);
    task = finishStep(finishStep(finishStep(task, 7), 4), 0);
    expect(task.status).toBe('done');
    expect(runningStep(task)).toBeUndefined();
    expect(progressOf(task)).toBe(1);
  });

  it('does nothing when no step runs', () => {
    const queued = newTask(1, WEEK, 0);
    expect(finishStep(queued, 3)).toBe(queued);
  });
});

describe('the list', () => {
  it('queues in order: the oldest waiting task is next', () => {
    const first = startTask(newTask(1, WEEK, 0), 0);
    const second = newTask(2, WEEK, 1);
    const third = newTask(3, WEEK, 2);
    const tasks = addTask(addTask(addTask([], first), second), third);
    expect(tasks.map((task) => task.id)).toEqual([3, 2, 1]);
    expect(runningTask(tasks)?.id).toBe(1);
    expect(nextQueued(tasks)?.id).toBe(2);
  });

  it('drops only finished tasks past the limit', () => {
    const done = (id: number) => {
      let task = startTask(newTask(id, WEEK, id), id);
      for (let step = 0; step < WEEK.steps.length; step += 1)
        task = finishStep(task, 0);
      return task;
    };
    let tasks = Array.from({ length: TASK_LIMIT }, (_, id) => done(id + 1));
    const waiting = newTask(99, WEEK, 99);
    tasks = addTask(tasks, waiting);
    expect(tasks).toHaveLength(TASK_LIMIT + 1);
    tasks = addTask(tasks, newTask(100, WEEK, 100));
    expect(tasks.filter((task) => task.status === 'done')).toHaveLength(
      TASK_LIMIT
    );
    expect(tasks.some((task) => task.id === 99)).toBe(true);
  });
});

describe('undo', () => {
  /** A finished task `id` that arranged `times` windows. */
  const finished = (id = 1, times = 0): PilotTask => {
    let task = startTask(newTask(id, WEEK, id), id);
    for (let step = 0; step < WEEK.steps.length; step += 1)
      task = finishStep(task, 0);
    let tasks: readonly PilotTask[] = [task];
    for (let each = 0; each < times; each += 1) tasks = arrangedOn(tasks, id);
    return tasks[0] ?? task;
  };

  it('is offered only for a finished task that arranged windows', () => {
    const plain = finished();
    expect(canUndo([plain], plain)).toBe(false);
    const arranged = finished(1, 1);
    expect(canUndo([arranged], arranged)).toBe(true);
    expect(canRedo([arranged], arranged)).toBe(false);
    const running = arrangedOn([startTask(newTask(2, WEEK, 0), 0)], 2);
    expect(undoTarget(running)).toBeUndefined();
  });

  it('turns into redo once taken back', () => {
    const undone = withUndone(finished(1, 1), true);
    expect(canUndo([undone], undone)).toBe(false);
    expect(canRedo([undone], undone)).toBe(true);
  });

  it('takes back only the newest task, then the one before', () => {
    const first = finished(1, 1);
    const second = finished(2, 2);
    const tasks = [second, first];
    expect(undoTarget(tasks)?.id).toBe(2);
    expect(canUndo(tasks, first)).toBe(false);
    const secondGone = [withUndone(second, true), first];
    expect(undoTarget(secondGone)?.id).toBe(1);
    expect(redoTarget(secondGone)?.id).toBe(2);
    const bothGone = [withUndone(second, true), withUndone(first, true)];
    expect(undoTarget(bothGone)).toBeUndefined();
    // Put back in the order they were taken back: the newest was first.
    expect(redoTarget(bothGone)?.id).toBe(1);
  });

  it('waits for a running task that has arranged windows', () => {
    const first = finished(1, 1);
    const running = arrangedOn([startTask(newTask(2, WEEK, 5), 5)], 2)[0];
    expect(running && undoTarget([running, first])).toBeUndefined();
    const idle = startTask(newTask(2, WEEK, 5), 5);
    expect(undoTarget([idle, first])?.id).toBe(1);
  });

  it('loses redo for a task when a newer arrangement clears the stack', () => {
    const first = withUndone(finished(1, 1), true);
    const next = [startTask(newTask(2, WEEK, 9), 9), first];
    const after = arrangedOn(next, 2);
    expect(after.find((task) => task.id === 1)?.stale).toBe(true);
    expect(redoTarget(after)).toBeUndefined();
    expect(after.find((task) => task.id === 2)?.arranged).toBe(1);
  });

  it('is gone for every task once the person arranged windows', () => {
    const tasks = [finished(2, 1), finished(1, 2)];
    const stale = staleAll(tasks);
    expect(stale.every((task) => task.stale)).toBe(true);
    expect(undoTarget(stale)).toBeUndefined();
    expect(redoTarget(stale)).toBeUndefined();
    // Tasks that arranged nothing are left as they are.
    const plain = [finished()];
    expect(staleAll(plain)).toBe(plain);
  });

  it('comes back for arrangements the pilot makes after the person', () => {
    const stale = staleAll([finished(1, 1)]);
    const later = arrangedOn([finished(2, 0), ...stale], 2);
    expect(undoTarget(later)?.id).toBe(2);
  });
});

describe('the log', () => {
  it('keeps the plan and start of finished tasks only', () => {
    let done = startTask(newTask(1, WEEK, 5), 7);
    for (let step = 0; step < WEEK.steps.length; step += 1)
      done = finishStep(done, 0);
    const running = startTask(newTask(2, WEEK, 9), 9);
    expect(logOf([running, done])).toEqual([{ plan: 'week', at: 7 }]);
  });
});
