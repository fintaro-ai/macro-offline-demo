/**
 * A kit view's window copies the page's tokens from its frame element and
 * reads them again whenever the page around the frame changes, an accent
 * change included (no scheme change on the frame's own root).
 */
import { cleanup, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installFrameSurface } from '../kit/float/frame-surface';

vi.mock('@components/app/split-layout/layoutUtils', () => ({
  useSplitPanelOrThrow: () => ({ handle: { setDisplayName: () => undefined } }),
}));
vi.mock('../../store/current', () => ({
  getDemoStore: () => ({ on: () => () => undefined }),
}));
vi.mock('./data/http-transport', () => ({ httpTransport: () => ({}) }));
vi.mock('./data/macro-backend', () => ({ createMacroBackend: () => ({}) }));
vi.mock('./native-views', () => ({
  NativeView: (props: { view: string }) => (
    <div data-testid={`native-${props.view}`} />
  ),
}));

const { WtNativeBoardWindow } = await import('./native-window');

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** The page's kit root, standing in as this frame's element. */
function framedPage() {
  document.body.innerHTML = '<div id="owner"></div><div id="desk"></div>';
  const owner = document.getElementById('owner') as HTMLElement;
  const desk = document.getElementById('desk') as HTMLElement;
  owner.style.setProperty('--accent', '#cc5500');
  vi.spyOn(window, 'frameElement', 'get').mockReturnValue(owner);
  const computed = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element) =>
    element === owner
      ? ({
          colorScheme: 'light',
          getPropertyValue: (name: string) =>
            owner.style.getPropertyValue(name),
        } as CSSStyleDeclaration)
      : computed(element)
  );
  return { owner, desk };
}

describe('a native window', () => {
  it("follows the page's accent without a scheme change", async () => {
    const { owner, desk } = framedPage();
    const undo = installFrameSurface(desk, 'warmthunder');
    render(() => <WtNativeBoardWindow />);
    const root = document.querySelector(
      '[data-wt-native-window="board"]'
    ) as HTMLElement;
    expect(root.style.getPropertyValue('--accent')).toBe('#cc5500');
    owner.style.setProperty('--accent', '#2255aa');
    await settle();
    expect(root.style.getPropertyValue('--accent')).toBe('#2255aa');
    expect(root.dataset.theme).toBe('light');
    undo();
  });
});
