/**
 * Werkbank's menus: which items are enabled for the windows on the desk and
 * which frame operation each one asks for.
 */
import { describe, expect, it } from 'vitest';
import type { VariantWindowInfo } from '../frame-messages';
import {
  enabledItems,
  type MenuContext,
  menuAction,
  menuModel,
  stepMenu,
} from './menus';

function win(
  pane: string,
  z: number,
  extra: Partial<VariantWindowInfo> = {}
): VariantWindowInfo {
  return {
    pane,
    viewId: 'mail',
    title: `Window ${pane}`,
    href: '/mail',
    rect: { left: 0, top: 0, width: 0.5, height: 0.5 },
    state: 'normal',
    snap: 'none',
    active: false,
    z,
    ...extra,
  };
}

const TWO: MenuContext = {
  windows: [win('a', 0), win('b', 1, { active: true, viewId: 'tasks' })],
  overview: false,
  desktop: false,
};

describe('menuModel', () => {
  it('has the four menus in order', () => {
    expect(menuModel(TWO).map((menu) => menu.id)).toEqual([
      'file',
      'edit',
      'view',
      'window',
    ]);
  });

  it('keeps the last window open and disables its window items without one', () => {
    const one: MenuContext = {
      ...TWO,
      windows: [win('a', 0, { active: true })],
    };
    const file = menuModel(one).find((menu) => menu.id === 'file');
    const close = file?.items.find(
      (each) => each.kind === 'item' && each.id === 'close'
    );
    expect(close).toMatchObject({ enabled: false });

    const none: MenuContext = { ...TWO, windows: [] };
    const windowMenu = menuModel(none).find((menu) => menu.id === 'window');
    expect(enabledItems(windowMenu ?? { id: 'window', items: [] })).toEqual([]);
  });

  it('lists the open windows, front first, and marks the one in front', () => {
    const windowMenu = menuModel(TWO).find((menu) => menu.id === 'window');
    const listed = windowMenu?.items.filter(
      (each) => each.kind === 'item' && each.id.startsWith('focus:')
    );
    expect(listed).toMatchObject([
      { id: 'focus:b', checked: true },
      { id: 'focus:a', checked: false },
    ]);
  });
});

describe('menuAction', () => {
  it("opens the front window's module in a new window", () => {
    expect(menuAction('new-window', TWO)).toEqual({
      kind: 'open',
      viewId: 'tasks',
    });
  });

  it("asks the frame for the front window's ops", () => {
    expect(menuAction('minimize', TWO)).toEqual({
      kind: 'window',
      op: { op: 'minimize', pane: 'b' },
    });
    expect(menuAction('zoom', TWO)).toEqual({
      kind: 'window',
      op: { op: 'maximize', pane: 'b' },
    });
    expect(menuAction('snap-right', TWO)).toEqual({
      kind: 'window',
      op: { op: 'snap', pane: 'b', zone: 'right' },
    });
    expect(menuAction('close', TWO)).toEqual({
      kind: 'window',
      op: { op: 'close', pane: 'b' },
    });
  });

  it('does not close the last window', () => {
    const one: MenuContext = {
      ...TWO,
      windows: [win('a', 0, { active: true })],
    };
    expect(menuAction('close', one)).toBeUndefined();
  });

  it('toggles the overview and the desktop from their state', () => {
    expect(menuAction('overview', TWO)).toEqual({
      kind: 'window',
      op: { op: 'overview', on: true },
    });
    expect(menuAction('overview', { ...TWO, overview: true })).toEqual({
      kind: 'window',
      op: { op: 'overview', on: false },
    });
    expect(menuAction('desktop', { ...TWO, desktop: true })).toEqual({
      kind: 'window',
      op: { op: 'desktop', on: false },
    });
  });

  it('arranges, undoes and redoes the layout', () => {
    expect(menuAction('arrange-tile', TWO)).toEqual({
      kind: 'window',
      op: { op: 'arrange', mode: 'tile' },
    });
    expect(menuAction('undo', TWO)).toEqual({
      kind: 'window',
      op: { op: 'undo' },
    });
    expect(menuAction('redo', TWO)).toEqual({
      kind: 'window',
      op: { op: 'redo' },
    });
  });

  it("runs Search and New as Macro's own commands and leaves for Macro", () => {
    expect(menuAction('search', TWO)).toEqual({
      kind: 'command',
      command: 'search',
    });
    expect(menuAction('new', TWO)).toEqual({
      kind: 'command',
      command: 'create',
    });
    expect(menuAction('exit', TWO)).toEqual({ kind: 'exit' });
  });

  it('brings a listed window forward, or back from the dock', () => {
    const away: MenuContext = {
      ...TWO,
      windows: [win('a', 0, { state: 'min' }), win('b', 1, { active: true })],
    };
    expect(menuAction('focus:a', away)).toEqual({
      kind: 'window',
      op: { op: 'restore', pane: 'a' },
    });
    expect(menuAction('focus:b', away)).toEqual({
      kind: 'window',
      op: { op: 'focus', pane: 'b' },
    });
    expect(menuAction('focus:gone', away)).toBeUndefined();
  });
});

describe('stepMenu', () => {
  it('wraps around both ways', () => {
    expect(stepMenu('window', 1)).toBe('file');
    expect(stepMenu('file', -1)).toBe('window');
    expect(stepMenu('edit', 1)).toBe('view');
  });
});
