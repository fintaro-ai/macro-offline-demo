/**
 * Fensterbank's shell over a stand-in live frame that records what the page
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
    activeKit: () => ({ id: 'macro', status: 'original' }),
  }),
}));

const { FensterbankShell } = await import('./shell');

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
    <FensterbankShell
      variant="fensterbank"
      kit="fensterbank"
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

describe('Fensterbank shell', () => {
  it('draws its root and the modules the frame reports', () => {
    const { container } = mount();
    const root = container.querySelector('[data-kit="fensterbank"]');
    expect(root?.getAttribute('data-demo-variant')).toBe('fensterbank');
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

  it('leaves for Macro from its exit', () => {
    const onExit = vi.fn();
    const { container } = mount(onExit);
    const exit = container.querySelector<HTMLElement>('.fb-exit');
    fireEvent.click(exit as HTMLElement);
    expect(onExit).toHaveBeenCalledOnce();
  });
});
