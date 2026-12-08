import { createRoot } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  VARIANT_COMMAND,
  VARIANT_NAV,
  VARIANT_ROUTE,
  VARIANT_VIEW,
  VARIANT_WINDOW,
  VARIANT_WINDOWS,
  type VariantNavMessage,
  type VariantWindowInfo,
  type VariantWindowsMessage,
} from '../frame-messages';
import {
  createFrameEngine,
  type FrameEngine,
  type FrameEngineOptions,
  restartRoute,
  SWITCH_LIMIT_MS,
} from './frame-engine';

type RecordedSpan = {
  name: string;
  attrs: Record<string, unknown>;
  ended: boolean;
};

const spans: RecordedSpan[] = [];

vi.mock('@macro-inc/observability', () => ({
  Telemetry: {
    span: (name: string) => {
      const span: RecordedSpan = { name, attrs: {}, ended: false };
      spans.push(span);
      return {
        setAttr: (key: string, value: unknown) => {
          span.attrs[key] = value;
        },
        event: () => {},
        end: () => {
          span.ended = true;
        },
      };
    },
  },
}));

const LIVE = ['mail', 'tasks', 'calendar'];

function navOf(active: string): VariantNavMessage {
  return {
    type: VARIANT_NAV,
    items: LIVE.map((id) => ({ id, href: `/${id}` })),
    active,
    unread: {},
  };
}

type Harness = {
  engine: FrameEngine;
  posted: object[];
  idleQueue: (() => void)[];
  dispose: () => void;
};

function harness(overrides: Partial<FrameEngineOptions> = {}): Harness {
  const posted: object[] = [];
  const idleQueue: (() => void)[] = [];
  let dispose = () => {};
  const engine = createRoot((done) => {
    dispose = done;
    return createFrameEngine({
      spanPrefix: 'kit',
      startAt: 'mail',
      route: '/mail',
      phone: false,
      isLive: (id) => LIVE.includes(id),
      kindOf: (id) => (LIVE.includes(id) ? 'live' : 'native'),
      liveIds: () => LIVE,
      idle: (run) => {
        idleQueue.push(run);
        return () => {
          const index = idleQueue.indexOf(run);
          if (index >= 0) idleQueue.splice(index, 1);
        };
      },
      ...overrides,
    });
  });
  engine.connect((message) => posted.push(message));
  return { engine, posted, idleQueue, dispose };
}

describe('frame engine', () => {
  beforeEach(() => {
    spans.length = 0;
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts at its first module and route', () => {
    const { engine } = harness();
    expect(engine.at()).toBe('mail');
    expect(engine.start()).toEqual({
      route: '/mail',
      phone: false,
      cause: 'start',
    });
    expect(engine.settled()).toBe(true);
  });

  it('holds messages until the bridge is alive; the latest wins', () => {
    const { engine, posted } = harness();
    engine.show('tasks');
    engine.show('calendar');
    expect(posted).toEqual([]);
    expect(engine.settled()).toBe(false);

    engine.nav(navOf('mail'));
    expect(posted).toEqual([{ type: VARIANT_VIEW, viewId: 'calendar' }]);
    expect(engine.state.pending).toBe('calendar');
    expect(engine.at()).toBe('calendar');
  });

  it('ends a switch when the frame reports the module', () => {
    const { engine } = harness();
    engine.nav(navOf('mail'));
    expect(engine.show('tasks')).toBe(true);
    expect(engine.show('tasks')).toBe(false);
    expect(engine.state.pending).toBe('tasks');

    engine.nav(navOf('tasks'));
    expect(engine.state.pending).toBeUndefined();
    expect(engine.settled()).toBe(true);
    const span = spans.find((entry) => entry.name === 'kit.tab_switch');
    expect(span?.attrs).toMatchObject({
      'tab.id': 'tasks',
      'tab.kind': 'live',
      'tab.from': 'mail',
      'tab.outcome': 'shown',
    });
    expect(span?.ended).toBe(true);
  });

  it('times a switch out after the limit', () => {
    const { engine } = harness();
    engine.nav(navOf('mail'));
    engine.show('tasks');
    vi.advanceTimersByTime(SWITCH_LIMIT_MS);
    expect(engine.state.pending).toBeUndefined();
    expect(spans.at(-1)?.attrs).toMatchObject({
      'tab.outcome': 'timeout',
      timeout: true,
    });
  });

  it('records a switch with nothing to wait for', () => {
    const { engine } = harness();
    engine.instant('board', 'mail');
    expect(spans.at(-1)).toMatchObject({
      name: 'kit.tab_switch',
      attrs: { 'tab.id': 'board', 'tab.outcome': 'native' },
      ended: true,
    });
  });

  it('opens a route in place of a press and sends commands', () => {
    const { engine, posted } = harness();
    engine.nav(navOf('mail'));
    engine.show('tasks', '/tasks/t-1');
    engine.command('search');
    expect(posted).toEqual([
      { type: VARIANT_ROUTE, path: '/tasks/t-1' },
      { type: VARIANT_COMMAND, command: 'search' },
    ]);
  });

  it('preloads only other live modules of a live frame', () => {
    const { engine, posted } = harness();
    engine.preload('tasks');
    expect(posted).toEqual([]);
    engine.nav(navOf('mail'));
    engine.preload('mail');
    engine.preload('board');
    engine.preload('tasks');
    expect(posted).toEqual([
      { type: VARIANT_VIEW, viewId: 'tasks', preload: true },
    ]);
  });

  it('preloads every other module at idle, one at a time, once ready', () => {
    const { engine, posted, idleQueue } = harness();
    engine.nav(navOf('mail'));
    engine.ready();
    expect(engine.state.ready).toBe(true);
    expect(posted).toEqual([]);
    idleQueue.shift()?.();
    idleQueue.shift()?.();
    expect(posted).toEqual([
      { type: VARIANT_VIEW, viewId: 'tasks', preload: true },
      { type: VARIANT_VIEW, viewId: 'calendar', preload: true },
    ]);
    idleQueue.shift()?.();
    expect(idleQueue).toEqual([]);
  });

  it('forgets the frame on a reload and goes back to its first module', () => {
    const { engine, idleQueue } = harness();
    engine.nav(navOf('mail'));
    engine.painted();
    engine.ready();
    engine.show('tasks');
    engine.reload();
    expect(engine.state).toMatchObject({ painted: false, ready: false });
    expect(engine.state.nav).toBeUndefined();
    expect(engine.state.pending).toBeUndefined();
    expect(engine.at()).toBe('mail');
    expect(idleQueue).toEqual([]);
    expect(spans.at(-1)?.attrs['tab.outcome']).toBe('reload');
  });

  it('restarts where the old frame was, or was asked, to be', () => {
    const { engine, posted } = harness();
    engine.nav(navOf('mail'));
    engine.location('/mail/inbox/thread-7');
    engine.restart(true, 'mail', '/mail');
    expect(engine.start()).toEqual({
      route: '/mail/inbox/thread-7',
      phone: true,
      cause: 'layout',
    });
    expect(engine.state.nav).toBeUndefined();

    // The new frame needs its own post: nothing goes to the old one.
    engine.show('tasks', '/tasks/t-1');
    engine.restart(false, 'tasks', '/tasks');
    expect(posted).toEqual([]);
    expect(engine.start().route).toBe('/tasks/t-1');
    expect(engine.at()).toBe('tasks');
  });

  it('ends its switch when disposed', () => {
    const { engine } = harness();
    engine.nav(navOf('mail'));
    engine.show('tasks');
    engine.dispose();
    expect(spans.at(-1)?.attrs['tab.outcome']).toBe('gone');
  });

  it('holds a window operation for the bridge, then posts it', () => {
    const { engine, posted } = harness();
    engine.window({ op: 'focus', pane: 'p1' });
    expect(posted).toEqual([]);
    engine.nav(navOf('mail'));
    expect(posted).toEqual([{ type: VARIANT_WINDOW, op: 'focus', pane: 'p1' }]);
    engine.window({ op: 'overview', on: true });
    expect(posted.at(-1)).toEqual({
      type: VARIANT_WINDOW,
      op: 'overview',
      on: true,
    });
  });

  it('queues window ops apart from a held press, sending all in order', () => {
    const { engine, posted } = harness();
    engine.show('tasks');
    engine.window({ op: 'open', viewId: 'calendar' });
    engine.window({ op: 'focus', pane: 'p1' });
    expect(posted).toEqual([]);
    engine.nav(navOf('mail'));
    expect(posted).toEqual([
      { type: VARIANT_VIEW, viewId: 'tasks' },
      { type: VARIANT_WINDOW, op: 'open', viewId: 'calendar' },
      { type: VARIANT_WINDOW, op: 'focus', pane: 'p1' },
    ]);
    expect(engine.state.pending).toBe('tasks');
  });

  it('drops queued window ops on a reload', () => {
    const { engine, posted } = harness();
    engine.window({ op: 'focus', pane: 'p1' });
    engine.reload();
    engine.nav(navOf('mail'));
    expect(posted).toEqual([]);
  });

  it('keeps the newest window report, back to front, until a reload', () => {
    const { engine } = harness();
    const win = (pane: string, z: number): VariantWindowInfo => ({
      pane,
      viewId: 'mail',
      title: pane,
      href: `/${pane}`,
      state: 'normal',
      snap: 'none',
      active: false,
      z,
      rect: { left: 0, top: 0, width: 0.5, height: 0.5 },
    });
    const report = (
      seq: number,
      windows: VariantWindowInfo[]
    ): VariantWindowsMessage => ({
      type: VARIANT_WINDOWS,
      windows,
      overview: false,
      seq,
    });
    engine.windowsReport(report(2, [win('p2', 1), win('p1', 0)]));
    expect(engine.windows().map((w) => w.pane)).toEqual(['p1', 'p2']);

    engine.windowsReport(report(1, [win('stale', 0)]));
    expect(engine.windows().map((w) => w.pane)).toEqual(['p1', 'p2']);

    engine.windowsReport(report(3, [win('p3', 0)]));
    expect(engine.windows().map((w) => w.pane)).toEqual(['p3']);

    engine.reload();
    expect(engine.windows()).toEqual([]);
  });
});

describe('restartRoute (the window crosses 700 px)', () => {
  const frame = {
    tab: 'mail',
    frameAt: 'mail',
    settled: true,
    location: '/mail/inbox/thread-7',
    href: '/mail',
  };

  it('keeps the route the settled frame showed', () => {
    expect(restartRoute(frame)).toBe('/mail/inbox/thread-7');
  });

  it('starts at the new tab while a switch to it is in flight', () => {
    // The old frame still reports the module being left.
    const leaving = {
      ...frame,
      tab: 'tasks',
      frameAt: 'tasks',
      settled: false,
      href: '/tasks',
    };
    expect(restartRoute(leaving)).toBe('/tasks');
  });

  it('starts at the new tab while its press is held for the bridge', () => {
    expect(
      restartRoute({
        ...frame,
        tab: 'tasks',
        frameAt: 'tasks',
        settled: false,
        location: '',
        href: '/tasks',
      })
    ).toBe('/tasks');
  });

  it('opens a route asked and not yet reported, sent or held', () => {
    expect(
      restartRoute({ ...frame, settled: false, askedRoute: '/mail/drafts' })
    ).toBe('/mail/drafts');
    expect(restartRoute({ ...frame, askedRoute: '/mail/drafts' })).toBe(
      '/mail/drafts'
    );
  });

  it('falls back to the tab when the frame is elsewhere or reported nothing', () => {
    expect(restartRoute({ ...frame, frameAt: 'channels' })).toBe('/mail');
    expect(restartRoute({ ...frame, location: '' })).toBe('/mail');
  });
});
