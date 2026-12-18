/**
 * The window desktop as the shell drives it: launcher clicks and Shift
 * clicks, Alt keys and Escape, kit views as windows, the window cycle,
 * and the saved windows: put back, saved again, laid out by a link and
 * kept under the soft cap.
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
import { DEMO_UI_THEME_KEY } from '../ui-request';
import { loadDesk, loadSaved, SCHEMA, STORAGE_KEY } from './state';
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

function renderShell() {
  render(() => (
    <WarmthunderShell
      variant="warmthunder"
      kit="warmthunder"
      layout="windows"
      onExit={() => undefined}
    />
  ));
}

/** A saved desk: Mail snapped left, Tasks right, Mail in front. */
function saveTwoWindows() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      schema: SCHEMA,
      windows: {
        desk: {
          windows: [
            { id: 'mail', href: '/mail', state: 'normal', snap: 'left' },
            { id: 'tasks', href: '/tasks', state: 'normal', snap: 'right' },
          ],
          order: [1, 0],
          focused: 0,
        },
      },
    })
  );
}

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
  it('opens in the colour mode the kit link named, once, and keeps it', () => {
    localStorage.setItem(DEMO_UI_THEME_KEY, 'dark');
    mount();

    const root = document.querySelector('[data-wt-root]');
    expect(root?.getAttribute('data-theme')).toBe('dark');
    expect(loadSaved(localStorage).settings.theme).toBe('dark');
    expect(localStorage.getItem(DEMO_UI_THEME_KEY)).toBeNull();
  });

  it("follows the system for a kit link's system mode", () => {
    localStorage.setItem(DEMO_UI_THEME_KEY, 'system');
    mount();

    expect(loadSaved(localStorage).settings.theme).toBe('auto');
  });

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

  it('opens a kit view as a window of the frame, and shows it again', () => {
    mount();
    report([win('p1', 'mail', { active: true })]);
    fireEvent.click(entry('board'));
    expect(ops()).toEqual([{ op: 'native', view: 'board' }]);
    // No panel over the frame: the view is a Macro pane there.
    expect(
      screen.queryByRole('region', { name: tabMeta('board').label() })
    ).toBeNull();
    report([
      win('p1', 'mail'),
      {
        ...win('p2', 'board', { active: true }),
        viewId: undefined,
        native: 'board',
        href: '/wt-native/board',
      },
    ]);
    expect(entry('board').getAttribute('data-run')).toBe('front');
    frame.posted.length = 0;
    fireEvent.click(entry('mail'));
    expect(ops()).toEqual([{ op: 'open', viewId: 'mail', newWindow: false }]);
  });

  it('starts at the saved windows and puts their boxes back after the first nav', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: SCHEMA,
        windows: {
          active: 'mail',
          desk: {
            windows: [
              { id: 'mail', href: '/mail', state: 'normal', snap: 'left' },
              {
                id: 'board',
                href: '/wt-native/board',
                rect: { left: 0.5, top: 0.1, width: 0.4, height: 0.6 },
                state: 'normal',
                snap: 'none',
              },
            ],
            order: [1, 0],
            focused: 0,
          },
        },
      })
    );
    render(() => (
      <WarmthunderShell
        variant="warmthunder"
        kit="warmthunder"
        layout="windows"
        onExit={() => undefined}
      />
    ));
    expect(frame.props?.route).toBe('/mail/~/wt-native/board');
    expect(ops()).toEqual([]);
    frame.props?.onNav?.(NAV);
    expect(ops()).toEqual([
      {
        op: 'restore-layout',
        windows: [
          { href: '/mail', state: 'normal', snap: 'left' },
          {
            href: '/wt-native/board',
            rect: { left: 0.5, top: 0.1, width: 0.4, height: 0.6 },
            state: 'normal',
            snap: 'none',
          },
        ],
        order: [1, 0],
        focused: 0,
      },
    ]);
  });

  it('saves the windows once the saved ones are back, a moment after a change', () => {
    vi.useFakeTimers();
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: SCHEMA,
        windows: {
          desk: {
            windows: [
              { id: 'mail', href: '/mail', state: 'max', snap: 'none' },
            ],
          },
        },
      })
    );
    mount();
    // A report that is not the saved desk yet: nothing is saved over it.
    report([win('p1', 'mail', { active: true })]);
    vi.advanceTimersByTime(1000);
    expect(loadDesk(localStorage).windows[0]?.state).toBe('max');
    report([win('p1', 'mail', { active: true, state: 'max' })]);
    report([
      win('p1', 'mail', { state: 'max' }),
      win('p2', 'tasks', { active: true, snap: 'right' }),
    ]);
    vi.advanceTimersByTime(299);
    expect(loadDesk(localStorage).windows).toHaveLength(1);
    vi.advanceTimersByTime(1);
    const saved = loadDesk(localStorage);
    expect(saved.windows).toMatchObject([
      { id: 'mail', href: '/mail', state: 'max' },
      { id: 'tasks', href: '/tasks', snap: 'right' },
    ]);
    expect(saved.focused).toBe(1);
  });

  it('lays out the windows a link names', () => {
    history.replaceState(
      null,
      '',
      '/?wt-intro=0&wt-windows=tasks,calendar&wt-layout=halves'
    );
    render(() => (
      <WarmthunderShell
        variant="warmthunder"
        kit="warmthunder"
        layout="windows"
        onExit={() => undefined}
      />
    ));
    // Each window at its module's home route, in the order named.
    expect(frame.props?.route).toMatch(/^\/tasks\/~\/calendar/);
    frame.props?.onNav?.(NAV);
    expect(ops()).toMatchObject([
      {
        op: 'restore-layout',
        windows: [
          { href: '/tasks', state: 'normal', snap: 'left' },
          { state: 'normal', snap: 'right' },
        ],
        order: [1, 0],
        focused: 0,
      },
    ]);
    expect(loadDesk(localStorage).windows.map((each) => each.id)).toEqual([
      'tasks',
      'calendar',
    ]);
  });

  it('sends the saved windows again after a frame reload before the first nav', () => {
    vi.useFakeTimers();
    saveTwoWindows();
    renderShell();
    // The frame loads again before its bridge ever reported.
    frame.props?.onReload();
    frame.props?.onNav?.(NAV);
    expect(ops()).toMatchObject([{ op: 'restore-layout', focused: 0 }]);
    // The windows come back placed fresh: nothing is saved over the desk.
    report([win('p1', 'mail', { active: true }), win('p2', 'tasks')]);
    vi.advanceTimersByTime(1000);
    expect(loadDesk(localStorage).windows[0]?.snap).toBe('left');
  });

  it('starts a link desk at the same kit view routes after a phone restart', () => {
    vi.stubGlobal('innerWidth', 390);
    history.replaceState(null, '', '/?wt-intro=0&wt-windows=board,mail');
    renderShell();
    vi.stubGlobal('innerWidth', 1440);
    window.dispatchEvent(new Event('resize'));
    expect(frame.props?.route).toBe('/wt-native/board/~/mail');
  });

  it('brings the module the phone showed to the front of the desk after a restart', () => {
    saveTwoWindows();
    vi.stubGlobal('innerWidth', 390);
    renderShell();
    frame.props?.onNav?.(NAV);
    fireEvent.click(
      document.querySelector('[data-wt-tab="tasks"]') as HTMLElement
    );
    frame.posted.length = 0;
    vi.stubGlobal('innerWidth', 1440);
    window.dispatchEvent(new Event('resize'));
    frame.props?.onNav?.(NAV);
    expect(ops()).toMatchObject([{ op: 'restore-layout', focused: 1 }]);
  });

  it('keeps the saved desk when a link names no window it can route', () => {
    saveTwoWindows();
    history.replaceState(null, '', '/?wt-intro=0&wt-windows=foo');
    renderShell();
    expect(loadDesk(localStorage).windows.map((each) => each.id)).toEqual([
      'mail',
      'tasks',
    ]);
    expect(frame.props?.route).toBe('/mail/~/tasks');
  });

  it('saves the last window change at once when the window turns phone width', () => {
    mount();
    report([
      win('p1', 'mail'),
      win('p2', 'tasks', { active: true, snap: 'right' }),
    ]);
    vi.stubGlobal('innerWidth', 390);
    window.dispatchEvent(new Event('resize'));
    expect(loadDesk(localStorage).windows).toMatchObject([
      { id: 'mail' },
      { id: 'tasks', snap: 'right' },
    ]);
  });

  it('asks to close the least recently used minimized window at the soft cap', () => {
    mount();
    const many = Array.from({ length: 8 }, (_, index) =>
      win(`p${index}`, index % 2 ? 'mail' : 'tasks', {
        state: index < 2 ? 'min' : 'normal',
        active: index === 7,
      })
    );
    report(many);
    entry('calendar').focus();
    fireEvent.click(entry('calendar'));
    expect(ops()).toEqual([]);
    const prompt = screen.getByRole('alertdialog');
    expect(prompt.textContent).toContain('8 windows are open');
    const close = prompt.querySelector(
      '[data-wt-desk-cap-close]'
    ) as HTMLElement;
    expect(document.activeElement).toBe(close);
    fireEvent.click(close);
    expect(document.activeElement).toBe(entry('calendar'));
    expect(ops()).toEqual([
      { op: 'close', pane: 'p0' },
      { op: 'open', viewId: 'calendar', newWindow: false },
    ]);
    expect(screen.queryByRole('alertdialog')).toBeNull();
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

describe('the address', () => {
  function mountKit(variant: 'warmthunder' | 'warmthunder-tabs') {
    render(() => (
      <WarmthunderShell
        variant={variant}
        kit="warmthunder"
        layout={variant === 'warmthunder' ? 'windows' : 'tabs'}
        onExit={() => undefined}
      />
    ));
    // The frame reports the module it shows: the one the kit started it at.
    const shown = frame.props?.route.split('/')[1];
    frame.props?.onNav?.({ ...NAV, active: shown ?? NAV.active });
  }

  it('keeps the tab layout in the route hash query and opens it again in a fresh browser', () => {
    history.replaceState(
      null,
      '',
      '/?demo-ui=warmthunder-tabs#/variants/warmthunder-tabs?wt-intro=0&x=1'
    );
    localStorage.setItem(DEMO_UI_THEME_KEY, 'dark');
    mountKit('warmthunder-tabs');
    // The kit as saved plus the link's colour mode; wt-intro has gone.
    expect(location.hash).toBe('#/variants/warmthunder-tabs?x=1&wt-theme=dark');

    fireEvent.click(entry('tasks'));
    expect(location.search).toBe('?demo-ui=warmthunder-tabs');
    expect(location.hash).toBe(
      '#/variants/warmthunder-tabs?x=1&wt-tab=tasks&wt-theme=dark'
    );
    const copied = location.href;

    // The copied address in another browser: the same tab, the same theme.
    cleanup();
    localStorage.clear();
    history.replaceState(null, '', copied);
    mountKit('warmthunder-tabs');
    expect(loadSaved(localStorage).tabs.active).toBe('tasks');
    expect(loadSaved(localStorage).settings.theme).toBe('dark');
    expect(
      document.querySelector('[data-wt-root]')?.getAttribute('data-theme')
    ).toBe('dark');
    expect(location.href).toBe(copied);
  });

  it('writes nothing for a kit as it comes', () => {
    history.replaceState(null, '', '/#/variants/warmthunder-tabs');
    const replace = vi.spyOn(history, 'replaceState');
    mountKit('warmthunder-tabs');
    expect(replace).not.toHaveBeenCalled();
    expect(location.hash).toBe('#/variants/warmthunder-tabs');
  });

  it('moves parameters before the hash into the hash query', () => {
    history.replaceState(
      null,
      '',
      '/?demo-ui=warmthunder-tabs&wt-intro=0&wt-tab=calendar#/variants/warmthunder-tabs'
    );
    mountKit('warmthunder-tabs');
    expect(location.search).toBe('?demo-ui=warmthunder-tabs');
    expect(location.hash).toBe('#/variants/warmthunder-tabs?wt-tab=calendar');
  });

  it('names the saved desk, and a reload of that address keeps its boxes', () => {
    saveTwoWindows();
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    saved.windows.desk.windows[0].rect = {
      left: 0.1,
      top: 0.1,
      width: 0.4,
      height: 0.5,
    };
    saved.windows.desk.windows[0].restore = saved.windows.desk.windows[0].rect;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    history.replaceState(null, '', '/#/variants/warmthunder?wt-intro=0');
    mountKit('warmthunder');
    expect(location.hash).toBe(
      '#/variants/warmthunder?wt-windows=mail,tasks&wt-layout=halves'
    );

    // A reload of the same address puts the saved desk back as it was.
    cleanup();
    const before = loadDesk(localStorage);
    mountKit('warmthunder');
    expect(loadDesk(localStorage)).toEqual(before);
    expect(loadDesk(localStorage).windows[0]?.restore).toBeDefined();

    // In a fresh browser the address lays the same windows out.
    cleanup();
    localStorage.clear();
    mountKit('warmthunder');
    const desk = loadDesk(localStorage);
    expect(desk.windows.map((win) => [win.id, win.snap])).toEqual([
      ['mail', 'left'],
      ['tasks', 'right'],
    ]);
    expect(desk.windows[desk.focused]?.id).toBe('mail');
  });

  it('leaves the address alone off its route', () => {
    saveTwoWindows();
    history.replaceState(null, '', '/?wt-intro=0#/mail');
    mountKit('warmthunder');
    expect(location.search).toBe('?wt-intro=0');
    expect(location.hash).toBe('#/mail');
  });
});

describe('the introduction on the window desktop', () => {
  const step = () =>
    document.querySelector('[data-wt-intro]')?.getAttribute('data-step');

  it('calms the desk, flies Mail in, snaps Calendar beside it, then the board and the overview', () => {
    vi.useFakeTimers();
    history.replaceState(null, '', '/?wt-intro=1');
    mount();
    expect(step()).toBe('calm');
    // A window the frame brings up while the desk is calm goes quietly.
    report([win('p1', 'tasks', { active: true })]);
    expect(ops()).toEqual([{ op: 'minimize', pane: 'p1' }]);
    report([win('p1', 'tasks', { state: 'min' })]);
    frame.posted.length = 0;

    vi.advanceTimersByTime(2400);
    expect(step()).toBe('rail');
    vi.advanceTimersByTime(2600);
    expect(step()).toBe('window');
    expect(ops()).toEqual([{ op: 'open', viewId: 'mail', newWindow: false }]);
    frame.posted.length = 0;
    // The clock waits for the frame's report of Mail's window.
    vi.advanceTimersByTime(4000);
    expect(step()).toBe('window');
    report([
      win('p1', 'tasks', { state: 'min' }),
      win('p2', 'mail', { active: true }),
    ]);
    vi.advanceTimersByTime(2200);
    expect(step()).toBe('beside');
    expect(ops()).toEqual([
      { op: 'open', viewId: 'calendar', newWindow: false },
    ]);
    frame.posted.length = 0;
    report([
      win('p1', 'tasks', { state: 'min' }),
      win('p2', 'mail'),
      win('p3', 'calendar', { active: true }),
    ]);
    expect(ops()).toEqual([
      { op: 'snap', pane: 'p3', zone: 'right' },
      { op: 'snap', pane: 'p2', zone: 'left' },
    ]);
    frame.posted.length = 0;

    vi.advanceTimersByTime(2600);
    expect(step()).toBe('native');
    expect(ops()).toEqual([{ op: 'native', view: 'board' }]);
    frame.posted.length = 0;
    // A window that never comes holds its step no longer than the wait.
    vi.advanceTimersByTime(5000 + 3200);
    expect(step()).toBe('overview');
    expect(ops()).toEqual([{ op: 'overview', on: true }]);
    vi.advanceTimersByTime(2400);
    expect(step()).toBe('done');

    fireEvent.click(screen.getByRole('button', { name: 'Keep these windows' }));
    expect(document.querySelector('[data-wt-intro]')).toBeNull();
  });

  it('starts empty from the last card', () => {
    vi.useFakeTimers();
    history.replaceState(null, '', '/?wt-intro=1');
    mount();
    vi.advanceTimersByTime(2400 + 2600);
    report([
      win('p1', 'mail'),
      win('p2', 'calendar'),
      { ...win('p3', 'board', { active: true }), native: 'board' },
    ]);
    vi.advanceTimersByTime(2200 + 2600 + 3200 + 2400);
    expect(step()).toBe('done');
    frame.posted.length = 0;
    fireEvent.click(screen.getByRole('button', { name: 'Start empty' }));
    expect(ops()).toEqual([
      { op: 'minimize', pane: 'p1' },
      { op: 'minimize', pane: 'p2' },
      { op: 'minimize', pane: 'p3' },
    ]);
    expect(document.querySelector('[data-wt-intro]')).toBeNull();
  });

  it('ends on Escape and keeps the windows it opened', () => {
    vi.useFakeTimers();
    history.replaceState(null, '', '/?wt-intro=1');
    mount();
    vi.advanceTimersByTime(2400 + 2600);
    report([win('p2', 'mail', { active: true })]);
    frame.posted.length = 0;
    press({ key: 'Escape', code: 'Escape' });
    expect(document.querySelector('[data-wt-intro]')).toBeNull();
    expect(ops()).toEqual([]);
  });
});

describe('the phone Windows sheet', () => {
  const cards = () =>
    [...document.querySelectorAll('[data-wt-window-card]')].map(
      (card) => (card as HTMLElement).dataset.wtWindowCard
    );
  const openSheet = () =>
    fireEvent.click(document.querySelector('[data-wt-more]') as HTMLElement);
  const closeButton = (id: string) =>
    document.querySelector(
      `[data-wt-window-card="${id}"] .wt-window-card-close`
    ) as HTMLElement | null;

  it('drops the card of the window showing and shows the next', () => {
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal ??= function (
      this: HTMLDialogElement
    ) {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
    vi.stubGlobal('innerWidth', 390);
    renderShell();
    frame.props?.onNav?.(NAV);
    fireEvent.click(
      document.querySelector('[data-wt-tab="mail"]') as HTMLElement
    );
    fireEvent.click(
      document.querySelector('[data-wt-tab="tasks"]') as HTMLElement
    );
    openSheet();
    expect(cards()).toEqual(['tasks', 'mail']);
    fireEvent.click(closeButton('tasks') as HTMLElement);
    if (!document.querySelector('[data-wt-window-card]')) openSheet();
    expect(cards()).toEqual(['mail']);
    expect(
      document.querySelector(
        '[data-wt-window-card="mail"] [aria-current="page"]'
      )
    ).not.toBeNull();
    // The only card left has no ×: there is nothing to show after it.
    expect(closeButton('mail')).toBeNull();
  });
});
