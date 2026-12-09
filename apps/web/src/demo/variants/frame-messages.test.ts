import { describe, expect, it } from 'vitest';
import {
  asKeyMessage,
  asWindowOp,
  asWindowsMessage,
  asWindowTrace,
  VARIANT_KEY,
  VARIANT_WINDOW,
  VARIANT_WINDOWS,
} from './frame-messages';

const op = (fields: object) => asWindowOp({ type: VARIANT_WINDOW, ...fields });
const RECT = { left: 0.1, top: 0.2, width: 0.5, height: 0.6 };

describe('asWindowOp', () => {
  it('reads the opening ops with their launcher box', () => {
    expect(op({ op: 'open', viewId: 'mail', from: RECT })).toEqual({
      op: 'open',
      viewId: 'mail',
      newWindow: false,
      from: RECT,
    });
    expect(op({ op: 'route', path: '/tasks', newWindow: true })).toEqual({
      op: 'route',
      path: '/tasks',
      newWindow: true,
    });
    expect(op({ op: 'native', view: 'board' })).toEqual({
      op: 'native',
      view: 'board',
    });
  });

  it('reads the pane, snap, overview, arrange and history ops', () => {
    for (const name of ['focus', 'minimize', 'restore', 'maximize', 'close'])
      expect(op({ op: name, pane: 'p1' })).toEqual({ op: name, pane: 'p1' });
    expect(op({ op: 'minimize', pane: 'p1', from: RECT })).toEqual({
      op: 'minimize',
      pane: 'p1',
      from: RECT,
    });
    expect(op({ op: 'snap', pane: 'p1', zone: 'tl' })).toEqual({
      op: 'snap',
      pane: 'p1',
      zone: 'tl',
    });
    expect(op({ op: 'overview', on: true })).toEqual({
      op: 'overview',
      on: true,
    });
    expect(op({ op: 'desktop', on: false })).toEqual({
      op: 'desktop',
      on: false,
    });
    expect(op({ op: 'arrange', mode: 'halves' })).toEqual({
      op: 'arrange',
      mode: 'halves',
    });
    expect(op({ op: 'undo' })).toEqual({ op: 'undo' });
  });

  it('reads restore-layout and drops windows it cannot read', () => {
    expect(
      op({
        op: 'restore-layout',
        focused: 1.7,
        order: [2, 0, 9, 1.5, 1],
        windows: [
          { href: '/mail', rect: RECT, state: 'normal', snap: 'none' },
          {
            href: '/tasks',
            rect: RECT,
            restore: RECT,
            state: 'max',
            snap: 'left',
          },
          { href: '/x', rect: { left: 'a' }, state: 'normal', snap: 'none' },
          { href: '/y', rect: RECT, state: 'gone', snap: 'none' },
          { href: 'https://example.invalid', state: 'normal', snap: 'none' },
        ],
      })
    ).toEqual({
      op: 'restore-layout',
      focused: 1,
      order: [2, 0, 1],
      windows: [
        { href: '/mail', rect: RECT, state: 'normal', snap: 'none' },
        {
          href: '/tasks',
          rect: RECT,
          restore: RECT,
          state: 'max',
          snap: 'left',
        },
        { href: '/x', state: 'normal', snap: 'none' },
      ],
    });
  });

  it('rejects other types, unknown ops and missing fields', () => {
    expect(asWindowOp({ type: 'other', op: 'undo' })).toBeUndefined();
    expect(asWindowOp(null)).toBeUndefined();
    expect(op({ op: 'fly' })).toBeUndefined();
    expect(op({ op: 'open' })).toBeUndefined();
    expect(
      op({ op: 'route', path: 'https://example.invalid' })
    ).toBeUndefined();
    expect(op({ op: 'native', view: 'mail' })).toBeUndefined();
    expect(op({ op: 'focus' })).toBeUndefined();
    expect(op({ op: 'snap', pane: 'p1', zone: 'middle' })).toBeUndefined();
    expect(op({ op: 'overview', on: 'yes' })).toBeUndefined();
    expect(op({ op: 'arrange', mode: 'spiral' })).toBeUndefined();
    expect(op({ op: 'restore-layout', windows: 'none' })).toBeUndefined();
  });

  it('drops a launcher box it cannot read', () => {
    expect(op({ op: 'open', viewId: 'mail', from: { left: 1 } })).toEqual({
      op: 'open',
      viewId: 'mail',
      newWindow: false,
    });
  });
});

describe('asWindowsMessage', () => {
  it('reads the windows and drops the ones it cannot read', () => {
    const win = {
      pane: 'p1',
      viewId: 'mail',
      title: 'Email',
      href: '/mail',
      rect: RECT,
      state: 'normal',
      snap: 'none',
      active: true,
      z: 0,
    };
    expect(
      asWindowsMessage({
        type: VARIANT_WINDOWS,
        windows: [win, { ...win, pane: 3 }, { ...win, z: 'top' }],
        overview: true,
        seq: 4,
      })
    ).toEqual({
      type: VARIANT_WINDOWS,
      windows: [win],
      overview: true,
      seq: 4,
    });
  });

  it("reads a fitted window's place before the fit, and drops a broken one", () => {
    const win = {
      pane: 'p1',
      href: '/mail',
      rect: RECT,
      state: 'max',
      snap: 'none',
      z: 0,
    };
    const unfit = { rect: RECT, restore: RECT, state: 'normal', snap: 'tl' };
    const read = (value: unknown) =>
      asWindowsMessage({
        type: VARIANT_WINDOWS,
        windows: [{ ...win, unfit: value }],
      })?.windows[0];
    expect(read(unfit)?.unfit).toEqual(unfit);
    expect(read({ ...unfit, snap: 'up' })).not.toHaveProperty('unfit');
    expect(read(null)).not.toHaveProperty('unfit');
  });

  it('reads "show desktop" only when it is on', () => {
    const read = (desktop: unknown) =>
      asWindowsMessage({ type: VARIANT_WINDOWS, windows: [], desktop, seq: 1 });
    expect(read(true)?.desktop).toBe(true);
    expect(read('yes')).not.toHaveProperty('desktop');
  });

  it('rejects other messages', () => {
    expect(asWindowsMessage({ type: VARIANT_WINDOWS })).toBeUndefined();
    expect(asWindowsMessage({ type: 'x', windows: [] })).toBeUndefined();
  });
});

describe('asKeyMessage', () => {
  const key = (fields: object) =>
    asKeyMessage({ type: VARIANT_KEY, ...fields });

  it('reads the window keys', () => {
    expect(key({ key: 'cycle', back: true })).toEqual({
      key: 'cycle',
      back: true,
    });
    expect(key({ key: 'cycle' })).toEqual({ key: 'cycle', back: false });
    expect(key({ key: 'snap', dir: 'left' })).toEqual({
      key: 'snap',
      dir: 'left',
    });
    expect(key({ key: 'cycle-end' })).toEqual({ key: 'cycle-end' });
    for (const name of ['minimize', 'close', 'overview', 'desktop'])
      expect(key({ key: name })).toEqual({ key: name });
  });

  it('reads Alt+Shift+D from a frame', () => {
    expect(key({ key: 'demo' })).toEqual({ key: 'demo' });
  });

  it('keeps reading the tab keys and rejects the rest', () => {
    expect(key({ key: 'tab', n: 3 })).toEqual({ key: 'tab', n: 3 });
    expect(key({ key: 'escape' })).toEqual({ key: 'escape' });
    expect(key({ key: 'snap', dir: 'sideways' })).toBeUndefined();
    expect(key({ key: 'tab', n: 12 })).toBeUndefined();
    expect(key({ key: 'jump' })).toBeUndefined();
  });
});

describe('asWindowTrace', () => {
  const TRACEPARENT = '00-0123456789abcdef0123456789abcdef-0123456789abcdef-01';

  it('reads the trace from the envelope, never from the op', () => {
    const data = {
      type: VARIANT_WINDOW,
      op: 'open',
      viewId: 'mail',
      trace: { traceparent: TRACEPARENT, prefix: 'warmthunder' },
    };
    expect(asWindowTrace(data)).toEqual({
      traceparent: TRACEPARENT,
      prefix: 'warmthunder',
    });
    expect(asWindowOp(data)).not.toHaveProperty('trace');
  });

  it('rejects a malformed trace or another message', () => {
    const trace = (value: unknown) =>
      asWindowTrace({ type: VARIANT_WINDOW, op: 'undo', trace: value });
    expect(trace(undefined)).toBeUndefined();
    expect(trace({ traceparent: 'nope', prefix: 'kit' })).toBeUndefined();
    expect(
      trace({ traceparent: TRACEPARENT, prefix: 'Kit Name' })
    ).toBeUndefined();
    expect(
      asWindowTrace({
        type: VARIANT_WINDOWS,
        trace: { traceparent: TRACEPARENT, prefix: 'kit' },
      })
    ).toBeUndefined();
  });
});
