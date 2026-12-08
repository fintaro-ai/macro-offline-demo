import { Telemetry } from '@macro-inc/observability';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  VARIANT_WINDOW,
  VARIANT_WINDOWS,
  type VariantWindowInfo,
  type VariantWindowsMessage,
} from '../../frame-messages';
import {
  answerWindowOp,
  createWindowsReporter,
  type FloatActions,
  listenForWindowOps,
  moduleOfContent,
  traceWindowPaint,
  WINDOW_PAINT_LIMIT_MS,
} from './float-bridge';

type RecordedSpan = {
  name: string;
  parent?: string;
  attrs: Record<string, unknown>;
  ended: boolean;
  ran: number;
};
const spans: RecordedSpan[] = [];
let remoteParent: string | undefined;

/** Records the frame's spans: a remote parent, then the child span. */
function recordSpans() {
  vi.spyOn(Telemetry, 'remoteContext').mockImplementation(
    (traceparent: string) => ({
      run: <T>(operation: () => T): T => {
        remoteParent = traceparent;
        try {
          return operation();
        } finally {
          remoteParent = undefined;
        }
      },
    })
  );
  vi.spyOn(Telemetry, 'span').mockImplementation(((name: string) => {
    const span: RecordedSpan = {
      name,
      parent: remoteParent,
      attrs: {},
      ended: false,
      ran: 0,
    };
    spans.push(span);
    return {
      setAttr: (key: string, value: unknown) => {
        span.attrs[key] = value;
      },
      run: <T>(operation: () => T): T => {
        span.ran += 1;
        return operation();
      },
      end: () => {
        span.ended = true;
      },
    };
  }) as unknown as typeof Telemetry.span);
}

const TRACE = {
  traceparent: '00-0123456789abcdef0123456789abcdef-0123456789abcdef-01',
  prefix: 'warmthunder',
};

// The real nav list and sidebar pull in Macro's icon set; the lookup only
// needs ids and the content each id opens.
vi.mock('@components/app/sidebar-next/nav-items', () => ({
  SIDEBAR_NEXT_NAV_ITEMS: [
    { id: 'home' },
    { id: 'documents' },
    { id: 'mail' },
    { id: 'calendar' },
    { id: 'agents' },
  ],
}));
vi.mock('@components/app/app-sidebar/sidebar', () => ({
  sidebarContent: (viewId: string) => ({
    type: 'component',
    id: viewId === 'calendar' ? 'calendar-view' : viewId,
  }),
}));

afterEach(() => vi.restoreAllMocks());

function fakeActions(): FloatActions {
  return {
    open: vi.fn(),
    route: vi.fn(),
    focus: vi.fn(),
    minimize: vi.fn(),
    restore: vi.fn(),
    maximize: vi.fn(),
    close: vi.fn(),
    snap: vi.fn(),
    overview: vi.fn(),
    arrange: vi.fn(),
    desktop: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    native: vi.fn(),
    restoreLayout: vi.fn(),
  };
}

describe('answerWindowOp', () => {
  it('runs the matching action', () => {
    const actions = fakeActions();
    expect(answerWindowOp({ op: 'open', viewId: 'mail' }, actions)).toBe(true);
    expect(actions.open).toHaveBeenCalledWith('mail', false, undefined);
    answerWindowOp({ op: 'route', path: '/tasks', newWindow: true }, actions);
    expect(actions.route).toHaveBeenCalledWith('/tasks', true, undefined);
    answerWindowOp({ op: 'snap', pane: 'p2', zone: 'right' }, actions);
    expect(actions.snap).toHaveBeenCalledWith('p2', 'right');
    const from = { left: 4, top: 80, width: 40, height: 40 };
    answerWindowOp({ op: 'minimize', pane: 'p1', from }, actions);
    expect(actions.minimize).toHaveBeenCalledWith('p1', from);
    answerWindowOp({ op: 'open', viewId: 'tasks', from }, actions);
    expect(actions.open).toHaveBeenLastCalledWith('tasks', false, from);
    answerWindowOp({ op: 'arrange', mode: 'tile' }, actions);
    expect(actions.arrange).toHaveBeenCalledWith('tile');
    answerWindowOp({ op: 'overview', on: true }, actions);
    expect(actions.overview).toHaveBeenCalledWith(true);
    answerWindowOp({ op: 'desktop', on: true }, actions);
    expect(actions.desktop).toHaveBeenCalledWith(true);
    expect(answerWindowOp({ op: 'undo' }, actions)).toBe(true);
    expect(actions.undo).toHaveBeenCalled();
    answerWindowOp({ op: 'redo' }, actions);
    expect(actions.redo).toHaveBeenCalled();
  });

  it('opens native windows and puts saved layouts back', () => {
    const actions = fakeActions();
    const from = { left: 4, top: 80, width: 40, height: 40 };
    expect(answerWindowOp({ op: 'native', view: 'board', from }, actions)).toBe(
      true
    );
    expect(actions.native).toHaveBeenCalledWith('board', from);
    const windows = [
      { href: '/mail', state: 'normal' as const, snap: 'left' as const },
    ];
    answerWindowOp(
      { op: 'restore-layout', windows, order: [0], focused: 0 },
      actions
    );
    expect(actions.restoreLayout).toHaveBeenCalledWith(windows, [0], 0);
  });
});

describe('listenForWindowOps', () => {
  it('answers ops from the page around the frame only', () => {
    const actions = fakeActions();
    const stop = listenForWindowOps(actions);
    const data = { type: VARIANT_WINDOW, op: 'focus', pane: 'p1' };
    window.dispatchEvent(
      new MessageEvent('message', {
        data,
        origin: location.origin,
        source: window.parent,
      })
    );
    expect(actions.focus).toHaveBeenCalledWith('p1', undefined);
    window.dispatchEvent(
      new MessageEvent('message', { data, origin: 'https://other.invalid' })
    );
    expect(actions.focus).toHaveBeenCalledTimes(1);
    stop();
    window.dispatchEvent(
      new MessageEvent('message', {
        data,
        origin: location.origin,
        source: window.parent,
      })
    );
    expect(actions.focus).toHaveBeenCalledTimes(1);
  });

  it('tells the caller once each op has been answered', async () => {
    const actions = fakeActions();
    const answered = vi.fn(() => {
      expect(actions.focus).toHaveBeenCalled();
    });
    const stop = listenForWindowOps(actions, answered);
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: VARIANT_WINDOW, op: 'focus', pane: 'p1' },
        origin: location.origin,
        source: window.parent,
      })
    );
    await Promise.resolve();
    expect(answered).toHaveBeenCalledTimes(1);
    stop();
  });
});

describe('traceWindowPaint', () => {
  it('runs the op in a child of the page open, ended once painted', () => {
    spans.length = 0;
    recordSpans();
    const frames: (() => void)[] = [];
    const schedule = (run: () => void) => {
      frames.push(run);
      return () => undefined;
    };
    const answer = vi.fn(() => true);
    traceWindowPaint(TRACE, { op: 'open', viewId: 'mail' }, answer, schedule);
    expect(answer).toHaveBeenCalledTimes(1);
    expect(spans).toEqual([
      {
        name: 'warmthunder.window_paint',
        parent: TRACE.traceparent,
        attrs: { 'window.op': 'open' },
        ended: false,
        ran: 1,
      },
    ]);
    frames.shift()?.();
    expect(spans[0]?.ended).toBe(false);
    frames.shift()?.();
    expect(spans[0]?.ended).toBe(true);
  });

  it('ends at once for an unsupported op, and after the limit unpainted', () => {
    vi.useFakeTimers();
    spans.length = 0;
    recordSpans();
    const never = () => () => undefined;
    traceWindowPaint(TRACE, { op: 'undo' }, () => false, never);
    expect(spans[0]?.attrs['window.supported']).toBe(false);
    expect(spans[0]?.ended).toBe(true);
    traceWindowPaint(TRACE, { op: 'undo' }, () => true, never);
    vi.advanceTimersByTime(WINDOW_PAINT_LIMIT_MS);
    expect(spans[1]?.attrs['paint.timeout']).toBe(true);
    expect(spans[1]?.ended).toBe(true);
    vi.useRealTimers();
  });

  it('continues the trace an op carries in its envelope', () => {
    spans.length = 0;
    recordSpans();
    const actions = fakeActions();
    const stop = listenForWindowOps(actions);
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: VARIANT_WINDOW, op: 'focus', pane: 'p1', trace: TRACE },
        origin: location.origin,
        source: window.parent,
      })
    );
    stop();
    expect(actions.focus).toHaveBeenCalledWith('p1', undefined);
    expect(spans.map((span) => span.name)).toEqual([
      'warmthunder.window_paint',
    ]);
  });
});

describe('createWindowsReporter', () => {
  const win: VariantWindowInfo = {
    pane: 'p1',
    title: 'Email',
    href: '/mail',
    rect: { left: 0, top: 0, width: 0.5, height: 0.5 },
    state: 'normal',
    snap: 'none',
    active: true,
    z: 0,
  };

  /** A scheduler the test steps by hand; each entry can be cancelled. */
  function manualFrames() {
    const frames: ({ run: () => void; live: boolean } | undefined)[] = [];
    const schedule = (run: () => void) => {
      const frame = { run, live: true };
      frames.push(frame);
      return () => {
        frame.live = false;
      };
    };
    const step = () => {
      const frame = frames.shift();
      if (frame?.live) frame.run();
    };
    return { frames, schedule, step };
  }

  it('posts the latest snapshot once a frame, only when it changed', () => {
    const posted: VariantWindowsMessage[] = [];
    const { frames, schedule, step } = manualFrames();
    const { report } = createWindowsReporter(
      (message) => posted.push(message),
      schedule
    );
    report({ windows: [], overview: false });
    report({ windows: [win], overview: false });
    expect(frames).toHaveLength(1);
    step();
    expect(posted).toEqual([
      {
        type: VARIANT_WINDOWS,
        windows: [win],
        overview: false,
        seq: expect.any(Number),
      },
    ]);
    const first = posted[0]?.seq ?? 0;
    report({ windows: [win], overview: false });
    step();
    expect(posted).toHaveLength(1);
    report({ windows: [{ ...win, state: 'min' }], overview: false });
    step();
    expect(posted.at(-1)?.seq).toBe(first + 1);
  });

  it('counts on across reporters in one document', () => {
    const posted: VariantWindowsMessage[] = [];
    const { schedule, step } = manualFrames();
    const before = createWindowsReporter((m) => posted.push(m), schedule);
    before.report({ windows: [win], overview: false });
    step();
    before.stop();
    const after = createWindowsReporter((m) => posted.push(m), schedule);
    after.report({ windows: [win], overview: false });
    step();
    expect(posted).toHaveLength(2);
    expect(posted[1]?.seq).toBeGreaterThan(posted[0]?.seq ?? 0);
  });

  it('posts a waiting snapshot at once on a flush, and not again', () => {
    const posted: VariantWindowsMessage[] = [];
    const { schedule, step } = manualFrames();
    const reporter = createWindowsReporter((m) => posted.push(m), schedule);
    reporter.flush();
    expect(posted).toEqual([]);
    reporter.report({ windows: [win], overview: false });
    reporter.flush();
    expect(posted).toHaveLength(1);
    step();
    expect(posted).toHaveLength(1);
    reporter.report({ windows: [win], overview: false });
    reporter.flush();
    expect(posted).toHaveLength(1);
  });

  it('posts nothing once stopped', () => {
    const posted: VariantWindowsMessage[] = [];
    const { schedule, step } = manualFrames();
    const reporter = createWindowsReporter((m) => posted.push(m), schedule);
    reporter.report({ windows: [win], overview: false });
    reporter.stop();
    step();
    expect(posted).toEqual([]);
  });
});

describe('moduleOfContent', () => {
  it('names the module whose view a pane shows', () => {
    expect(moduleOfContent({ type: 'component', id: 'mail' })).toBe('mail');
    expect(moduleOfContent({ type: 'component', id: 'home' })).toBe('home');
    expect(moduleOfContent({ type: 'component', id: 'documents' })).toBe(
      'documents'
    );
    expect(moduleOfContent({ type: 'component', id: 'calendar-view' })).toBe(
      'calendar'
    );
    expect(moduleOfContent({ type: 'md', id: 'doc-1' })).toBeUndefined();
    expect(moduleOfContent(undefined)).toBeUndefined();
  });
});
