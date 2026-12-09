/**
 * Kulisse's shell over a stand-in live frame that records what the page
 * posts and lets the test answer with the frame's reports: the dock from
 * `VARIANT_NAV`, the strip from `VARIANT_WINDOWS`, a press on a module or a
 * card, Shift to pair, the stage switch, Alt+number, the saved deck and the
 * exit.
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
import { STORAGE_KEY } from './state';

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

const { KulisseShell } = await import('./shell');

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

const RECT = { left: 0, top: 0, width: 1, height: 1 };

function info(
  pane: string,
  viewId: string,
  patch: Partial<VariantWindowInfo> = {}
): VariantWindowInfo {
  return {
    pane,
    viewId,
    title: viewId.toUpperCase(),
    href: `/${viewId}`,
    rect: RECT,
    state: 'min',
    snap: 'none',
    active: false,
    z: 0,
    ...patch,
  };
}

/** The frame reports its windows: Mail on the stage, Tasks and Home waiting. */
let seq = 0;
function report(windows: VariantWindowInfo[]) {
  frame.props?.onWindows?.({
    type: VARIANT_WINDOWS,
    windows,
    overview: false,
    seq: ++seq,
  });
}
const THREE = () => [
  info('p1', 'mail', { state: 'max', active: true, z: 2 }),
  info('p2', 'tasks', { z: 1 }),
  info('p3', 'home', { z: 0 }),
];

function mount(onExit = () => undefined) {
  const view = render(() => (
    <KulisseShell
      variant="kulisse"
      kit="kulisse"
      layout="windows"
      onExit={onExit}
    />
  ));
  frame.props?.onNav?.(NAV);
  return view;
}

const entry = (container: HTMLElement, id: string) =>
  container.querySelector<HTMLElement>(`[data-kit-launch="${id}"]`);
const card = (container: HTMLElement, pane: string) =>
  container.querySelector<HTMLElement>(`[data-kit-card="${pane}"]`);
const ops = () =>
  frame.posted.filter((message) => message.type === VARIANT_WINDOW);

beforeEach(() => {
  frame.posted = [];
  frame.props = undefined;
  seq = 0;
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Kulisse shell', () => {
  it('draws its root, the stage and the modules the frame reports', () => {
    const { container } = mount();
    const root = container.querySelector('[data-kit="kulisse"]');
    expect(root?.getAttribute('data-demo-variant')).toBe('kulisse');
    expect(root?.getAttribute('data-kit-layout')).toBe('windows');
    expect(root?.classList.contains('ku-stage')).toBe(true);
    expect(entry(container, 'mail')).not.toBeNull();
    expect(entry(container, 'tasks')).not.toBeNull();
    expect(frame.props?.float).toBe(true);
  });

  it('shows the waiting windows as cards and the stage title in the top line', () => {
    const { container } = mount();
    report(THREE());
    expect(card(container, 'p2')).not.toBeNull();
    expect(card(container, 'p3')).not.toBeNull();
    expect(card(container, 'p1')).toBeNull();
    expect(container.querySelector('.ku-now')?.textContent).toBe('Email');
  });

  it('swaps a pressed card with the window on the stage', () => {
    const { container } = mount();
    report(THREE());
    frame.posted = [];
    fireEvent.click(
      card(container, 'p2')?.querySelector('.ku-card-main') as HTMLElement
    );
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'focus', pane: 'p2' })
    );
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'snap', pane: 'p2', zone: 'max' })
    );
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'minimize', pane: 'p1' })
    );
    // The old front waits where the card was.
    expect(card(container, 'p1')).not.toBeNull();
    expect(card(container, 'p2')).toBeNull();
  });

  it('shows a card beside the front window on Shift-click', () => {
    const { container } = mount();
    report(THREE());
    frame.posted = [];
    fireEvent.click(
      card(container, 'p3')?.querySelector('.ku-card-main') as HTMLElement,
      { shiftKey: true }
    );
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'snap', pane: 'p1', zone: 'left' })
    );
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'snap', pane: 'p3', zone: 'right' })
    );
    expect(container.querySelector('.ku-now')?.textContent).toContain('Email');
    expect(container.querySelector('.ku-now')?.textContent).toContain('Home');
  });

  it('brings a waiting module forward from the dock', () => {
    const { container } = mount();
    report(THREE());
    frame.posted = [];
    fireEvent.click(entry(container, 'tasks') as HTMLElement);
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'snap', pane: 'p2', zone: 'max' })
    );
    expect(ops().some((op) => op.op === 'open')).toBe(false);
  });

  it('opens a module with no window as a window', () => {
    const { container } = mount();
    report(THREE());
    frame.posted = [];
    fireEvent.click(
      entry(container, 'channels') ?? (entry(container, 'mail') as HTMLElement),
      {
        shiftKey: true,
      }
    );
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'open', newWindow: true })
    );
  });

  it('puts the windows back to float when the stage goes off, and back again', () => {
    const { container } = mount();
    report(THREE());
    frame.posted = [];
    const stage = container.querySelector('[role="switch"]') as HTMLElement;
    fireEvent.click(stage);
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'restore', pane: 'p1' })
    );
    const root = container.querySelector('[data-kit="kulisse"]');
    expect(root?.classList.contains('ku-stage')).toBe(false);
    expect(container.querySelector('.ku-strip')).toBeNull();
    expect(stage.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(stage);
    expect(root?.classList.contains('ku-stage')).toBe(true);
  });

  it('opens an entry by its Alt number', () => {
    const { container } = mount();
    report(THREE());
    frame.posted = [];
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'Digit3', key: '3', altKey: true })
    );
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'snap', pane: 'p2', zone: 'max' })
    );
    expect(container.querySelector('[data-kit="kulisse"]')).not.toBeNull();
  });

  it('goes back to the window before on Escape', () => {
    const { container } = mount();
    report(THREE());
    fireEvent.click(
      card(container, 'p2')?.querySelector('.ku-card-main') as HTMLElement
    );
    // The frame answers: Tasks is on the stage now.
    report([
      info('p1', 'mail', { z: 1 }),
      info('p2', 'tasks', { state: 'max', active: true, z: 2 }),
      info('p3', 'home', { z: 0 }),
    ]);
    frame.posted = [];
    // From the kit's own chrome (the focused dock entry) Escape goes back.
    fireEvent.keyDown(entry(container, 'tasks') as HTMLElement, {
      key: 'Escape',
    });
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'focus', pane: 'p1' })
    );
  });

  it('keeps the window Escape went back to while the frame catches up', () => {
    const { container } = mount();
    report(THREE());
    fireEvent.click(
      card(container, 'p2')?.querySelector('.ku-card-main') as HTMLElement
    );
    report([
      info('p1', 'mail', { z: 1 }),
      info('p2', 'tasks', { state: 'max', active: true, z: 2 }),
      info('p3', 'home', { z: 0 }),
    ]);
    fireEvent.keyDown(entry(container, 'tasks') as HTMLElement, {
      key: 'Escape',
    });
    frame.posted = [];
    // A report from before the ops took effect: Mail still minimized. It is
    // the frame catching up, not Mail being minimized from outside.
    report([
      info('p1', 'mail', { z: 1 }),
      info('p2', 'tasks', { state: 'max', active: true, z: 2 }),
      info('p3', 'home', { z: 0 }),
    ]);
    vi.advanceTimersByTime(500);
    expect(ops()).not.toContainEqual(
      expect.objectContaining({ op: 'focus', pane: 'p2' })
    );
    expect(container.querySelector('.ku-topline')?.textContent).toContain(
      'Email'
    );
  });

  it('goes back from a window that was just opened', () => {
    const { container } = mount();
    report([
      info('p1', 'mail', { state: 'max', active: true, z: 1 }),
      info('p3', 'home', { z: 0 }),
    ]);
    // A new window (Tasks) opens and takes the stage over Mail.
    report([
      info('p1', 'mail', { z: 1 }),
      info('p2', 'tasks', { state: 'max', active: true, z: 2 }),
      info('p3', 'home', { z: 0 }),
    ]);
    frame.posted = [];
    fireEvent.keyDown(entry(container, 'tasks') as HTMLElement, {
      key: 'Escape',
    });
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'focus', pane: 'p1' })
    );
  });

  it('leaves Escape from Macro’s content to Macro', () => {
    const { container } = mount();
    report(THREE());
    fireEvent.click(
      card(container, 'p2')?.querySelector('.ku-card-main') as HTMLElement
    );
    report([
      info('p1', 'mail', { z: 1 }),
      info('p2', 'tasks', { state: 'max', active: true, z: 2 }),
      info('p3', 'home', { z: 0 }),
    ]);
    frame.posted = [];
    // Escape pressed in the frame (a menu or dialog of Macro) is reported.
    frame.props?.onKey?.({ key: 'escape' });
    // And an Escape on the page, outside the kit's chrome, is not the kit's.
    const outside = container.querySelector('[data-testid="live-frame"]');
    fireEvent.keyDown(outside as HTMLElement, { key: 'Escape' });
    expect(ops()).toEqual([]);
  });

  it('saves the deck as modules, never pane ids', () => {
    const { container } = mount();
    report(THREE());
    fireEvent.click(
      card(container, 'p2')?.querySelector('.ku-card-main') as HTMLElement
    );
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(saved.schema).toBe(2);
    expect(saved.deck).toEqual({
      front: ['tasks'],
      strip: [['mail'], ['home']],
    });
  });

  it('leaves for Macro from its exit', () => {
    const onExit = vi.fn();
    const { container } = mount(onExit);
    const exit = container.querySelector<HTMLElement>('.ku-top-button.ku-exit');
    fireEvent.click(exit as HTMLElement);
    expect(onExit).toHaveBeenCalledOnce();
  });

  it('keeps VARIANT_VIEW for a press on the module already in front', () => {
    const { container } = mount();
    report(THREE());
    frame.posted = [];
    fireEvent.click(entry(container, 'mail') as HTMLElement);
    expect(
      frame.posted.some(
        (message) => message.type === VARIANT_VIEW && message.viewId === 'mail'
      )
    ).toBe(true);
  });
});
