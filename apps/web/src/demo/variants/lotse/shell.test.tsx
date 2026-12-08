/**
 * Lotse's shell over a stand-in live frame that records what the page
 * posts and lets the test answer with the frame's reports: the launcher
 * from `VARIANT_NAV`, a press on a module, Alt+number, the kit's own view,
 * the pilot panel and the tasks the pilot works through the window ops, the
 * switch that takes the desk from it, undo, and the exit.
 */
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  VARIANT_NAV,
  VARIANT_VIEW,
  VARIANT_WINDOW,
  VARIANT_WINDOWS,
  type VariantNavMessage,
  type VariantWindowInfo,
} from '../frame-messages';
import type { MacroBackend } from '../kit/data/macro-backend';
import type { LiveFrameProps } from '../kit/live-frame';
import { PILOT_READY_MS, PILOT_STEP_MS } from './pilot-runner';

type FrameHooks = { props?: LiveFrameProps; posted: Record<string, unknown>[] };

const frame = vi.hoisted((): FrameHooks => ({ posted: [] }));
const applied = vi.hoisted(() => ({ listeners: new Set<() => void>() }));
const reads = vi.hoisted(() => ({ tasks: 0 }));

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
    onApplied: (listener: () => void) => {
      applied.listeners.add(listener);
      return () => applied.listeners.delete(listener);
    },
    stop: () => undefined,
  }),
}));
vi.mock('../../store/current', () => ({ getDemoStore: () => ({}) }));
vi.mock('../kit/data/kit-backend', () => {
  const backend: MacroBackend = {
    listTasks: async () => {
      reads.tasks += 1;
      return [
        { id: 't1', name: 'Write offer', done: false, updatedAt: '' },
        { id: 't2', name: 'Call back', done: false, updatedAt: '' },
        { id: 't3', name: 'Old', done: true, updatedAt: '' },
      ];
    },
    setTaskDone: async () => undefined,
    listNotes: async () => [],
    createNote: async () => 'n',
    listAgenda: async () => [
      {
        id: 'e1',
        title: 'Standup',
        start: new Date(new Date().setHours(23, 0, 0, 0)),
        end: new Date(new Date().setHours(23, 30, 0, 0)),
        allDay: false,
      },
    ],
  };
  return { createKitBackend: () => backend };
});
// Macro's own look: no brand kit applied.
vi.mock('../../studio/engine/store', () => ({
  useBrandStudio: () => ({
    fonts: () => [],
    activeKit: () => ({ id: 'macro', status: 'original' }),
  }),
}));

const { LotseShell } = await import('./shell');

const NAV: VariantNavMessage = {
  type: VARIANT_NAV,
  items: [
    { id: 'home', href: '/home' },
    { id: 'mail', href: '/mail' },
    { id: 'calendar', href: '/calendar' },
    { id: 'tasks', href: '/tasks' },
  ],
  active: 'home',
  unread: { mail: { count: 3 } } as VariantNavMessage['unread'],
};

function mount(onExit = () => undefined, painted = true) {
  const view = render(() => (
    <LotseShell variant="lotse" kit="lotse" layout="windows" onExit={onExit} />
  ));
  frame.props?.onNav?.(NAV);
  if (painted) frame.props?.onPainted?.();
  return view;
}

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
    rect: { left: 0.1, top: 0.1, width: 0.4, height: 0.5 },
    state: 'normal',
    snap: 'none',
    active: false,
    z: 0,
    ...patch,
  };
}

let seq = 0;
function report(windows: VariantWindowInfo[]) {
  seq += 1;
  frame.props?.onWindows?.({
    type: VARIANT_WINDOWS,
    windows,
    overview: false,
    seq,
  });
}

const ops = (op: string) =>
  frame.posted.filter(
    (message) => message.type === VARIANT_WINDOW && message.op === op
  );
const entry = (container: HTMLElement, id: string) =>
  container.querySelector<HTMLElement>(`[data-kit-launch="${id}"]`);

beforeEach(() => {
  frame.posted = [];
  frame.props = undefined;
  applied.listeners.clear();
  reads.tasks = 0;
  seq = 0;
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Lotse shell', () => {
  it('draws its root and the modules the frame reports', () => {
    const { container } = mount();
    const root = container.querySelector('[data-kit="lotse"]');
    expect(root?.getAttribute('data-demo-variant')).toBe('lotse');
    expect(root?.getAttribute('data-kit-layout')).toBe('windows');
    expect(entry(container, 'mail')).not.toBeNull();
    expect(entry(container, 'tasks')).not.toBeNull();
    expect(entry(container, 'lotse-today')?.dataset.kind).toBe('native');
  });

  it('opens a pressed module as a window', () => {
    const { container } = mount();
    fireEvent.click(entry(container, 'tasks') as HTMLElement);
    expect(ops('open')).toContainEqual(
      expect.objectContaining({ op: 'open', viewId: 'tasks', newWindow: false })
    );
    expect(frame.props?.float).toBe(true);
  });

  it('opens an entry by its Alt number', () => {
    mount();
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'Digit2', key: '2', altKey: true })
    );
    expect(
      frame.posted.some(
        (message) =>
          (message.type === VARIANT_VIEW && message.viewId === 'mail') ||
          message.viewId === 'mail'
      )
    ).toBe(true);
  });

  it('leaves for Macro from its exit', () => {
    const onExit = vi.fn();
    const { container } = mount(onExit);
    fireEvent.click(container.querySelector('.lo-exit') as HTMLElement);
    expect(onExit).toHaveBeenCalledOnce();
  });
});

describe('Lotse own view', () => {
  it('draws Today over the frame, with the real counts, and leaves on Escape', async () => {
    const { container, findByText } = mount();
    fireEvent.click(entry(container, 'lotse-today') as HTMLElement);
    const view = container.querySelector('[data-kit-view="lotse-today"]');
    expect(view).not.toBeNull();
    expect(entry(container, 'lotse-today')?.getAttribute('aria-current')).toBe(
      'page'
    );
    await findByText('Write offer');
    expect(
      container.querySelector('[data-kit-view] .lo-figures')?.textContent
    ).toContain('2');
    frame.props?.onKey?.({ key: 'escape' });
    expect(container.querySelector('[data-kit-view]')).toBeNull();
  });

  it('reads the world again when the bridge applies a write', async () => {
    mount();
    await vi.waitFor(() => expect(reads.tasks).toBeGreaterThan(0));
    const before = reads.tasks;
    for (const listener of applied.listeners) listener();
    await vi.waitFor(() => expect(reads.tasks).toBeGreaterThan(before));
  });
});

describe('Lotse pilot panel', () => {
  it('names the house AI as an AI', () => {
    const { container } = mount();
    const name = container.querySelector('.lo-panel-name')?.textContent ?? '';
    expect(name).toMatch(/ · AI$/);
    expect(container.querySelector('[data-kit-persona-avatar]')).not.toBeNull();
  });

  it('closes and opens from the switch, from Alt+F and from the frame', () => {
    const { container } = mount();
    const toggle = container.querySelector(
      '[data-kit-pilot-toggle]'
    ) as HTMLElement;
    expect(container.querySelector('[data-kit-pilot]')).not.toBeNull();
    fireEvent.click(toggle);
    expect(container.querySelector('[data-kit-pilot]')).toBeNull();
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'KeyF', key: 'f', altKey: true })
    );
    expect(container.querySelector('[data-kit-pilot]')).not.toBeNull();
    frame.props?.onKey?.({ key: 'focus' });
    expect(container.querySelector('[data-kit-pilot]')).toBeNull();
    expect(
      JSON.parse(localStorage.getItem('macro-demo:world:variant-lotse') ?? '{}')
        .panel
    ).toBe(false);
  });

  it('keeps Alt+F for a text field', () => {
    const { container } = mount();
    const input = container.querySelector('.lo-input') as HTMLInputElement;
    fireEvent.keyDown(input, { code: 'KeyF', key: 'f', altKey: true });
    expect(container.querySelector('[data-kit-pilot]')).not.toBeNull();
  });

  it('says it knows no task for other words, and runs a known one by prompt', () => {
    vi.useFakeTimers();
    const { container } = mount();
    const input = container.querySelector('.lo-input') as HTMLInputElement;
    fireEvent.input(input, { target: { value: 'order pizza' } });
    fireEvent.submit(input.closest('form') as HTMLFormElement);
    expect(container.querySelector('.lo-unknown')).not.toBeNull();
    expect(container.querySelector('[data-kit-task]')).toBeNull();

    fireEvent.input(input, { target: { value: 'prepare the week' } });
    fireEvent.submit(input.closest('form') as HTMLFormElement);
    expect(container.querySelector('[data-kit-task="week"]')).not.toBeNull();
    expect(container.querySelector('.lo-unknown')).toBeNull();
    expect(input.value).toBe('');
  });
});

describe('Lotse pilot at work', () => {
  const chip = (container: HTMLElement, plan: string) =>
    container.querySelector(`[data-kit-plan="${plan}"]`) as HTMLElement;

  it('waits for the frame to draw before it touches the desk', async () => {
    vi.useFakeTimers();
    const { container } = mount(undefined, false);
    fireEvent.click(chip(container, 'week'));
    await vi.advanceTimersByTimeAsync(PILOT_STEP_MS * 2);
    expect(ops('open')).toEqual([]);

    frame.props?.onPainted?.();
    await vi.advanceTimersByTimeAsync(PILOT_READY_MS);
    expect(ops('open').map((op) => op.viewId)).toEqual(['calendar']);
  });

  it('opens, snaps and focuses real windows, step by step', async () => {
    vi.useFakeTimers();
    const { container } = mount();
    fireEvent.click(chip(container, 'week'));
    expect(ops('open').map((op) => op.viewId)).toEqual(['calendar']);

    // The frame reports the window; the pilot snaps it to the left half.
    report([win('p1', 'calendar', { active: true })]);
    expect(ops('snap')).toEqual([
      expect.objectContaining({ pane: 'p1', zone: 'left' }),
    ]);
    // The pilot's cursor label sits on that window, above the frame.
    expect(
      container.querySelector('[data-kit-pilot-cursor]')?.textContent
    ).toMatch(/ · AI$/);

    await vi.advanceTimersByTimeAsync(PILOT_STEP_MS);
    expect(ops('open').map((op) => op.viewId)).toEqual(['calendar', 'tasks']);
    // A window that opened into its free half is left as it is.
    report([
      win('p1', 'calendar', { snap: 'left' }),
      win('p2', 'tasks', { snap: 'right', active: true, z: 1 }),
    ]);
    expect(ops('snap')).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(PILOT_STEP_MS * 3);
    expect(ops('open').map((op) => op.viewId)).toEqual([
      'calendar',
      'tasks',
      'mail',
    ]);
    // Mail's window has not arrived: a raise now would be taken back by it.
    expect(ops('focus')).toEqual([]);
    report([
      win('p1', 'calendar', { snap: 'left' }),
      win('p2', 'tasks', { snap: 'right', z: 1 }),
      win('p3', 'mail', { active: true, z: 2 }),
    ]);
    expect(ops('focus')).toEqual([expect.objectContaining({ pane: 'p1' })]);
    const task = container.querySelector('[data-kit-task="week"]');
    expect(task?.getAttribute('data-status')).toBe('done');
    expect(container.querySelector('[data-kit-pilot-cursor]')).toBeNull();
    // Mail's figure is the frame's own unread count.
    expect(task?.textContent).toContain('3');
  });

  it('stops while the person has taken over and goes on when handed back', async () => {
    vi.useFakeTimers();
    const { container } = mount();
    fireEvent.click(chip(container, 'inbox'));
    const take = container.querySelector('.lo-take') as HTMLElement;
    fireEvent.click(take);
    expect(take.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('[data-kit-pilot-cursor]')).toBeNull();
    const opened = ops('open').length;
    await vi.advanceTimersByTimeAsync(PILOT_STEP_MS * 5);
    expect(ops('open')).toHaveLength(opened);
    expect(
      container
        .querySelector('[data-kit-task="inbox"]')
        ?.getAttribute('data-status')
    ).toBe('running');

    fireEvent.click(take);
    await vi.advanceTimersByTimeAsync(PILOT_STEP_MS * 3);
    expect(
      container
        .querySelector('[data-kit-task="inbox"]')
        ?.getAttribute('data-status')
    ).toBe('done');
  });

  it('takes a finished task back from the timeline and puts it again', async () => {
    vi.useFakeTimers();
    const { container } = mount();
    fireEvent.click(chip(container, 'today'));
    report([win('p1', 'calendar')]);
    await vi.advanceTimersByTimeAsync(PILOT_STEP_MS * 3);

    const undo = container.querySelector('[data-kit-undo]') as HTMLElement;
    expect(undo).not.toBeNull();
    fireEvent.click(undo);
    expect(ops('undo')).toHaveLength(1);
    expect(container.querySelector('[data-kit-undo]')).toBeNull();

    fireEvent.click(container.querySelector('[data-kit-redo]') as HTMLElement);
    expect(ops('redo')).toHaveLength(1);
  });

  it('puts the pilot at work in a module, not behind the Today view', () => {
    vi.useFakeTimers();
    const { container } = mount();
    fireEvent.click(entry(container, 'lotse-today') as HTMLElement);
    fireEvent.click(chip(container, 'week'));
    expect(container.querySelector('[data-kit-view]')).toBeNull();
  });
});
