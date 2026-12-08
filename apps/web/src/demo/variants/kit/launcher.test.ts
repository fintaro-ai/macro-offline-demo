/** The kit-agnostic launcher: groups, numbers, window marks and presses. */
import { describe, expect, it } from 'vitest';
import type { VariantWindowInfo } from '../frame-messages';
import {
  idAt,
  launchAction,
  liveModules,
  moduleGroups,
  numberOf,
  recentWindows,
  stepId,
  windowMarks,
} from './launcher';

function win(
  pane: string,
  patch: Partial<VariantWindowInfo> = {}
): VariantWindowInfo {
  return {
    pane,
    viewId: 'mail',
    title: pane,
    href: '/mail',
    rect: { left: 0, top: 0, width: 400, height: 300 },
    state: 'normal',
    snap: 'none',
    active: false,
    z: 0,
    ...patch,
  };
}

describe('moduleGroups', () => {
  it('groups the live modules as the demo does, the kit’s views last', () => {
    const live = [
      { id: 'tasks', href: '/tasks' },
      { id: 'home', href: '/home' },
      { id: 'mail', href: '/mail' },
      { id: 'brand-new', href: '/brand-new' },
    ];
    const groups = moduleGroups(live, ['board']);
    expect(groups.map((group) => group.id)).toEqual([
      'start',
      'communication',
      'planning',
      'other',
      'native',
    ]);
    expect(groups.find((group) => group.id === 'other')?.ids).toEqual([
      'brand-new',
    ]);
    expect(numberOf('home', groups)).toBe(1);
    expect(numberOf('board', groups)).toBe(5);
    expect(idAt(2, groups)).toBe('mail');
    expect(idAt(10, groups)).toBeUndefined();
    expect(stepId('board', 1, groups)).toBe('home');
    expect(stepId('home', -1, groups)).toBe('board');
  });

  it('leaves the kit’s group out when it has no views', () => {
    const groups = moduleGroups([{ id: 'home', href: '/home' }], []);
    expect(groups).toEqual([{ id: 'start', ids: ['home'] }]);
  });
});

describe('liveModules', () => {
  it('lists the demo order until the frame reports, without hidden ones', () => {
    const shown = liveModules(
      undefined,
      () => true,
      (id) => id !== 'mail'
    );
    expect(shown[0]?.id).toBe('home');
    expect(shown.some((item) => item.id === 'mail')).toBe(false);
  });

  it('takes the frame’s report, without the kit’s own views', () => {
    const items = [
      { id: 'mail', href: '/mail' },
      { id: 'board', href: '/board' },
    ];
    expect(liveModules({ items }, (id) => id !== 'board')).toEqual([
      { id: 'mail', href: '/mail' },
    ]);
  });
});

describe('windowMarks', () => {
  it('marks the module in front, open ones and all-minimized ones', () => {
    const marks = windowMarks([
      win('m1', { state: 'min' }),
      win('c1', { viewId: 'channels', state: 'min' }),
      win('t1', { viewId: 'tasks' }),
      win('m2', { active: true }),
      win('n1', { viewId: undefined, native: 'board' }),
    ]);
    expect(marks.mail).toEqual({
      state: 'front',
      count: 2,
      panes: ['m1', 'm2'],
    });
    expect(marks.channels?.state).toBe('min');
    expect(marks.tasks?.state).toBe('open');
    expect(marks.board?.count).toBe(1);
  });

  it('never marks a minimized active window as in front', () => {
    const marks = windowMarks([win('m1', { active: true, state: 'min' })]);
    expect(marks.mail?.state).toBe('min');
  });
});

describe('launchAction', () => {
  const front = { state: 'front' as const, count: 1, panes: ['a'] };
  it('opens without a window, raises one behind, takes the front one home', () => {
    expect(launchAction(undefined, { newWindow: false })).toBe('open');
    expect(
      launchAction({ ...front, state: 'open' }, { newWindow: false })
    ).toBe('raise');
    expect(launchAction({ ...front, state: 'min' }, { newWindow: false })).toBe(
      'raise'
    );
    expect(launchAction(front, { newWindow: false })).toBe('home');
  });

  it('opens a new window when asked, whatever is open', () => {
    expect(launchAction(front, { newWindow: true })).toBe('open');
  });
});

describe('recentWindows', () => {
  it('puts the active window first, then the earlier order', () => {
    const windows = [
      win('a', { z: 0 }),
      win('b', { z: 1 }),
      win('c', { z: 2, active: true }),
    ];
    expect(recentWindows(['a', 'c', 'b'], windows)).toEqual(['c', 'a', 'b']);
  });

  it('adds unseen windows front first and drops closed ones', () => {
    const windows = [
      win('a', { z: 0 }),
      win('d', { z: 1 }),
      win('e', { z: 2, active: true }),
    ];
    expect(recentWindows(['gone', 'a'], windows)).toEqual(['e', 'a', 'd']);
    expect(recentWindows([], [win('x', { z: 0 }), win('y', { z: 1 })])).toEqual(
      ['y', 'x']
    );
  });
});
