import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VariantWindowInfo } from '../frame-messages';
import { createWindowWaiter, WINDOW_WAIT_MS, windowOf } from './window-wait';

const win = (
  pane: string,
  viewId: string,
  extra: Partial<VariantWindowInfo> = {}
): VariantWindowInfo => ({
  pane,
  viewId,
  title: viewId,
  href: `/${viewId}`,
  rect: { left: 0, top: 0, width: 0.5, height: 0.5 },
  state: 'normal',
  snap: 'none',
  active: false,
  z: 0,
  ...extra,
});

afterEach(() => vi.useRealTimers());

describe('windowOf', () => {
  it('finds the front-most window of a module or kit view', () => {
    const list = [
      win('a', 'mail'),
      win('b', 'tasks'),
      win('c', 'mail'),
      { ...win('d', ''), viewId: undefined, native: 'board' },
    ];
    expect(windowOf(list, 'mail')?.pane).toBe('c');
    expect(windowOf(list, 'board')?.pane).toBe('d');
    expect(windowOf(list, 'calendar')).toBeUndefined();
  });
});

describe('createWindowWaiter', () => {
  it('runs at once when the desk has the window already', () => {
    const run = vi.fn();
    const waiter = createWindowWaiter(() => [win('a', 'mail')]);
    waiter.wait('mail', run);
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ pane: 'a' }));
  });

  it('waits for the report that shows the window, once', () => {
    let list: VariantWindowInfo[] = [];
    const run = vi.fn();
    const waiter = createWindowWaiter(() => list);
    waiter.wait('calendar', run);
    waiter.report([win('a', 'mail')]);
    expect(run).not.toHaveBeenCalled();
    list = [win('a', 'mail'), win('b', 'calendar')];
    waiter.report(list);
    waiter.report(list);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0]?.[0].pane).toBe('b');
  });

  it('gives up on a window that never comes, and clears on request', () => {
    vi.useFakeTimers();
    const late = vi.fn();
    const cleared = vi.fn();
    const waiter = createWindowWaiter(() => []);
    waiter.wait('calendar', late);
    vi.advanceTimersByTime(WINDOW_WAIT_MS + 1);
    waiter.report([win('b', 'calendar')]);
    expect(late).not.toHaveBeenCalled();
    waiter.wait('board', cleared);
    waiter.clear();
    waiter.report([win('c', 'board')]);
    expect(cleared).not.toHaveBeenCalled();
  });
});
