/** The pilot's task list: steps, the queue and what undo may take back. */
import { describe, expect, it } from 'vitest';
import {
  addTask,
  canRedo,
  canUndo,
  finishStep,
  logOf,
  markArranged,
  newTask,
  nextQueued,
  progressOf,
  runningStep,
  runningTask,
  startTask,
  TASK_LIMIT,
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
  const finished = () => {
    let task = startTask(newTask(1, WEEK, 0), 0);
    for (let step = 0; step < WEEK.steps.length; step += 1)
      task = finishStep(task, 0);
    return task;
  };

  it('is offered only for a finished task that arranged windows', () => {
    expect(canUndo(finished())).toBe(false);
    const arranged = markArranged(finished());
    expect(canUndo(arranged)).toBe(true);
    expect(canRedo(arranged)).toBe(false);
    expect(canUndo(markArranged(startTask(newTask(2, WEEK, 0), 0)))).toBe(
      false
    );
  });

  it('turns into redo once taken back', () => {
    const undone = withUndone(markArranged(finished()), true);
    expect(canUndo(undone)).toBe(false);
    expect(canRedo(undone)).toBe(true);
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
