/**
 * The pilot's runner over a stand-in desk: the order of its steps, what it
 * asks of the desk, the person taking over and handing back, the queue and
 * undo.
 */
import { createRoot } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { planOf } from './pilot-plans';
import {
  createPilot,
  PILOT_READY_MS,
  PILOT_STEP_MS,
  type PilotHost,
} from './pilot-runner';

const WEEK = planOf('week');
const INBOX = planOf('inbox');
if (!WEEK || !INBOX) throw new Error('plans missing');

type Fake = {
  host: PilotHost;
  calls: string[];
  /** The `arranged` callbacks of open calls, to answer as the desk would. */
  arranged: (() => void)[];
};

function fakeHost(modules = ['calendar', 'tasks', 'mail']): Fake {
  const calls: string[] = [];
  const arranged: (() => void)[] = [];
  return {
    calls,
    arranged,
    host: {
      world: () => ({
        openTasks: 7,
        eventsToday: 2,
        eventsWeek: 9,
        unreadMail: 4,
      }),
      has: (module) => modules.includes(module),
      open: (module, zone, done) => {
        calls.push(`open ${module} ${zone ?? '-'}`);
        arranged.push(done);
      },
      focus: (module) => calls.push(`focus ${module}`),
      undo: (times) => calls.push(`undo ${times}`),
      redo: (times) => calls.push(`redo ${times}`),
    },
  };
}

function make(
  fake: Fake,
  extra: Partial<Parameters<typeof createPilot>[0]> = {}
) {
  return createRoot((dispose) => ({
    dispose,
    pilot: createPilot({ host: fake.host, watching: true, ...extra }),
  }));
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the pilot', () => {
  it('waits for the desk before its first step', () => {
    const fake = fakeHost();
    let ready = false;
    fake.host.ready = () => ready;
    const { pilot, dispose } = make(fake);
    pilot.run(WEEK);
    vi.advanceTimersByTime(PILOT_STEP_MS * 3);
    expect(fake.calls).toEqual([]);
    expect(pilot.tasks()[0]?.steps[0]?.status).toBe('running');

    ready = true;
    vi.advanceTimersByTime(PILOT_READY_MS);
    expect(fake.calls).toEqual(['open calendar left']);
    vi.advanceTimersByTime(PILOT_STEP_MS);
    expect(fake.calls).toEqual(['open calendar left', 'open tasks right']);
    dispose();
  });

  it('works its steps in order and reports each figure', () => {
    const fake = fakeHost();
    const done = vi.fn();
    const { pilot, dispose } = make(fake, { onDone: done });
    pilot.run(WEEK);
    expect(fake.calls).toEqual(['open calendar left']);
    expect(pilot.tasks()[0]?.steps[0]?.status).toBe('running');

    vi.advanceTimersByTime(PILOT_STEP_MS);
    expect(fake.calls).toEqual(['open calendar left', 'open tasks right']);
    expect(pilot.tasks()[0]?.steps[0]).toMatchObject({
      status: 'done',
      count: 9,
    });

    vi.advanceTimersByTime(PILOT_STEP_MS * 3);
    expect(fake.calls).toEqual([
      'open calendar left',
      'open tasks right',
      'open mail -',
      'focus calendar',
    ]);
    const task = pilot.tasks()[0];
    expect(task?.status).toBe('done');
    expect(task?.steps.map((step) => step.count)).toEqual([9, 7, 4, 0]);
    expect(done).toHaveBeenCalledOnce();
    dispose();
  });

  it('skips the desk for a module the frame does not list', () => {
    const fake = fakeHost(['calendar']);
    const { pilot, dispose } = make(fake);
    pilot.run(WEEK);
    vi.advanceTimersByTime(PILOT_STEP_MS * 4);
    expect(fake.calls).toEqual(['open calendar left', 'focus calendar']);
    expect(pilot.tasks()[0]?.status).toBe('done');
    dispose();
  });

  it('queues a second task and starts it when the first is done', () => {
    const fake = fakeHost();
    const { pilot, dispose } = make(fake);
    pilot.run(WEEK);
    pilot.run(INBOX);
    expect(pilot.tasks().map((task) => task.status)).toEqual([
      'queued',
      'running',
    ]);
    vi.advanceTimersByTime(PILOT_STEP_MS * 4);
    expect(pilot.tasks().map((task) => task.status)).toEqual([
      'running',
      'done',
    ]);
    expect(fake.calls.at(-1)).toBe('open mail left');
    vi.advanceTimersByTime(PILOT_STEP_MS * 3);
    expect(pilot.tasks().every((task) => task.status === 'done')).toBe(true);
    dispose();
  });

  it('stops where it is when the person takes over, and goes on when handed back', () => {
    const fake = fakeHost();
    const changes: boolean[] = [];
    const { pilot, dispose } = make(fake, {
      onWatching: (watching) => changes.push(watching),
    });
    pilot.run(WEEK);
    vi.advanceTimersByTime(PILOT_STEP_MS);
    pilot.setWatching(false);
    const before = [...fake.calls];
    vi.advanceTimersByTime(PILOT_STEP_MS * 10);
    expect(fake.calls).toEqual(before);
    expect(pilot.tasks()[0]?.steps[1]?.status).toBe('running');

    pilot.setWatching(true);
    // The running step shows again, then the clock goes on.
    expect(fake.calls.at(-1)).toBe('open tasks right');
    vi.advanceTimersByTime(PILOT_STEP_MS);
    expect(pilot.tasks()[0]?.steps[1]?.status).toBe('done');
    expect(changes).toEqual([false, true]);
    dispose();
  });

  it('takes the desk back when it is handed a task while taken over', () => {
    const fake = fakeHost();
    const { pilot, dispose } = make(fake, { watching: false });
    pilot.run(INBOX);
    expect(pilot.watching()).toBe(true);
    expect(pilot.tasks()[0]?.status).toBe('running');
    dispose();
  });

  it('undoes what it arranged, once, and redoes it', () => {
    const fake = fakeHost();
    const { pilot, dispose } = make(fake);
    pilot.run(INBOX);
    // The desk answers that it snapped the first window.
    fake.arranged[0]?.();
    pilot.undo(pilot.tasks()[0]?.id ?? 0);
    expect(fake.calls).not.toContain('undo 1');

    vi.advanceTimersByTime(PILOT_STEP_MS * 3);
    const id = pilot.tasks()[0]?.id ?? 0;
    pilot.undo(id);
    pilot.undo(id);
    expect(fake.calls.filter((call) => call.startsWith('undo'))).toEqual([
      'undo 1',
    ]);
    expect(pilot.tasks()[0]?.undone).toBe(true);
    pilot.redo(id);
    expect(fake.calls.at(-1)).toBe('redo 1');
    expect(pilot.tasks()[0]?.undone).toBe(false);
    dispose();
  });

  it('never undoes after the person arranged windows themselves', () => {
    const fake = fakeHost();
    const { pilot, dispose } = make(fake);
    pilot.run(INBOX);
    fake.arranged[0]?.();
    vi.advanceTimersByTime(PILOT_STEP_MS * 3);
    const id = pilot.tasks()[0]?.id ?? 0;
    // The person drags a window: the frame's undo now holds their move on top.
    pilot.userArranged();
    expect(pilot.tasks()[0]?.stale).toBe(true);
    pilot.undo(id);
    expect(fake.calls.filter((call) => call.startsWith('undo'))).toEqual([]);
    expect(pilot.tasks()[0]?.undone).toBe(false);
    dispose();
  });

  it('undoes only the newest of two tasks', () => {
    const fake = fakeHost();
    const { pilot, dispose } = make(fake);
    pilot.run(INBOX);
    fake.arranged[0]?.();
    vi.advanceTimersByTime(PILOT_STEP_MS * 3);
    pilot.run(WEEK);
    fake.arranged.at(-1)?.();
    vi.advanceTimersByTime(PILOT_STEP_MS * 5);
    const [newer, older] = pilot.tasks();
    expect(newer?.status).toBe('done');
    pilot.undo(older?.id ?? 0);
    expect(fake.calls.filter((call) => call.startsWith('undo'))).toEqual([]);
    pilot.undo(newer?.id ?? 0);
    expect(fake.calls.filter((call) => call.startsWith('undo'))).toEqual([
      'undo 1',
    ]);
    dispose();
  });

  it('stops its clock when disposed', () => {
    const fake = fakeHost();
    const { pilot, dispose } = make(fake);
    pilot.run(WEEK);
    pilot.dispose();
    vi.advanceTimersByTime(PILOT_STEP_MS * 10);
    expect(fake.calls).toEqual(['open calendar left']);
    dispose();
  });
});
