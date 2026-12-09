/** Zweiklang's tab list: opening, closing, moving, pinning, saved values. */
import { describe, expect, it } from 'vitest';
import { TODAY_VIEW } from './catalog';
import {
  closeTab,
  defaultTabs,
  hasTab,
  MAX_TABS,
  moveTab,
  openTab,
  pruneTabs,
  replaceTab,
  stepTab,
  type TabEntry,
  tabIdAt,
  tabNumber,
  togglePin,
  validTabs,
} from './tabs';

const ids = (tabs: readonly { id: string }[]) => tabs.map((tab) => tab.id);

describe('opening', () => {
  it('adds a tab at the end, once', () => {
    const tabs = defaultTabs();
    const opened = openTab(tabs, 'documents');
    expect(opened && ids(opened).at(-1)).toBe('documents');
    expect(openTab(opened ?? [], 'documents')).toHaveLength(tabs.length + 1);
  });

  it('says no when the pane is full', () => {
    const full = Array.from({ length: MAX_TABS }, (_, index) => ({
      id: `m${index}`,
      pinned: false,
    }));
    expect(openTab(full, 'extra')).toBeUndefined();
    expect(openTab(full, 'm3')).toHaveLength(MAX_TABS);
  });
});

describe('closing', () => {
  it('shows the right neighbour, else the left one', () => {
    const tabs = defaultTabs();
    expect(closeTab(tabs, 'mail', 'mail').active).toBe('tasks');
    expect(closeTab(tabs, 'calendar', 'calendar').active).toBe('tasks');
  });

  it('keeps the tab in front when another closes', () => {
    const closed = closeTab(defaultTabs(), 'mail', 'calendar');
    expect(closed.active).toBe('mail');
    expect(hasTab(closed.tabs, 'calendar')).toBe(false);
  });

  it('keeps pinned tabs and the last tab', () => {
    const tabs = defaultTabs();
    expect(closeTab(tabs, TODAY_VIEW, TODAY_VIEW).tabs).toHaveLength(4);
    const single = [{ id: 'mail', pinned: false }];
    expect(closeTab(single, 'mail', 'mail').tabs).toEqual(single);
  });
});

describe('moving and pinning', () => {
  it('moves a tab inside its own group', () => {
    const tabs = defaultTabs();
    expect(ids(moveTab(tabs, 'calendar', 1))).toEqual([
      TODAY_VIEW,
      'calendar',
      'mail',
      'tasks',
    ]);
    // An unpinned tab never passes the pinned one; a pinned tab stays first.
    expect(ids(moveTab(tabs, 'calendar', 0))[0]).toBe(TODAY_VIEW);
    expect(ids(moveTab(tabs, TODAY_VIEW, 3))[0]).toBe(TODAY_VIEW);
    expect(moveTab(tabs, 'gone', 1)).toEqual(tabs);
  });

  it('pins to the end of the pinned tabs and unpins back', () => {
    const pinned = togglePin(defaultTabs(), 'tasks');
    expect(ids(pinned)).toEqual([TODAY_VIEW, 'tasks', 'mail', 'calendar']);
    expect(pinned[1].pinned).toBe(true);
    const back = togglePin(pinned, 'tasks');
    expect(back.find((tab) => tab.id === 'tasks')?.pinned).toBe(false);
    expect(ids(back)[0]).toBe(TODAY_VIEW);
  });
});

describe('numbers and arrows', () => {
  it('counts tabs from 1 and stops at nine', () => {
    const tabs = defaultTabs();
    expect(tabIdAt(tabs, 1)).toBe(TODAY_VIEW);
    expect(tabIdAt(tabs, 4)).toBe('calendar');
    expect(tabIdAt(tabs, 5)).toBeUndefined();
    expect(tabIdAt(tabs, 0)).toBeUndefined();
    expect(tabNumber(tabs, 'tasks')).toBe(3);
    expect(tabNumber(tabs, 'gone')).toBe(0);
  });

  it('steps around the strip', () => {
    const tabs = defaultTabs();
    expect(stepTab(tabs, 'calendar', 1)).toBe(TODAY_VIEW);
    expect(stepTab(tabs, TODAY_VIEW, -1)).toBe('calendar');
    expect(stepTab([], 'x', 1)).toBeUndefined();
  });
});

describe('saved values', () => {
  it('keeps fitting ids once, pinned first, at most the limit', () => {
    const tabs = validTabs([
      { id: 'mail', pinned: false },
      { id: 'mail', pinned: true },
      { id: '<script>', pinned: true },
      { id: 'tasks', pinned: true },
      7,
    ]);
    expect(ids(tabs)).toEqual(['tasks', 'mail']);
    const many = validTabs(
      Array.from({ length: 40 }, (_, index) => ({
        id: `m${index}`,
        pinned: false,
      }))
    );
    expect(many).toHaveLength(MAX_TABS);
  });

  it('falls back to the default tabs', () => {
    expect(validTabs('x')).toEqual(defaultTabs());
    expect(validTabs([])).toEqual(defaultTabs());
  });
});

describe('pruning', () => {
  it('drops modules the frame does not list', () => {
    const result = pruneTabs(defaultTabs(), 'mail', (id) => id !== 'mail');
    expect(ids(result.tabs)).toEqual([TODAY_VIEW, 'tasks', 'calendar']);
    expect(result.active).toBe(TODAY_VIEW);
  });

  it('leaves everything when all are listed', () => {
    const tabs = defaultTabs();
    expect(pruneTabs(tabs, 'mail', () => true)).toEqual({
      tabs,
      active: 'mail',
    });
  });

  it('starts again when nothing is left', () => {
    expect(pruneTabs(defaultTabs(), 'mail', () => false).active).toBe(
      TODAY_VIEW
    );
  });
});

describe('replacing in a full pane', () => {
  const full = (): TabEntry[] => [
    { id: 'zweiklang-today', pinned: true },
    ...Array.from({ length: 11 }, (_, index) => ({
      id: `m${index}`,
      pinned: false,
    })),
  ];

  it('gives the tab in front its place, when it is not pinned', () => {
    const result = replaceTab(full(), 'm3', 'extra');
    expect(result?.active).toBe('extra');
    expect(result?.tabs).toHaveLength(12);
    expect(result?.tabs[4]).toEqual({ id: 'extra', pinned: false });
    expect(hasTab(result?.tabs ?? [], 'm3')).toBe(false);
  });

  it('takes the last tab that is not pinned when the one in front is pinned', () => {
    const result = replaceTab(full(), 'zweiklang-today', 'extra');
    expect(result?.tabs.at(-1)).toEqual({ id: 'extra', pinned: false });
    expect(result?.tabs[0]).toEqual({ id: 'zweiklang-today', pinned: true });
  });

  it('shows a tab that is open already, and gives up when every tab is pinned', () => {
    expect(replaceTab(full(), 'm1', 'm5')).toEqual({
      tabs: full(),
      active: 'm5',
    });
    const pinned = full().map((tab) => ({ ...tab, pinned: true }));
    expect(replaceTab(pinned, 'm1', 'extra')).toBeUndefined();
  });
});
