/**
 * UIX's shell over a stand-in live frame that records what the page
 * posts and lets the test answer with the frame's reports: the launcher
 * from `VARIANT_NAV`, a press on a module, Alt+number, the kit's own view
 * and the exit.
 */
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  VARIANT_NAV,
  VARIANT_VIEW,
  type VariantNavMessage,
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
    kits: () => [{ id: 'macro', name: 'Macro' }],
    activeKit: () => ({ id: 'macro', status: 'original' }),
    activate: () => {},
  }),
}));
vi.mock('./native-views', () => ({
  NativeView: (props: { id: string }) => (
    <div data-testid={`native-${props.id}`} />
  ),
}));

const { UixShell } = await import('./shell');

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
    <UixShell variant="uix" kit="uix" layout="pane" onExit={onExit} />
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

describe('UIX shell', () => {
  it('draws its root and the modules the frame reports', () => {
    const { container } = mount();
    const root = container.querySelector('[data-kit="uix"]');
    expect(root?.getAttribute('data-demo-variant')).toBe('uix');
    expect(root?.getAttribute('data-kit-layout')).toBe('pane');
    expect(entry(container, 'mail')).not.toBeNull();
    expect(entry(container, 'tasks')).not.toBeNull();
  });

  it('shows a pressed module in the frame', () => {
    const { container } = mount();
    fireEvent.click(entry(container, 'tasks') as HTMLElement);
    expect(frame.posted).toContainEqual({
      type: VARIANT_VIEW,
      viewId: 'tasks',
    });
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

  it('shows its own view without asking the frame', () => {
    const { container, getByTestId } = mount();
    const before = frame.posted.length;
    fireEvent.click(entry(container, 'uix-today') as HTMLElement);
    expect(getByTestId('native-uix-today')).toBeTruthy();
    expect(
      container.querySelector('[data-kit-view="uix-today"]')
    ).not.toBeNull();
    expect(frame.posted.length).toBe(before);
  });

  it('leaves for Macro from its exit', () => {
    const onExit = vi.fn();
    const { container } = mount(onExit);
    const exit = container.querySelector<HTMLElement>('.ux-exit');
    fireEvent.click(exit as HTMLElement);
    expect(onExit).toHaveBeenCalledOnce();
  });
});
