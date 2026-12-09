/**
 * The chromeless frame's navigation bridge, with the app's hooks stood in:
 * it reports the pinned modules in pin order with the shown one and their
 * unread state, presses a module for the page (Shift for a split, its home
 * route when it is shown already, only in the active split when there are
 * several), ignores messages from anything but the page around the frame,
 * and forwards the page's keys, except Alt keys typed into a field.
 */
import { cleanup, render } from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  VARIANT_COMMAND,
  VARIANT_KEY,
  VARIANT_NAV,
  VARIANT_ROUTE,
  VARIANT_VIEW,
  type VariantNavMessage,
} from './frame-messages';

const state = vi.hoisted(() => ({
  pins: ['home', 'mail', 'tasks', 'calendar'] as string[],
  hidden: new Set<string>(),
  active: (() => 'mail') as () => string | undefined,
  setActive: (_id: string | undefined) => undefined as unknown,
  clicks: [] as { id: string; shiftKey: boolean; detail: number }[],
  preloads: [] as string[],
  routes: [] as string[],
  panes: ['p0'] as string[],
  sidebarNavs: [] as { viewId: string; search: unknown; shiftKey: boolean }[],
  touch: false,
  floating: false,
  activeSplit: undefined as string | undefined,
  opens: [] as { path: string; target: unknown }[],
  activeCall: false,
  badge: undefined as string | undefined,
  createOpen: vi.fn(),
  commandOpen: vi.fn(),
  searchOpen: vi.fn(),
  mobileNavigate: vi.fn(),
}));

vi.mock('@components/app/sidebar-next/use-nav-item-gates', () => ({
  useNavItemGates: () => () => ({}),
}));
vi.mock('@components/app/sidebar-next/nav-items', () => {
  const item = (id: string, href: string) => ({
    id,
    label: id,
    href,
    icon: () => null,
    iconActive: () => null,
  });
  return {
    SIDEBAR_NEXT_NAV_ITEMS: [
      item('home', '/home'),
      item('calendar', '/calendar'),
      item('mail', '/mail'),
      item('tasks', '/tasks'),
      item('channels', '/channels'),
      item('drive-forms', '/drive'),
    ],
    isNavItemAvailable: (entry: { id: string }) => !state.hidden.has(entry.id),
    visibleNavItems: () => [],
  };
});
vi.mock('@components/app/sidebar-next/single-sidebar-pins', () => ({
  useSingleSidebarPins: () => ({ pins: () => state.pins }),
}));
vi.mock('@components/app/use-navigation-unread', () => ({
  useNavigationUnread: () => ({
    has: (id: string) => id === 'mail',
    count: (id: string) => (id === 'mail' ? 8 : undefined),
  }),
}));
vi.mock('@components/app/sidebar-next/list-nav', () => ({
  useListNavAction: (item: () => { id: string }) => ({
    isActive: () => state.active() === item().id,
    preload: () => state.preloads.push(item().id),
    onClick: (event: MouseEvent) =>
      state.clicks.push({
        id: item().id,
        shiftKey: event.shiftKey,
        detail: event.detail,
      }),
  }),
}));
vi.mock('@app/features/channels-view/use-has-active-call', () => ({
  useHasActiveChannelsCall: () => () => state.activeCall,
}));
vi.mock('@components/app/sidebar-next/queries/use-next-meeting-badge', () => ({
  useNextMeetingBadge: () => () =>
    state.badge ? { label: state.badge } : undefined,
}));
vi.mock('@app/features/calendar/utils/preferences', () => ({
  useCalendarPreferences: () => [{ showNextMeetingBadge: true }],
}));
vi.mock('@app/lib/analytics/posthog', () => ({
  useFeatureFlag: () => () => ({ enabled: true }),
}));
vi.mock('@components/app/mobile/use-mobile-nav', () => ({
  useMobileNavNavigate: () => state.mobileNavigate,
}));
vi.mock('@app/features/command/Launcher', () => ({
  setCreateMenuOpen: state.createOpen,
}));
vi.mock('@app/features/command/state', () => ({
  CommandState: { open: state.commandOpen },
}));
vi.mock('@app/features/command/mobile/mobileSearchState', () => ({
  SearchState: { open: state.searchOpen },
}));
vi.mock('@app/lib/split-router', () => ({
  useSplitRouter: () => ({
    panes: () => state.panes,
    open: (path: string, target: unknown) => {
      state.opens.push({ path, target });
      return Promise.resolve();
    },
  }),
}));
vi.mock('@app/signal/splitLayout', () => ({
  globalSplitManager: () => ({ activeSplitId: () => state.activeSplit }),
}));
vi.mock('../mode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../mode')>()),
  demoFrameFloating: () => state.floating,
}));
vi.mock('@components/app/split-layout/layout', () => ({
  useSplitLayout: () => ({ openWithSplit: vi.fn() }),
}));
vi.mock('@components/app/app-sidebar/sidebar', () => ({
  navigateToSidebarView: (args: {
    viewId: string;
    search?: unknown;
    shiftKey: boolean;
  }) =>
    state.sidebarNavs.push({
      viewId: args.viewId,
      search: args.search,
      shiftKey: args.shiftKey,
    }),
}));
vi.mock('@core/hotkey/state', () => ({ setActiveScope: vi.fn() }));
vi.mock('@core/directive/focusInput', () => ({ triggerFocusInput: vi.fn() }));
vi.mock('@core/mobile/isTouchDevice', () => ({
  isTouchDevice: () => state.touch,
}));
vi.mock('../booking/frame-path', () => ({
  openRouteInPlace: (path: string) => state.routes.push(path),
}));
vi.mock('../drive-types', () => ({
  demoDriveSearch: (id: string) =>
    id === 'drive-forms'
      ? { drive: { type: ['form'], scope: ['all'] } }
      : undefined,
}));

const { FrameNavBridge, frameKeyOf, navHref } = await import('./frame-nav');
const { SNAP_CODES, WINDOW_CODES, windowKeyOf } = await import('./kit/keys');
const { trackPointer } = await import('./kit/float/pointer');

let posted: unknown[] = [];

function navReports(): VariantNavMessage[] {
  return posted.filter(
    (message): message is VariantNavMessage =>
      (message as { type?: string }).type === VARIANT_NAV
  );
}

function fromPage(data: unknown, source: MessageEventSource | null = window) {
  window.dispatchEvent(
    new MessageEvent('message', {
      data,
      source,
      origin: window.location.origin,
    })
  );
}

function mount() {
  const [active, setActive] = createSignal<string | undefined>('mail');
  state.active = active;
  state.setActive = setActive;
  render(() => <FrameNavBridge />);
}

beforeEach(() => {
  posted = [];
  state.clicks = [];
  state.preloads = [];
  state.routes = [];
  state.panes = ['p0'];
  state.sidebarNavs = [];
  state.pins = ['home', 'mail', 'tasks', 'calendar'];
  state.hidden = new Set();
  state.touch = false;
  state.floating = false;
  state.activeSplit = undefined;
  state.opens = [];
  state.activeCall = false;
  state.badge = undefined;
  // jsdom has no window focus; the bridge focuses the frame for a command.
  vi.spyOn(window, 'focus').mockImplementation(() => undefined);
  vi.spyOn(window.parent, 'postMessage').mockImplementation(
    (message: unknown) => {
      posted.push(message);
    }
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('FrameNavBridge', () => {
  it('reports the pinned modules in pin order, the shown one and unread', async () => {
    state.hidden = new Set(['calendar']);
    mount();
    await vi.waitFor(() => expect(navReports()).toHaveLength(1));
    const [report] = navReports();
    expect(report?.items).toEqual([
      { id: 'home', href: '/home' },
      { id: 'mail', href: '/mail' },
      { id: 'tasks', href: '/tasks' },
    ]);
    expect(report?.active).toBe('mail');
    expect(report?.unread.mail).toEqual({ has: true, count: 8 });
    expect(report?.unread.tasks).toEqual({ has: false });
  });

  it('reports the marks the sidebar rows add: a call on Chat, the next meeting on Calendar', async () => {
    state.pins = ['mail', 'channels', 'calendar'];
    state.activeCall = true;
    state.badge = '12m';
    mount();
    await vi.waitFor(() =>
      expect(navReports().at(-1)?.unread.channels?.activeCall).toBe(true)
    );
    const report = navReports().at(-1);
    expect(report?.unread.calendar?.badge).toBe('12m');
    expect(report?.unread.mail?.activeCall).toBeUndefined();
    expect(report?.unread.mail?.badge).toBeUndefined();
  });

  it('reports again when the shown module changes, keeping it on other routes', async () => {
    mount();
    await vi.waitFor(() => expect(navReports()).toHaveLength(1));
    state.setActive('tasks');
    await vi.waitFor(() => expect(navReports()).toHaveLength(2));
    expect(navReports()[1]?.active).toBe('tasks');
    // A document is open: no module matches, so Tasks stays.
    state.setActive(undefined);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(navReports()).toHaveLength(2);
  });

  it('presses a module as its row would, with Shift for a split', () => {
    mount();
    fromPage({ type: VARIANT_VIEW, viewId: 'tasks' });
    fromPage({ type: VARIANT_VIEW, viewId: 'calendar', split: true });
    expect(state.clicks).toEqual([
      { id: 'tasks', shiftKey: false, detail: 0 },
      { id: 'calendar', shiftKey: true, detail: 0 },
    ]);
  });

  it('opens the shown module at home on a second press', () => {
    mount();
    fromPage({ type: VARIANT_VIEW, viewId: 'mail' });
    expect(state.clicks).toEqual([]);
    expect(state.routes).toEqual(['/mail']);
    expect(state.sidebarNavs).toEqual([]);
  });

  it('sends only the active split home when there are two', () => {
    state.panes = ['p0', 'p1'];
    mount();
    fromPage({ type: VARIANT_VIEW, viewId: 'mail' });
    expect(state.clicks).toEqual([]);
    expect(state.routes).toEqual([]);
    expect(state.sidebarNavs).toEqual([
      { viewId: 'mail', search: {}, shiftKey: false },
    ]);
  });

  it('opens a route in the window in front of a floating frame', () => {
    state.floating = true;
    state.panes = ['p0', 'p1'];
    state.activeSplit = 'p0';
    mount();
    fromPage({ type: VARIANT_ROUTE, path: '/tasks' });
    expect(state.opens).toEqual([{ path: '/tasks', target: { pane: 'p0' } }]);
    expect(state.routes).toEqual([]);
  });

  it('opens a route over the address with one window, ignoring it unfloated', () => {
    state.floating = true;
    state.activeSplit = 'p0';
    mount();
    fromPage({ type: VARIANT_ROUTE, path: '/tasks' });
    expect(state.routes).toEqual(['/tasks']);
    cleanup();
    state.floating = false;
    state.routes = [];
    state.panes = ['p0', 'p1'];
    mount();
    fromPage({ type: VARIANT_ROUTE, path: '/mail' });
    expect(state.routes).toEqual([]);
    expect(state.opens).toEqual([]);
  });

  it('passes on Alt+Escape in a floating frame before the Alt release', () => {
    state.floating = true;
    mount();
    posted = [];
    const press = new KeyboardEvent('keydown', {
      key: 'Escape',
      code: 'Escape',
      altKey: true,
      cancelable: true,
    });
    window.dispatchEvent(press);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'AltLeft' }));
    expect(press.defaultPrevented).toBe(true);
    expect(posted).toEqual([
      { type: VARIANT_KEY, key: 'escape' },
      { type: VARIANT_KEY, key: 'cycle-end' },
    ]);
  });

  it('passes on letting go of Alt in a floating frame, which ends a cycle', () => {
    state.floating = true;
    mount();
    posted = [];
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'AltLeft' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyA' }));
    expect(posted).toEqual([{ type: VARIANT_KEY, key: 'cycle-end' }]);
    cleanup();
    state.floating = false;
    mount();
    posted = [];
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'AltRight' }));
    expect(posted).toEqual([]);
  });

  it('preloads without navigating', () => {
    mount();
    fromPage({ type: VARIANT_VIEW, viewId: 'tasks', preload: true });
    expect(state.preloads).toEqual(['tasks']);
    expect(state.clicks).toEqual([]);
  });

  it('ignores a module it does not list and messages from elsewhere', () => {
    mount();
    fromPage({ type: VARIANT_VIEW, viewId: 'reviews' });
    fromPage(
      { type: VARIANT_VIEW, viewId: 'tasks' },
      new MessageChannel().port1
    );
    expect(state.clicks).toEqual([]);
  });

  it('opens the command menu and the New menu', () => {
    mount();
    fromPage({ type: VARIANT_COMMAND, command: 'search' });
    fromPage({ type: VARIANT_COMMAND, command: 'create' });
    expect(state.commandOpen).toHaveBeenCalledOnce();
    expect(state.createOpen).toHaveBeenCalledWith(true);
    expect(state.searchOpen).not.toHaveBeenCalled();
  });

  it('opens the dock search on touch', () => {
    state.touch = true;
    mount();
    fromPage({ type: VARIANT_COMMAND, command: 'search' });
    expect(state.searchOpen).toHaveBeenCalledOnce();
    expect(state.mobileNavigate).toHaveBeenCalledWith('search');
    expect(state.commandOpen).not.toHaveBeenCalled();
  });

  it('forwards Alt+Digit2 by key position and takes it from the app', () => {
    mount();
    const event = new KeyboardEvent('keydown', {
      key: '™',
      code: 'Digit2',
      altKey: true,
      cancelable: true,
    });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(posted).toContainEqual({ type: VARIANT_KEY, key: 'tab', n: 2 });
  });

  it('leaves Alt+digit and Alt+F to a field or editor being typed in', () => {
    mount();
    const textarea = document.createElement('textarea');
    const editor = document.createElement('div');
    editor.setAttribute('contenteditable', 'true');
    document.body.append(textarea, editor);
    for (const [target, code] of [
      [textarea, 'Digit5'],
      [editor, 'Digit5'],
      [editor, 'KeyF'],
    ] as const) {
      const event = new KeyboardEvent('keydown', {
        key: '[',
        code,
        altKey: true,
        cancelable: true,
        bubbles: true,
      });
      target.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(
      posted.filter((m) => (m as { type?: string }).type === VARIANT_KEY)
    ).toEqual([]);
    textarea.remove();
    editor.remove();
  });

  it('forwards Escape only while no dialog is open, leaving it to the app', () => {
    mount();
    const plain = new KeyboardEvent('keydown', {
      key: 'Escape',
      cancelable: true,
    });
    window.dispatchEvent(plain);
    expect(plain.defaultPrevented).toBe(false);
    expect(posted).toContainEqual({ type: VARIANT_KEY, key: 'escape' });

    posted = [];
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.append(dialog);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(posted).toEqual([]);
    dialog.remove();
  });

  it('leaves Escape to a window drag or resize under way', () => {
    mount();
    const title = document.createElement('div');
    document.body.append(title);
    const cancel = vi.fn();
    const down = new MouseEvent('pointerdown', { clientX: 10, clientY: 10 });
    Object.defineProperty(down, 'pointerId', { value: 7 });
    trackPointer(down as PointerEvent, title, {
      move: () => {},
      end: () => {},
      cancel,
    });
    const move = new MouseEvent('pointermove', { clientX: 60, clientY: 10 });
    Object.defineProperty(move, 'pointerId', { value: 7 });
    window.dispatchEvent(move);
    posted = [];
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
    );
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(posted).toEqual([]);
    title.remove();
  });
});

describe('frameKeyOf', () => {
  it('maps Alt+1…9, Alt+F and Escape, nothing else', () => {
    const key = (init: Partial<KeyboardEvent>) =>
      frameKeyOf({
        key: '',
        code: '',
        altKey: false,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
        ...init,
      });
    expect(key({ code: 'Digit9', altKey: true })).toEqual({ key: 'tab', n: 9 });
    expect(key({ code: 'Digit0', altKey: true })).toBeUndefined();
    expect(key({ code: 'KeyF', altKey: true, key: 'ƒ' })).toEqual({
      key: 'focus',
    });
    expect(
      key({ code: 'Digit2', altKey: true, metaKey: true })
    ).toBeUndefined();
    expect(key({ code: 'Digit2' })).toBeUndefined();
    expect(key({ key: 'Escape' })).toEqual({ key: 'escape' });
    expect(key({ key: 'Escape', shiftKey: true })).toBeUndefined();
    // Window keys belong to a floating frame only.
    expect(key({ code: 'KeyM', altKey: true })).toBeUndefined();
    expect(key({ code: 'ArrowLeft', altKey: true })).toBeUndefined();
  });

  it('passes Alt+Shift+D on, by key position, in every frame', () => {
    const key = (init: Partial<KeyboardEvent>, windows: boolean) =>
      frameKeyOf(
        {
          key: 'D',
          code: 'KeyD',
          altKey: true,
          ctrlKey: false,
          metaKey: false,
          shiftKey: true,
          ...init,
        },
        { windows }
      );
    for (const windows of [false, true]) {
      expect(key({}, windows)).toEqual({ key: 'demo' });
      // Option+Shift+D types another character on a Mac: the key position counts.
      expect(key({ key: 'Î' }, windows)).toEqual({ key: 'demo' });
      // Not plain Shift+D (a task's due date in Macro), not Alt+D alone, not with Cmd or Ctrl.
      expect(key({ altKey: false }, windows)).toBeUndefined();
      expect(key({ metaKey: true }, windows)).toBeUndefined();
      expect(key({ ctrlKey: true }, windows)).toBeUndefined();
    }
    // Alt+D without Shift stays the floating frame's "show desktop".
    expect(key({ shiftKey: false }, true)).toEqual({ key: 'desktop' });
    expect(key({ shiftKey: false }, false)).toBeUndefined();
  });

  it('maps the window keys in a floating frame, by key position', () => {
    const key = (init: Partial<KeyboardEvent>) =>
      frameKeyOf(
        {
          key: '',
          code: '',
          altKey: true,
          ctrlKey: false,
          metaKey: false,
          shiftKey: false,
          ...init,
        },
        { windows: true }
      );
    expect(key({ code: 'Backquote', key: 'Dead' })).toEqual({
      key: 'cycle',
      back: false,
    });
    expect(key({ code: 'Backquote', shiftKey: true })).toEqual({
      key: 'cycle',
      back: true,
    });
    expect(key({ code: 'ArrowLeft' })).toEqual({ key: 'snap', dir: 'left' });
    expect(key({ code: 'ArrowUp' })).toEqual({ key: 'snap', dir: 'up' });
    expect(key({ code: 'ArrowDown', shiftKey: true })).toBeUndefined();
    expect(key({ code: 'KeyM', key: 'µ' })).toEqual({ key: 'minimize' });
    expect(key({ code: 'KeyW' })).toEqual({ key: 'close' });
    expect(key({ code: 'KeyO' })).toEqual({ key: 'overview' });
    expect(key({ code: 'KeyD' })).toEqual({ key: 'desktop' });
    expect(key({ code: 'Digit3' })).toEqual({ key: 'tab', n: 3 });
    expect(key({ code: 'KeyM', metaKey: true })).toBeUndefined();
    expect(key({ code: 'KeyM', altKey: false })).toBeUndefined();
    // Escape with Alt (and Shift) held cancels the page's window cycle.
    expect(key({ key: 'Escape' })).toEqual({ key: 'escape' });
    expect(key({ key: 'Escape', shiftKey: true })).toEqual({ key: 'escape' });
    expect(key({ key: 'Escape', altKey: false })).toEqual({ key: 'escape' });
  });

  it('passes on every key of the shared window key table', () => {
    const key = (code: string, shiftKey = false) =>
      frameKeyOf(
        {
          key: '',
          code,
          altKey: true,
          ctrlKey: false,
          metaKey: false,
          shiftKey,
        },
        { windows: true }
      );
    for (const code of [
      ...Object.keys(SNAP_CODES),
      ...Object.keys(WINDOW_CODES),
    ])
      expect(key(code)).toEqual(windowKeyOf({ code, shiftKey: false }));
    expect(key('Backquote', true)).toEqual(
      windowKeyOf({ code: 'Backquote', shiftKey: true })
    );
  });
});

describe('navHref', () => {
  it('adds a Drive type entry filter in the router query form', () => {
    expect(navHref({ id: 'mail', href: '/mail' })).toBe('/mail');
    expect(navHref({ id: 'drive-forms', href: '/drive' })).toBe(
      '/drive?s0.drive.type=form&s0.drive.scope=all'
    );
  });
});
