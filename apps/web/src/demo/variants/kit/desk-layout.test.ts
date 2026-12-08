import { describe, expect, it } from 'vitest';
import type { VariantWindowInfo } from '../frame-messages';
import {
  applyLinkLayout,
  capChoice,
  type DeskLayout,
  deskFromReport,
  deskMatches,
  deskRoute,
  linkDesk,
  readDeskLayout,
  restoreOp,
  WINDOW_SOFT_CAP,
  withBeside,
  withFront,
} from './desk-layout';

const readId = (value: unknown) =>
  typeof value === 'string' && /^[a-z]+$/.test(value) ? value : undefined;
const hrefOf = (id: string) => (id === 'gone' ? undefined : `/${id}`);
const RECT = { left: 0.1, top: 0.1, width: 0.5, height: 0.5 };

const info = (
  pane: string,
  extra: Partial<VariantWindowInfo> = {}
): VariantWindowInfo => ({
  pane,
  title: pane,
  href: `/${pane}`,
  rect: RECT,
  state: 'normal',
  snap: 'none',
  active: false,
  z: 0,
  ...extra,
});

describe('readDeskLayout', () => {
  it('keeps readable windows, bounds boxes and renumbers order and focus', () => {
    const desk = readDeskLayout(
      {
        windows: [
          { id: 'mail', rect: { left: -9, top: 0, width: 2, height: 0.5 } },
          { id: '<b>' },
          { href: '/wt-native/board', state: 'min', snap: 'tl' },
        ],
        order: [2, 0, 2, 7],
        focused: 2,
      },
      readId
    );
    expect(desk.windows).toEqual([
      {
        id: 'mail',
        rect: { left: -0.5, top: 0, width: 1, height: 0.5 },
        state: 'normal',
        snap: 'none',
      },
      { href: '/wt-native/board', state: 'min', snap: 'tl' },
    ]);
    expect(desk.order).toEqual([1, 0]);
    expect(desk.focused).toBe(1);
    expect(readDeskLayout('nope', readId).windows).toEqual([]);
  });

  it('saves at most the soft cap', () => {
    const windows = Array.from({ length: 12 }, () => ({ id: 'mail' }));
    expect(readDeskLayout({ windows }, readId).windows).toHaveLength(
      WINDOW_SOFT_CAP
    );
  });
});

describe('report, route and restore', () => {
  it('saves a report by pane order with its stacking and active window', () => {
    const desk = deskFromReport([
      info('p1', { viewId: 'mail', z: 2, active: true, snap: 'left' }),
      info('p2', { native: 'board', href: '/wt-native/board', z: 0 }),
      info('p3', { state: 'max', restore: RECT, z: 1, href: '/doc/1' }),
    ]);
    expect(desk.order).toEqual([1, 2, 0]);
    expect(desk.focused).toBe(0);
    expect(desk.windows[0]).toMatchObject({ id: 'mail', snap: 'left' });
    expect(desk.windows[1]).toMatchObject({ id: 'board' });
    expect(desk.windows[2]).toMatchObject({ restore: RECT, state: 'max' });
  });

  it('saves a window a tablet fitted as it was before the fit', () => {
    const quarter = { left: 0.5, top: 0.5, width: 0.5, height: 0.5 };
    const desk = deskFromReport([
      info('p1', {
        state: 'max',
        restore: RECT,
        unfit: { rect: RECT, state: 'normal', snap: 'none' },
      }),
      info('p2', {
        snap: 'right',
        unfit: { rect: quarter, restore: RECT, state: 'normal', snap: 'br' },
      }),
    ]);
    expect(desk.windows[0]).toMatchObject({ rect: RECT, state: 'normal' });
    expect(desk.windows[0]?.restore).toBeUndefined();
    expect(desk.windows[1]).toMatchObject({
      rect: quarter,
      restore: RECT,
      snap: 'br',
    });
  });

  it('starts the frame at every route and puts the boxes back', () => {
    const desk: DeskLayout = {
      windows: [
        { id: 'mail', state: 'normal', snap: 'left' },
        { id: 'gone', state: 'normal', snap: 'none' },
        { href: '/wt-native/board', rect: RECT, state: 'min', snap: 'none' },
      ],
      order: [0, 2, 1],
      focused: 2,
    };
    expect(deskRoute(desk, hrefOf)).toBe('/mail/~/wt-native/board');
    expect(restoreOp(desk, hrefOf)).toEqual({
      op: 'restore-layout',
      windows: [
        { href: '/mail', state: 'normal', snap: 'left' },
        { href: '/wt-native/board', rect: RECT, state: 'min', snap: 'none' },
      ],
      order: [0, 1],
      focused: 1,
    });
    expect(deskRoute({ windows: [], order: [], focused: 0 }, hrefOf)).toBe(
      undefined
    );
  });

  it('matches the frame once every window is back as saved', () => {
    const desk: DeskLayout = {
      windows: [
        { id: 'mail', rect: RECT, state: 'normal', snap: 'none' },
        { id: 'tasks', state: 'normal', snap: 'right' },
      ],
      order: [0, 1],
      focused: 1,
    };
    expect(deskMatches(desk, [info('a')], hrefOf)).toBe(false);
    expect(
      deskMatches(desk, [info('a'), info('b', { snap: 'right' })], hrefOf)
    ).toBe(true);
    expect(
      deskMatches(
        desk,
        [
          info('a', { rect: { ...RECT, left: 0.3 } }),
          info('b', { snap: 'right' }),
        ],
        hrefOf
      )
    ).toBe(false);
  });
});

describe('link layouts', () => {
  it('lays a link out, first window in front', () => {
    const halves = linkDesk(['mail', 'calendar', 'board'], 'halves');
    expect(halves.windows.map((win) => win.snap)).toEqual([
      'left',
      'right',
      'none',
    ]);
    expect(halves.order.at(-1)).toBe(0);
    expect(halves.focused).toBe(0);
    expect(
      linkDesk(['a', 'b', 'c', 'd'], 'quarters').windows.map((w) => w.snap)
    ).toEqual(['tl', 'tr', 'bl', 'br']);
    expect(
      linkDesk(['a', 'b'], 'max').windows.every((w) => w.state === 'max')
    ).toBe(true);
    const free = applyLinkLayout(
      {
        windows: [{ id: 'a', restore: RECT, state: 'max', snap: 'none' }],
        order: [0],
        focused: 0,
      },
      'free'
    );
    expect(free.windows[0]).toEqual({
      id: 'a',
      rect: RECT,
      restore: undefined,
      state: 'normal',
      snap: 'none',
    });
  });

  it('brings a tab to the front or puts one beside the front window', () => {
    const desk = linkDesk(['mail', 'tasks']);
    expect(withFront(desk, 'tasks')).toMatchObject({ focused: 1 });
    expect(withFront(desk, 'tasks').order.at(-1)).toBe(1);
    const added = withFront(desk, 'board');
    expect(added.windows).toHaveLength(3);
    expect(added.focused).toBe(2);
    const beside = withBeside(desk, 'board');
    expect(beside.windows[0]?.snap).toBe('left');
    expect(beside.windows[2]?.snap).toBe('right');
    expect(beside.focused).toBe(0);
    expect(withBeside(desk, 'mail')).toBe(desk);
  });
});

describe('capChoice', () => {
  it('opens below the cap, asks for the least recent minimized one, else opens over', () => {
    const few = [info('a'), info('b')];
    expect(capChoice(few, [], 3)).toEqual({ kind: 'open' });
    const full = [
      info('a', { state: 'min' }),
      info('b', { state: 'min' }),
      info('c'),
    ];
    expect(capChoice(full, ['c', 'a', 'b'], 3)).toEqual({
      kind: 'ask',
      pane: 'b',
    });
    expect(capChoice([info('a'), info('b'), info('c')], [], 3)).toEqual({
      kind: 'over',
    });
  });
});
