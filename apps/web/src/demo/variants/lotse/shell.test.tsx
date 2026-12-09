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
  unread: { mail: { has: true, count: 3 } },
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

/** The desk's measured width in jsdom, which lays nothing out. */
let deskWidth = 1000;
Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
  configurable: true,
  get: () => deskWidth,
});

const PAGE_WIDTH = window.innerWidth;
beforeEach(() => {
  // A page wide enough for the panel to open beside the desk (above 1100 px).
  window.innerWidth = 1280;
  deskWidth = 1000;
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
  window.innerWidth = PAGE_WIDTH;
});

describe('Lotse shell: the demo way in', () => {
  it('opens the pilot panel folded on a tablet width, open on a desktop', () => {
    window.innerWidth = 1024;
    const tablet = mount();
    expect(
      tablet.container
        .querySelector('[data-kit="lotse"]')
        ?.hasAttribute('data-panel')
    ).toBe(false);
    cleanup();
    window.innerWidth = 1280;
    const desktop = mount();
    expect(
      desktop.container
        .querySelector('[data-kit="lotse"]')
        ?.hasAttribute('data-panel')
    ).toBe(true);
  });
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
    // The label flips (Take over, Hand back), so it is no pressed toggle.
    expect(take.hasAttribute('aria-pressed')).toBe(false);
    expect(take.hasAttribute('data-taken')).toBe(true);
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

describe('Lotse pilot on a narrow desk', () => {
  it('opens windows but snaps none when the desk holds no two halves', async () => {
    vi.useFakeTimers();
    // The page is wide enough, the desk (launcher and panel take theirs) is not.
    deskWidth = 700;
    const { container } = mount();
    fireEvent.click(
      container.querySelector('[data-kit-plan="week"]') as HTMLElement
    );
    report([win('p1', 'calendar', { active: true })]);
    await vi.advanceTimersByTimeAsync(PILOT_STEP_MS);
    expect(ops('open').map((op) => op.viewId)).toContain('tasks');
    report([win('p1', 'calendar'), win('p2', 'tasks', { active: true, z: 1 })]);
    expect(ops('snap')).toEqual([]);
  });
});

describe('Lotse undo stays with the pilot', () => {
  it('cannot take back the pilot once the person moved a window', async () => {
    vi.useFakeTimers();
    const { container } = mount();
    fireEvent.click(
      container.querySelector('[data-kit-plan="today"]') as HTMLElement
    );
    report([win('p1', 'calendar', { active: true })]);
    expect(ops('snap')).toHaveLength(1);
    // The window sits in its half; later the person drags it elsewhere.
    report([win('p1', 'calendar', { active: true, snap: 'left' })]);
    await vi.advanceTimersByTimeAsync(PILOT_STEP_MS * 3);
    expect(container.querySelector('[data-kit-undo]')).not.toBeNull();
    report([
      win('p1', 'calendar', {
        active: true,
        snap: 'none',
        rect: { left: 0.3, top: 0.2, width: 0.4, height: 0.5 },
      }),
    ]);
    expect(container.querySelector('[data-kit-undo]')).toBeNull();
    expect(ops('undo')).toEqual([]);
  });

  it('keeps it when only a window opened or came to the front', async () => {
    vi.useFakeTimers();
    const { container } = mount();
    fireEvent.click(
      container.querySelector('[data-kit-plan="today"]') as HTMLElement
    );
    report([win('p1', 'calendar', { active: true })]);
    report([win('p1', 'calendar', { active: true, snap: 'left' })]);
    await vi.advanceTimersByTimeAsync(PILOT_STEP_MS * 3);
    report([
      win('p1', 'calendar', { snap: 'left' }),
      win('p9', 'notes', { active: true, z: 1 }),
    ]);
    expect(container.querySelector('[data-kit-undo]')).not.toBeNull();
  });
});

describe('Lotse toolbar', () => {
  const tool = (container: HTMLElement, id: string) =>
    container.querySelector(`[data-kit-tool="${id}"]`) as HTMLElement;
  const dockItem = (container: HTMLElement, pane: string) =>
    container.querySelector(`[data-kit-dock="${pane}"]`) as HTMLElement;
  const send = (container: HTMLElement, text: string) => {
    const input = container.querySelector(
      '.lo-command-input'
    ) as HTMLInputElement;
    input.value = text;
    fireEvent.submit(input.closest('form') as HTMLFormElement);
  };

  it('hides the demo controls island, since the kit has its own exit', () => {
    const { container } = mount();
    expect(
      container
        .querySelector('[data-kit="lotse"]')
        ?.hasAttribute('data-demo-trigger-hidden')
    ).toBe(true);
  });

  it('draws one dock button per window, the front one current', () => {
    const { container } = mount();
    expect(container.querySelector('[data-kit-dock]')).toBeNull();
    report([
      win('p1', 'mail', { title: 'Mail' }),
      win('p2', 'tasks', { title: 'Tasks', active: true, z: 1 }),
      win('p3', 'calendar', { title: 'Calendar', state: 'min' }),
    ]);
    expect(dockItem(container, 'p2').getAttribute('aria-current')).toBe('true');
    expect(dockItem(container, 'p1').getAttribute('data-state')).toBe('open');
    expect(dockItem(container, 'p3').getAttribute('data-state')).toBe('min');
    expect(dockItem(container, 'p3').getAttribute('aria-label')).toBe(
      'Calendar, minimized'
    );
    // Only the two mode switches are toggles.
    expect(dockItem(container, 'p1').hasAttribute('aria-pressed')).toBe(false);
    expect(tool(container, 'overview').getAttribute('aria-pressed')).toBe(
      'false'
    );
    expect(tool(container, 'left').hasAttribute('aria-pressed')).toBe(false);
  });

  it('presses like a task bar: raise, minimize the front, restore', () => {
    const { container } = mount();
    report([
      win('p1', 'mail', { title: 'Mail' }),
      win('p2', 'tasks', { title: 'Tasks', active: true, z: 1 }),
      win('p3', 'calendar', { title: 'Calendar', state: 'min' }),
    ]);
    fireEvent.click(dockItem(container, 'p1'));
    fireEvent.click(dockItem(container, 'p2'));
    fireEvent.click(dockItem(container, 'p3'));
    expect(ops('focus')).toEqual([expect.objectContaining({ pane: 'p1' })]);
    expect(ops('minimize')).toEqual([expect.objectContaining({ pane: 'p2' })]);
    expect(ops('restore')).toEqual([expect.objectContaining({ pane: 'p3' })]);
  });

  it('keeps the dock order while stacking changes', () => {
    const { container } = mount();
    report([win('p1', 'mail'), win('p2', 'tasks', { z: 1, active: true })]);
    report([
      win('p2', 'tasks', { z: 0 }),
      win('p1', 'mail', { z: 1, active: true }),
    ]);
    const panes = [...container.querySelectorAll('[data-kit-dock]')].map(
      (item) => item.getAttribute('data-kit-dock')
    );
    expect(panes).toEqual(['p1', 'p2']);
  });

  it('moves through the dock with the arrow keys, one Tab stop', () => {
    const { container } = mount();
    report([win('p1', 'mail'), win('p2', 'tasks', { z: 1, active: true })]);
    const stops = () =>
      [...container.querySelectorAll('.lo-dock [data-rove]')].filter(
        (item) => item.getAttribute('tabindex') === '0'
      );
    expect(stops()).toHaveLength(1);
    const first = dockItem(container, 'p1');
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(dockItem(container, 'p2'));
    expect(stops()).toEqual([dockItem(container, 'p2')]);
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'End' });
    expect(document.activeElement).toBe(tool(container, 'tidy'));
    fireEvent.keyDown(document.activeElement as HTMLElement, {
      key: 'ArrowRight',
    });
    expect(document.activeElement).toBe(first);
  });

  it('keeps a tool that cannot run focusable, and says why in its name', () => {
    const { container } = mount();
    const overview = tool(container, 'overview');
    expect(overview.getAttribute('aria-disabled')).toBe('true');
    expect(overview.getAttribute('aria-label')).toBe(
      'Overview (needs an open window)'
    );
    expect(overview.hasAttribute('disabled')).toBe(false);
    fireEvent.click(overview);
    expect(ops('overview')).toEqual([]);
  });

  it('runs the window tools through the engine', () => {
    const { container } = mount();
    report([win('p1', 'mail'), win('p2', 'tasks', { z: 1, active: true })]);
    fireEvent.click(tool(container, 'overview'));
    expect(ops('overview')).toEqual([
      expect.objectContaining({ op: 'overview', on: true }),
    ]);
    fireEvent.click(tool(container, 'left'));
    expect(ops('snap')).toEqual([
      expect.objectContaining({ pane: 'p2', zone: 'left' }),
    ]);
    fireEvent.click(tool(container, 'tidy'));
    expect(ops('arrange')).toEqual([expect.objectContaining({ mode: 'tile' })]);
  });

  it('needs a wider desk for the halves, and says so', () => {
    deskWidth = 600;
    const { container } = mount();
    report([win('p1', 'mail', { active: true })]);
    expect(tool(container, 'left').getAttribute('aria-label')).toBe(
      'Snap left (needs a wider desk)'
    );
    fireEvent.click(tool(container, 'left'));
    expect(ops('snap')).toEqual([]);
  });

  it('turns an arrangement by the person into one the pilot cannot undo', async () => {
    vi.useFakeTimers();
    const { container } = mount();
    fireEvent.click(
      container.querySelector('[data-kit-plan="today"]') as HTMLElement
    );
    report([win('p1', 'calendar', { active: true })]);
    report([win('p1', 'calendar', { active: true, snap: 'left' })]);
    await vi.advanceTimersByTimeAsync(PILOT_STEP_MS * 3);
    expect(container.querySelector('[data-kit-undo]')).not.toBeNull();
    fireEvent.click(tool(container, 'right'));
    expect(container.querySelector('[data-kit-undo]')).toBeNull();
  });

  it('runs commands in either language and says what it did', () => {
    const { container } = mount();
    report([win('p1', 'mail', { active: true })]);
    send(container, 'Übersicht');
    expect(ops('overview')).toHaveLength(1);
    expect(container.querySelector('.lo-toolbar-status')?.textContent).toBe(
      'Done: Overview'
    );
    send(container, 'tasks');
    expect(ops('open').map((op) => op.viewId)).toContain('tasks');
    send(container, 'rechts');
    expect(ops('snap')).toEqual([expect.objectContaining({ zone: 'right' })]);
  });

  it('hands a sentence to the pilot as a task', () => {
    vi.useFakeTimers();
    const { container } = mount();
    send(container, 'Clear the inbox');
    expect(container.querySelector('[data-kit-task="inbox"]')).not.toBeNull();
    expect(container.querySelector('.lo-toolbar-status')).not.toBeNull();
  });

  it('opens the search of Macro for blank or unknown text', () => {
    const { container } = mount();
    send(container, '');
    send(container, 'order pizza');
    const searches = frame.posted.filter(
      (message) => message.command === 'search'
    );
    expect(searches).toHaveLength(2);
    expect(container.querySelector('.lo-toolbar-status')?.textContent).toMatch(
      /order pizza/
    );
  });

  it('focuses the command field from Alt+K', () => {
    const { container } = mount();
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'KeyK', key: 'k', altKey: true })
    );
    expect(document.activeElement).toBe(
      container.querySelector('.lo-command-input')
    );
  });

  it('opens and closes the activity strip from its switch', () => {
    const { container } = mount();
    const strip = () => container.querySelector('.lo-strip');
    const toggle = container.querySelector('.lo-activity') as HTMLElement;
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.getAttribute('aria-controls')).toBe(strip()?.id);
    fireEvent.click(toggle);
    expect(strip()).toBeNull();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('Lotse toolbar on a phone', () => {
  it('keeps only the command field, and says windows need a larger screen', () => {
    const before = window.innerWidth;
    window.innerWidth = 390;
    try {
      const { container } = mount();
      expect(container.querySelector('.lo-dock')).toBeNull();
      expect(container.querySelector('.lo-activity')).toBeNull();
      const input = container.querySelector(
        '.lo-command-input'
      ) as HTMLInputElement;
      input.value = 'overview';
      fireEvent.submit(input.closest('form') as HTMLFormElement);
      expect(ops('overview')).toEqual([]);
      expect(container.querySelector('.lo-toolbar-status')?.textContent).toBe(
        'Windows are only on larger screens.'
      );
    } finally {
      window.innerWidth = before;
    }
  });
});
