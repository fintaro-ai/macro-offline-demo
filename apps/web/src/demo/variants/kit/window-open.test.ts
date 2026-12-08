/** The span `<kit>.window_open`: from a press until the window is in front. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VariantWindowInfo } from '../frame-messages';
import { createWindowOpenTracker, WINDOW_OPEN_LIMIT_MS } from './window-open';

type RecordedSpan = {
  name: string;
  attrs: Record<string, unknown>;
  ended: boolean;
};

const spans: RecordedSpan[] = [];
const TRACEPARENT = '00-0123456789abcdef0123456789abcdef-0123456789abcdef-01';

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
        traceparent: () => TRACEPARENT,
        end: () => {
          span.ended = true;
        },
      };
    },
  },
}));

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

beforeEach(() => {
  spans.length = 0;
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createWindowOpenTracker', () => {
  it('ends `opened` once the new window is in front', () => {
    const tracker = createWindowOpenTracker('kit');
    tracker.start('mail', {
      mark: { state: 'front', count: 1, panes: ['a'] },
      newWindow: true,
      from: 'launcher',
    });
    const [span] = spans;
    expect(span?.name).toBe('kit.window_open');
    expect(span?.attrs).toMatchObject({
      'window.view': 'mail',
      'window.kind': 'macro',
      'window.from': 'launcher',
    });
    // The old window still in front: not done yet.
    tracker.report([win('a', { active: true })]);
    expect(span?.ended).toBe(false);
    tracker.report([win('a'), win('b', { active: true, z: 1 })]);
    expect(span?.ended).toBe(true);
    expect(span?.attrs['window.outcome']).toBe('opened');
    expect(span?.attrs['window.count']).toBe(2);
  });

  it('ends a native window open once its kit view is in front', () => {
    const tracker = createWindowOpenTracker('kit');
    tracker.start('board', {
      newWindow: false,
      from: 'launcher',
      kind: 'native',
    });
    const [span] = spans;
    expect(span?.attrs['window.kind']).toBe('native');
    tracker.report([win('a', { active: true })]);
    expect(span?.ended).toBe(false);
    tracker.report([
      win('a'),
      win('b', {
        viewId: undefined,
        native: 'board',
        href: '/wt-native/board',
        active: true,
        z: 1,
      }),
    ]);
    expect(span?.ended).toBe(true);
    expect(span?.attrs['window.outcome']).toBe('opened');
  });

  it('ends `restored` for a minimized module and `focused` for one behind', () => {
    const tracker = createWindowOpenTracker('kit');
    tracker.start('mail', {
      mark: { state: 'min', count: 1, panes: ['a'] },
      newWindow: false,
      from: 'key',
    });
    tracker.report([win('a', { active: true })]);
    expect(spans[0]?.attrs['window.outcome']).toBe('restored');
    tracker.start('tasks', {
      mark: { state: 'open', count: 1, panes: ['t'] },
      newWindow: false,
      from: 'process',
    });
    tracker.report([win('t', { viewId: 'tasks', active: true })]);
    expect(spans[1]?.attrs['window.outcome']).toBe('focused');
    expect(spans[1]?.attrs['window.from']).toBe('process');
  });

  it('hands back its trace for the window op envelope', () => {
    const tracker = createWindowOpenTracker('kit');
    expect(
      tracker.start('mail', { newWindow: true, from: 'launcher' })
    ).toEqual({ traceparent: TRACEPARENT, prefix: 'kit' });
  });

  it('ends `focused` at once when the module is in front already', () => {
    const tracker = createWindowOpenTracker('kit');
    tracker.report([win('a', { active: true }), win('b', { viewId: 'tasks' })]);
    const trace = tracker.start('mail', {
      mark: { state: 'front', count: 1, panes: ['a'] },
      newWindow: false,
      from: 'process',
    });
    expect(trace).toBeUndefined();
    expect(spans[0]).toMatchObject({
      ended: true,
      attrs: { 'window.outcome': 'focused', 'window.count': 2 },
    });
    // Nothing is left running to time out.
    vi.advanceTimersByTime(WINDOW_OPEN_LIMIT_MS);
    expect(spans[0]?.attrs.timeout).toBeUndefined();
  });

  it('times out, and a second press replaces the first', () => {
    const tracker = createWindowOpenTracker('kit');
    tracker.start('mail', { newWindow: false, from: 'launcher' });
    tracker.start('tasks', { newWindow: false, from: 'launcher' });
    expect(spans[0]?.attrs['window.outcome']).toBe('replaced');
    vi.advanceTimersByTime(WINDOW_OPEN_LIMIT_MS);
    expect(spans[1]?.ended).toBe(true);
    expect(spans[1]?.attrs['window.outcome']).toBe('timeout');
    expect(spans[1]?.attrs.timeout).toBe(true);
  });

  it('records a kit view at once and ends what runs on dispose', () => {
    const tracker = createWindowOpenTracker('kit');
    tracker.native('board', 'launcher', 3);
    expect(spans[0]).toMatchObject({
      ended: true,
      attrs: {
        'window.kind': 'native',
        'window.outcome': 'opened',
        'window.count': 3,
      },
    });
    tracker.start('mail', { newWindow: false, from: 'launcher' });
    tracker.dispose();
    expect(spans[1]?.attrs['window.outcome']).toBe('gone');
  });
});
