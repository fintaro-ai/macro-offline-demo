/**
 * The window desktop as the shell drives it: launcher clicks and Shift
 * clicks, Alt keys and Escape, the kit view's panel and the window cycle.
 * The live frame is a stand-in that records what the page posts to it and
 * lets the test answer with the frame's reports (`VARIANT_NAV`,
 * `VARIANT_WINDOWS`, `VARIANT_KEY`).
 */
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  VARIANT_NAV,
  VARIANT_VIEW,
  VARIANT_WINDOW,
  VARIANT_WINDOWS,
  type VariantKey,
  type VariantNavMessage,
  type VariantWindowInfo,
  type VariantWindowsMessage,
} from '../frame-messages';
import type { LiveFrameProps } from '../kit/live-frame';
import { tabMeta } from './tabs';

type FrameHooks = {
  props?: LiveFrameProps;
  posted: Record<string, unknown>[];
};

const frame = vi.hoisted((): FrameHooks => ({ posted: [] }));

vi.mock('../kit/live-frame', () => ({
  LiveFrame: (props: LiveFrameProps) => {
    frame.props = props;
    props.connect?.((message: object) => {
      frame.posted.push(message as Record<string, unknown>);
    });
    return <div data-testid="live-frame" />;
  },
}));
vi.mock('../frame-env', () => ({
  startVariantBridge: () => ({
    onApplied: () => () => undefined,
    stop: () => undefined,
  }),
}));
vi.mock('../../store/current', () => ({ getDemoStore: () => ({}) }));
// Macro's own look: no brand kit applied.
vi.mock('../../studio/engine/store', () => ({
  useBrandStudio: () => ({
    fonts: () => [],
    activeKit: () => ({ id: 'macro', status: 'original' }),
  }),
}));
vi.mock('./native-views', () => ({
  NativeView: (props: { view: string }) => (
    <div data-testid={`native-${props.view}`} />
  ),
}));

const { WarmthunderShell } = await import('./shell');

const NAV: VariantNavMessage = {
  type: VARIANT_NAV,
  items: [
    { id: 'mail', href: '/mail' },
    { id: 'tasks', href: '/tasks' },
    { id: 'calendar', href: '/calendar' },
  ],
  active: 'mail',
  unread: {},
};

let seq = 0;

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
    rect: { left: 0, top: 0, width: 600, height: 400 },
    state: 'normal',
    snap: 'none',
    active: false,
    z: 0,
    ...patch,
  };
}

/** The frame reports its windows, back to front. */
function report(windows: VariantWindowInfo[]) {
  seq += 1;
  const message: VariantWindowsMessage = {
    type: VARIANT_WINDOWS,
    windows: windows.map((each, z) => ({ ...each, z })),
    overview: false,
    seq,
  };
  frame.props?.onWindows?.(message);
}

/** The window ops the page sent the frame, without their launcher boxes. */
function ops(): Record<string, unknown>[] {
  return frame.posted
    .filter((message) => message.type === VARIANT_WINDOW)
    .map(({ type: _type, from: _from, trace: _trace, ...op }) => op);
}

const press = (init: KeyboardEventInit, type = 'keydown') =>
  window.dispatchEvent(new KeyboardEvent(type, { bubbles: true, ...init }));
const altKey = (code: string, shiftKey = false) =>
  press({ code, key: code, altKey: true, shiftKey });

const entry = (id: string) =>
  document.querySelector(`[data-kit-launch="${id}"]`) as HTMLElement;

function mount() {
  render(() => (
    <WarmthunderShell
      variant="warmthunder"
      kit="warmthunder"
      layout="windows"
      onExit={() => undefined}
    />
  ));
  // The frame's bridge is alive: held messages go out from here.
  frame.props?.onNav?.(NAV);
  frame.posted.length = 0;
}

beforeEach(() => {
  seq = 0;
  frame.posted.length = 0;
  frame.props = undefined;
  localStorage.clear();
  history.replaceState(null, '', '/?wt-intro=0');
  vi.stubGlobal('innerWidth', 1440);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the window desktop', () => {
  it('opens a window, raises one behind and opens another on Shift', () => {
    mount();
    report([win('p1', 'mail', { active: true })]);
    fireEvent.click(entry('tasks'));
    expect(ops()).toEqual([{ op: 'open', viewId: 'tasks', newWindow: false }]);
    report([win('p1', 'mail'), win('p2', 'tasks', { active: true })]);
    frame.posted.length = 0;
    fireEvent.click(entry('mail'));
    expect(ops()).toEqual([{ op: 'open', viewId: 'mail', newWindow: false }]);
    frame.posted.length = 0;
    fireEvent.click(entry('mail'), { shiftKey: true });
    expect(ops()).toEqual([{ op: 'open', viewId: 'mail', newWindow: true }]);
  });

  it('sends the module in front home on a second press', () => {
    mount();
    report([win('p1', 'mail', { active: true })]);
    fireEvent.click(entry('mail'));
    expect(ops()).toEqual([]);
    expect(frame.posted).toContainEqual({ type: VARIANT_VIEW, viewId: 'mail' });
  });

  it('marks the launcher from the windows and follows the window in front', () => {
    mount();
    report([
      win('p1', 'mail', { state: 'min' }),
      win('p2', 'tasks', { active: true }),
    ]);
    expect(entry('tasks').getAttribute('aria-current')).toBe('page');
    expect(entry('tasks').getAttribute('data-run')).toBe('front');
    expect(entry('mail').getAttribute('data-run')).toBe('min');
    expect(entry('mail').getAttribute('aria-label')).toContain(
      '1 window minimized'
    );
  });

  it('opens launcher entry n on Alt+n', () => {
    mount();
    report([win('p1', 'mail', { active: true })]);
    altKey('Digit2');
    expect(ops()).toEqual([{ op: 'open', viewId: 'tasks', newWindow: false }]);
  });

  it('closes the kit view panel when a window comes forward', () => {
    mount();
    report([win('p1', 'mail', { active: true })]);
    fireEvent.click(entry('board'));
    expect(
      screen.getByRole('region', { name: tabMeta('board').label() })
    ).toBeTruthy();
    fireEvent.click(entry('tasks'));
    expect(
      screen.queryByRole('region', { name: tabMeta('board').label() })
    ).toBeNull();
  });

  it('closes the kit view panel on Escape and on a second press', () => {
    mount();
    report([win('p1', 'mail', { active: true })]);
    const panel = () =>
      screen.queryByRole('region', { name: tabMeta('board').label() });
    fireEvent.click(entry('board'));
    expect(panel()).toBeTruthy();
    press({ key: 'Escape', code: 'Escape' });
    expect(panel()).toBeNull();
    fireEvent.click(entry('board'));
    fireEvent.click(entry('board'));
    expect(panel()).toBeNull();
    // A window key brings the windows forward: the panel goes too.
    fireEvent.click(entry('board'));
    altKey('KeyM');
    expect(panel()).toBeNull();
    expect(ops()).toEqual([{ op: 'minimize', pane: 'p1' }]);
  });

  it('steps the strip on Alt+` and focuses only the window chosen on release', () => {
    mount();
    // Back to front: the window in front last, a minimized one, another.
    report([
      win('p3', 'calendar'),
      win('p2', 'tasks', { state: 'min' }),
      win('p1', 'mail', { active: true }),
    ]);
    // Most recently used: p1 (front), then p2, then p3.
    altKey('Backquote');
    altKey('Backquote');
    expect(ops()).toEqual([]);
    expect(document.querySelector('.wt-cycle')).not.toBeNull();
    press({ code: 'AltLeft', key: 'Alt' }, 'keyup');
    expect(ops()).toEqual([{ op: 'focus', pane: 'p3' }]);
    expect(document.querySelector('.wt-cycle')).toBeNull();
  });

  it('drops the strip on Escape without focusing anything', () => {
    mount();
    report([win('p2', 'tasks'), win('p1', 'mail', { active: true })]);
    altKey('Backquote');
    press({ key: 'Escape', code: 'Escape', altKey: true });
    press({ code: 'AltLeft', key: 'Alt' }, 'keyup');
    expect(ops()).toEqual([]);
  });

  it('commits the cycle when the frame reports Alt let go', () => {
    mount();
    report([win('p2', 'tasks'), win('p1', 'mail', { active: true })]);
    const fromFrame = (key: VariantKey) => frame.props?.onKey?.(key);
    fromFrame({ key: 'cycle', back: false });
    expect(ops()).toEqual([]);
    fromFrame({ key: 'cycle-end' });
    expect(ops()).toEqual([{ op: 'focus', pane: 'p2' }]);
  });

  it('commits the cycle after the page loses focus with Alt held', () => {
    vi.useFakeTimers();
    mount();
    report([win('p2', 'tasks'), win('p1', 'mail', { active: true })]);
    altKey('Backquote');
    window.dispatchEvent(new Event('blur'));
    expect(ops()).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(ops()).toEqual([{ op: 'focus', pane: 'p2' }]);
  });

  it('maximizes the window in front for Focus and restores it after', () => {
    mount();
    report([win('p1', 'mail', { active: true })]);
    altKey('KeyF');
    expect(ops()).toEqual([{ op: 'maximize', pane: 'p1' }]);
    report([win('p1', 'mail', { active: true, state: 'max' })]);
    frame.posted.length = 0;
    press({ key: 'Escape', code: 'Escape' });
    expect(ops()).toEqual([{ op: 'restore', pane: 'p1' }]);
  });
});
