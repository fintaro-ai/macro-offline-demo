/** The taskbar's pure logic: buttons, their order, what a press does. */
import { describe, expect, it } from 'vitest';
import type { VariantWindowInfo } from '../frame-messages';
import {
  canPin,
  deskIsEmpty,
  desktopTiles,
  filterEntries,
  frontWindow,
  pushRecent,
  shownPinned,
  stepIndex,
  type TaskItem,
  taskAction,
  taskItems,
  taskOrder,
  togglePin,
  totalUnread,
  unreadEntries,
  windowLabel,
} from './taskbar-model';

function win(
  pane: string,
  extra: Partial<VariantWindowInfo> = {}
): VariantWindowInfo {
  return {
    pane,
    viewId: pane,
    title: pane.toUpperCase(),
    href: `/${pane}`,
    rect: { left: 0, top: 0, width: 1, height: 1 },
    state: 'normal',
    snap: 'none',
    active: false,
    z: 0,
    ...extra,
  };
}

describe('taskOrder', () => {
  it('keeps a window in its place and appends new ones by stacking', () => {
    const first = taskOrder([], [win('b', { z: 1 }), win('a', { z: 0 })]);
    expect(first).toEqual(['a', 'b']);
    const next = taskOrder(first, [
      win('b', { z: 0 }),
      win('a', { z: 2 }),
      win('c', { z: 3 }),
    ]);
    expect(next).toEqual(['a', 'b', 'c']);
  });

  it('drops closed windows', () => {
    expect(taskOrder(['a', 'b', 'c'], [win('c'), win('a')])).toEqual([
      'a',
      'c',
    ]);
  });
});

describe('taskItems', () => {
  it('marks the front window, minimized ones and the rest', () => {
    const windows = [
      win('a', { active: true }),
      win('b', { state: 'min' }),
      win('c'),
    ];
    expect(
      taskItems(windows, ['a', 'b', 'c', 'gone']).map((i) => i.state)
    ).toEqual(['front', 'min', 'open']);
  });

  it('has no front window while the desktop is shown', () => {
    const windows = [win('a', { active: true }), win('b')];
    expect(taskItems(windows, ['a', 'b'], true).map((i) => i.state)).toEqual([
      'open',
      'open',
    ]);
  });

  it('has no front window while the active one is minimized', () => {
    const windows = [win('a', { active: true, state: 'min' }), win('b')];
    expect(frontWindow(windows)).toBeUndefined();
    expect(taskItems(windows, ['a', 'b']).map((i) => i.state)).toEqual([
      'min',
      'open',
    ]);
  });
});

describe('taskAction', () => {
  const item = (state: TaskItem['state']): TaskItem => ({
    pane: 'a',
    title: 'A',
    state,
  });

  it('minimizes the front window, raises one behind, restores a minimized one', () => {
    expect(taskAction(item('front'), false)).toBe('minimize');
    expect(taskAction(item('open'), false)).toBe('focus');
    expect(taskAction(item('min'), false)).toBe('restore');
  });

  it('brings a window back while the desktop shows', () => {
    expect(taskAction(item('front'), true)).toBe('focus');
    expect(taskAction(item('min'), true)).toBe('restore');
  });
});

describe('deskIsEmpty', () => {
  it('is empty with no window, all minimized, or the desktop shown', () => {
    expect(deskIsEmpty([], false)).toBe(true);
    expect(deskIsEmpty([win('a', { state: 'min' })], false)).toBe(true);
    expect(deskIsEmpty([win('a')], true)).toBe(true);
    expect(deskIsEmpty([win('a')], false)).toBe(false);
  });
});

describe('pinned and recent', () => {
  it('puts the newest recent first, each once, bounded', () => {
    expect(pushRecent(['a', 'b', 'c'], 'c', 3)).toEqual(['c', 'a', 'b']);
    expect(pushRecent(['a', 'b', 'c'], 'd', 3)).toEqual(['d', 'a', 'b']);
  });

  it('pins at the end while there is room and unpins', () => {
    expect(togglePin(['a'], 'b', 2)).toEqual(['a', 'b']);
    expect(togglePin(['a', 'b'], 'a', 2)).toEqual(['b']);
    expect(togglePin(['a', 'b'], 'c', 2)).toEqual(['a', 'b']);
    expect(canPin(['a', 'b'], 2)).toBe(false);
    expect(canPin(['a'], 2)).toBe(true);
  });

  it('shows only the pinned modules the frame lists, in pinned order', () => {
    expect(shownPinned(['mail', 'x', 'home'], ['home', 'mail'])).toEqual([
      'mail',
      'home',
    ]);
  });
});

describe('filterEntries', () => {
  const labels: Record<string, string> = {
    mail: 'Mail',
    channels: 'Channels',
    email: 'E-Mail',
    calendar: 'Calendar',
  };
  const labelOf = (id: string) => labels[id] ?? id;

  it('lists names that start with the word before names that contain it', () => {
    expect(
      filterEntries(['email', 'calendar', 'mail'], labelOf, 'mail')
    ).toEqual(['mail', 'email']);
  });

  it('ignores case and surrounding space, and returns all for no query', () => {
    expect(filterEntries(['mail', 'calendar'], labelOf, '  CAL ')).toEqual([
      'calendar',
    ]);
    expect(filterEntries(['mail', 'calendar'], labelOf, '  ')).toEqual([
      'mail',
      'calendar',
    ]);
  });

  it('finds nothing for an unknown word', () => {
    expect(filterEntries(['mail'], labelOf, 'zzz')).toEqual([]);
  });
});

describe('unread', () => {
  const unread = {
    mail: { has: true, count: 3 },
    tasks: { has: true },
    home: { has: false },
  };

  it('lists the modules with something unread in launcher order', () => {
    expect(unreadEntries(unread, ['home', 'mail', 'tasks', 'gone'])).toEqual([
      { id: 'mail', count: 3 },
      { id: 'tasks', count: 0 },
    ]);
    expect(unreadEntries(undefined, ['mail'])).toEqual([]);
  });

  it('adds the numbers up for the tray badge', () => {
    expect(totalUnread([{ count: 3 }, { count: 0 }, { count: 4 }])).toBe(7);
  });
});

describe('desktopTiles', () => {
  it('takes the preferred modules the frame lists, then fills from the frame', () => {
    expect(
      desktopTiles(
        ['home', 'mail', 'tasks', 'notes'],
        ['tasks', 'x', 'mail'],
        3
      )
    ).toEqual(['tasks', 'mail', 'notes']);
  });

  it('stops at the limit and leaves Home to the taskbar', () => {
    expect(desktopTiles(['home', 'a', 'b', 'c'], [], 2)).toEqual(['a', 'b']);
  });
});

describe('stepIndex', () => {
  it('wraps around both ways', () => {
    expect(stepIndex(0, -1, 3)).toBe(2);
    expect(stepIndex(2, 1, 3)).toBe(0);
    expect(stepIndex(1, 1, 3)).toBe(2);
    expect(stepIndex(0, 1, 0)).toBe(0);
  });
});

describe('windowLabel', () => {
  const mail = { href: '/mail', label: () => 'E-Mail' };

  it('names a window on its module home route by the module', () => {
    expect(windowLabel({ href: '/mail', title: 'Email' }, mail)).toBe('E-Mail');
    expect(windowLabel({ href: '/mail/', title: 'Email' }, mail)).toBe(
      'E-Mail'
    );
    expect(windowLabel({ href: '/mail?q=a#x', title: 'Email' }, mail)).toBe(
      'E-Mail'
    );
  });

  it('keeps the reported title deeper in the module', () => {
    expect(
      windowLabel({ href: '/mail/thread/9', title: 'Offer for Berger' }, mail)
    ).toBe('Offer for Berger');
  });

  it('falls back to what it has', () => {
    expect(windowLabel({ href: '/x', title: 'Notes' }, undefined)).toBe(
      'Notes'
    );
    expect(windowLabel({ href: '/mail/9', title: '' }, mail)).toBe('E-Mail');
    expect(windowLabel({ href: '/x', title: '' }, undefined)).toBe('');
  });
});

describe('taskItems with a naming rule', () => {
  it('labels each button by the rule', () => {
    const items = taskItems(
      [win('a', { active: true })],
      ['a'],
      false,
      (each) => `name ${each.pane}`
    );
    expect(items[0]?.title).toBe('name a');
  });
});
