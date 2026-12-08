/** Where the pilot's cursor label sits. */
import { describe, expect, it } from 'vitest';
import type { VariantWindowInfo } from '../frame-messages';
import { TITLE_HEIGHT } from '../kit/float/geometry';
import { finishStep, newTask, startTask } from './pilot';
import { CURSOR_DROP_PX, cursorPlace, targetModule } from './pilot-cursor';
import { planOf } from './pilot-plans';

function win(
  pane: string,
  viewId: string,
  patch: Partial<VariantWindowInfo> = {}
): VariantWindowInfo {
  return {
    pane,
    viewId,
    title: viewId,
    href: `/${viewId}`,
    rect: { left: 0.1, top: 0.2, width: 0.4, height: 0.5 },
    state: 'normal',
    snap: 'none',
    active: false,
    z: 0,
    ...patch,
  };
}

const DESK = { width: 1000, height: 600 };

describe('cursorPlace', () => {
  it('sits inside the window below its title bar', () => {
    expect(cursorPlace([win('a', 'calendar')], 'calendar', DESK)).toEqual({
      left: (0.1 + 0.4 * 0.55) * 1000,
      top: 0.2 * 600 + TITLE_HEIGHT + CURSOR_DROP_PX,
    });
  });

  it('takes the front-most window of the module', () => {
    const back = win('a', 'mail', {
      rect: { left: 0, top: 0, width: 1, height: 1 },
    });
    const front = win('b', 'mail', { z: 1 });
    expect(cursorPlace([back, front], 'mail', DESK)?.left).toBe(
      (0.1 + 0.4 * 0.55) * 1000
    );
  });

  it('shows nothing for no module, no window or a minimized one', () => {
    expect(cursorPlace([win('a', 'mail')], undefined, DESK)).toBeUndefined();
    expect(cursorPlace([win('a', 'mail')], 'tasks', DESK)).toBeUndefined();
    expect(
      cursorPlace([win('a', 'mail', { state: 'min' })], 'mail', DESK)
    ).toBeUndefined();
  });

  it('stays on the desk', () => {
    const low = win('a', 'mail', {
      rect: { left: 0.95, top: 0.99, width: 0.5, height: 0.2 },
    });
    const place = cursorPlace([low], 'mail', DESK);
    expect(place?.left).toBe(992);
    expect(place?.top).toBe(592);
  });
});

describe('targetModule', () => {
  it('is the module of the running step', () => {
    const week = planOf('week');
    if (!week) throw new Error('no week plan');
    let task = startTask(newTask(1, week, 0), 0);
    expect(targetModule(task)).toBe('calendar');
    task = finishStep(task, 1);
    expect(targetModule(task)).toBe('tasks');
    expect(targetModule(undefined)).toBeUndefined();
    expect(targetModule(newTask(2, week, 0))).toBeUndefined();
  });
});
