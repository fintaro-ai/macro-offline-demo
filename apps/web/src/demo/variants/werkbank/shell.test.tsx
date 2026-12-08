/**
 * Werkbank's shell over a stand-in live frame that records what the page
 * posts and lets the test answer with the frame's reports: the launcher
 * from `VARIANT_NAV`, a press on a module, Alt+number, the kit's own view
 * and the exit.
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
import type { LiveFrameProps } from '../kit/live-frame';

type FrameHooks = { props?: LiveFrameProps; posted: Record<string, unknown>[] };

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

const { WerkbankShell } = await import('./shell');
const { STORAGE_KEY } = await import('./state');

const NAV: VariantNavMessage = {
  type: VARIANT_NAV,
  items: [
    { id: 'home', href: '/home' },
    { id: 'mail', href: '/mail' },
    { id: 'tasks', href: '/tasks' },
  ],
  active: 'home',
  unread: {},
};

function mount(onExit = () => undefined) {
  const view = render(() => (
    <WerkbankShell
      variant="werkbank"
      kit="werkbank"
      layout="windows"
      onExit={onExit}
    />
  ));
  frame.props?.onNav?.(NAV);
  return view;
}

const entry = (container: HTMLElement, id: string) =>
  container.querySelector<HTMLElement>(`[data-kit-launch="${id}"]`);

beforeEach(() => {
  frame.posted = [];
  frame.props = undefined;
  localStorage.clear();
});
afterEach(cleanup);

describe('Werkbank shell', () => {
  it('draws its root and the modules the frame reports', () => {
    const { container } = mount();
    const root = container.querySelector('[data-kit="werkbank"]');
    expect(root?.getAttribute('data-demo-variant')).toBe('werkbank');
    expect(root?.getAttribute('data-kit-layout')).toBe('windows');
    expect(entry(container, 'mail')).not.toBeNull();
    expect(entry(container, 'tasks')).not.toBeNull();
  });

  it('opens a pressed module as a window', () => {
    const { container } = mount();
    fireEvent.click(entry(container, 'tasks') as HTMLElement);
    const ops = frame.posted.filter(
      (message) => message.type === VARIANT_WINDOW
    );
    expect(ops).toContainEqual(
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

  it('leaves for Macro from the controls flyout and from the File menu', () => {
    const onExit = vi.fn();
    const { container } = mount(onExit);
    fireEvent.click(
      container.querySelector<HTMLElement>('[data-wb-flyout]') as HTMLElement
    );
    fireEvent.click(
      container.querySelector<HTMLElement>('.wb-exit') as HTMLElement
    );
    expect(onExit).toHaveBeenCalledOnce();
    fireEvent.click(
      container.querySelector<HTMLElement>('[data-menu="file"]') as HTMLElement
    );
    fireEvent.click(
      container.querySelector<HTMLElement>(
        '[data-menu-item="exit"]'
      ) as HTMLElement
    );
    expect(onExit).toHaveBeenCalledTimes(2);
  });
});

const windowInfo = (
  pane: string,
  z: number,
  extra: Partial<VariantWindowInfo> = {}
): VariantWindowInfo => ({
  pane,
  viewId: 'mail',
  title: `Mail ${pane}`,
  href: '/mail',
  rect: { left: 0, top: 0, width: 0.5, height: 0.5 },
  state: 'normal',
  snap: 'none',
  active: false,
  z,
  ...extra,
});

function report(windows: VariantWindowInfo[], overview = false) {
  frame.props?.onWindows?.({
    type: VARIANT_WINDOWS,
    windows,
    overview,
    seq: ++seq,
  });
}
let seq = 0;

const ops = () =>
  frame.posted.filter((message) => message.type === VARIANT_WINDOW);

describe('Werkbank menu line and desk', () => {
  it("names the front window's module in bold and runs its menu items", () => {
    const { container } = mount();
    report([windowInfo('a', 0), windowInfo('b', 1, { active: true })]);
    expect(container.querySelector('[data-wb-appname]')?.textContent).toBe(
      'Email'
    );
    fireEvent.click(
      container.querySelector<HTMLElement>(
        '[data-menu="window"]'
      ) as HTMLElement
    );
    fireEvent.click(
      container.querySelector<HTMLElement>(
        '[data-menu-item="snap-left"]'
      ) as HTMLElement
    );
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'snap', pane: 'b', zone: 'left' })
    );
    // The menu closes once an item has run.
    expect(container.querySelector('.wb-menu')).toBeNull();
  });

  it('opens the front module in a new window from File', () => {
    const { container } = mount();
    report([windowInfo('b', 0, { active: true, viewId: 'tasks' })]);
    fireEvent.click(
      container.querySelector<HTMLElement>('[data-menu="file"]') as HTMLElement
    );
    fireEvent.click(
      container.querySelector<HTMLElement>(
        '[data-menu-item="new-window"]'
      ) as HTMLElement
    );
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'open', viewId: 'tasks', newWindow: true })
    );
  });

  it('shows every window on F3 and leaves the overview on Escape', () => {
    mount();
    report([windowInfo('a', 0, { active: true })]);
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'F3', key: 'F3' })
    );
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'overview', on: true })
    );
    report([windowInfo('a', 0, { active: true })], true);
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' })
    );
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'overview', on: false })
    );
  });

  it('puts a minimized window in the dock and flies it back from its tile', () => {
    const { container } = mount();
    report([
      windowInfo('a', 0, { active: true }),
      windowInfo('b', 1, { state: 'min' }),
    ]);
    const tile = container.querySelector<HTMLElement>('[data-wb-away="b"]');
    expect(tile).not.toBeNull();
    fireEvent.click(tile as HTMLElement);
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'restore', pane: 'b' })
    );
  });

  it('minimizes the front window with Alt+M', () => {
    mount();
    report([windowInfo('a', 0), windowInfo('b', 1, { active: true })]);
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'KeyM', key: 'µ', altKey: true })
    );
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'minimize', pane: 'b' })
    );
  });

  it('keeps the theme the person chose and draws it on the root', () => {
    const { container } = mount();
    fireEvent.click(
      container.querySelector<HTMLElement>('[data-wb-flyout]') as HTMLElement
    );
    fireEvent.click(
      container.querySelector<HTMLElement>(
        '[data-theme-choice="dark"]'
      ) as HTMLElement
    );
    expect(
      container
        .querySelector('[data-kit="werkbank"]')
        ?.getAttribute('data-theme')
    ).toBe('dark');
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as {
      theme?: string;
    };
    expect(stored.theme).toBe('dark');
  });

  it("runs Search from the menu line through Macro's command menu", () => {
    const { container } = mount();
    fireEvent.click(
      container.querySelector<HTMLElement>(
        '.wb-top-right button'
      ) as HTMLElement
    );
    expect(frame.posted.some((message) => message.command === 'search')).toBe(
      true
    );
  });
});
