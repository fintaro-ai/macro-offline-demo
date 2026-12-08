/**
 * The root every UI kit's shell draws: the viewport classes at their
 * boundaries, the attributes it stamps (passing the rest through), and the
 * system-dark signal that drops its media listener when its owner goes.
 */
import { cleanup, render } from '@solidjs/testing-library';
import { createRoot } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSystemDark, KitRoot, kitViewport } from './kit-root';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('kitViewport', () => {
  it('splits phone, tablet and desktop at 700 and 1200 px', () => {
    expect(kitViewport(700)).toBe('phone');
    expect(kitViewport(701)).toBe('tablet');
    expect(kitViewport(1199)).toBe('tablet');
    expect(kitViewport(1200)).toBe('desktop');
  });
});

describe('KitRoot', () => {
  it('stamps the variant, kit, layout, viewport and theme and keeps the rest', () => {
    const { container } = render(() => (
      <KitRoot
        variant="warmthunder-tabs"
        kit="warmthunder"
        layout="tabs"
        width={390}
        theme="dark"
        data-x="1"
        style={{ color: 'red' }}
      >
        <span>inside</span>
      </KitRoot>
    ));
    const root = container.firstElementChild as HTMLElement;
    expect(root.dataset).toMatchObject({
      demoVariant: 'warmthunder-tabs',
      kit: 'warmthunder',
      kitLayout: 'tabs',
      kitViewport: 'phone',
      theme: 'dark',
      x: '1',
    });
    expect(root.style.color).toBe('red');
    expect(root.textContent).toBe('inside');
  });
});

describe('createSystemDark', () => {
  it('follows the system scheme and removes its listener on dispose', async () => {
    let listener: (() => void) | undefined;
    const scheme = {
      matches: true,
      addEventListener: vi.fn((_type: string, fn: () => void) => {
        listener = fn;
      }),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => scheme)
    );
    let dark: (() => boolean) | undefined;
    const dispose = createRoot((dispose) => {
      dark = createSystemDark();
      return dispose;
    });
    // onMount runs after the root's synchronous setup.
    await Promise.resolve();
    expect(dark?.()).toBe(true);
    expect(scheme.addEventListener).toHaveBeenCalledWith(
      'change',
      expect.any(Function)
    );
    scheme.matches = false;
    listener?.();
    expect(dark?.()).toBe(false);
    dispose();
    expect(scheme.removeEventListener).toHaveBeenCalledWith('change', listener);
  });
});
