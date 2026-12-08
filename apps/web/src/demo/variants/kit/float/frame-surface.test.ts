import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FLOAT_ATTRIBUTE,
  frameElementScheme,
  installFrameSurface,
} from './frame-surface';

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

/**
 * Stands the page's frame element in with an element of this document: the
 * computed scheme follows its `data-theme`, as a kit's root would set it.
 */
function framedDesk() {
  document.body.innerHTML =
    '<div id="page"><div id="owner"></div></div><div id="desk"></div>';
  const owner = document.getElementById('owner') as HTMLElement;
  const page = document.getElementById('page') as HTMLElement;
  const desk = document.getElementById('desk') as HTMLElement;
  vi.spyOn(window, 'frameElement', 'get').mockReturnValue(owner);
  const computed = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element) =>
    element === owner
      ? ({
          colorScheme: page.dataset.theme === 'dark' ? 'dark' : 'normal',
        } as CSSStyleDeclaration)
      : computed(element)
  );
  return { page, desk };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('frameElementScheme', () => {
  it('reads the colour scheme the page computes for the frame element', () => {
    const owner = {
      ownerDocument: {
        defaultView: { getComputedStyle: () => ({ colorScheme: 'dark' }) },
      },
    };
    expect(frameElementScheme({ frameElement: owner } as never)).toBe('dark');
  });

  it('gives nothing without a readable frame element', () => {
    expect(frameElementScheme({ frameElement: null } as never)).toBeUndefined();
    const guarded = {
      get frameElement(): Element {
        throw new Error('cross-origin');
      },
    };
    expect(frameElementScheme(guarded as never)).toBeUndefined();
  });
});

describe('installFrameSurface', () => {
  it('clears the backgrounds above the desk and marks the document, then undoes it', () => {
    document.body.innerHTML =
      '<div id="shell" style="background: white"><div id="layer"><div id="desk"></div></div></div>';
    const desk = document.getElementById('desk') as HTMLElement;
    const shell = document.getElementById('shell') as HTMLElement;
    const layer = document.getElementById('layer') as HTMLElement;
    const undo = installFrameSurface(desk, 'warmthunder');
    const html = document.documentElement;
    expect(html.hasAttribute(FLOAT_ATTRIBUTE)).toBe(true);
    expect(html.getAttribute('data-kit')).toBe('warmthunder');
    expect(shell.style.getPropertyValue('background')).toContain('transparent');
    expect(shell.style.getPropertyPriority('background')).toBe('important');
    expect(layer.style.getPropertyValue('background')).toContain('transparent');
    expect(desk.style.getPropertyValue('background')).toBe('');
    undo();
    expect(html.hasAttribute(FLOAT_ATTRIBUTE)).toBe(false);
    expect(html.hasAttribute('data-kit')).toBe(false);
    expect(shell.style.getPropertyValue('background')).toBe('white');
    expect(layer.style.getPropertyValue('background')).toBe('');
  });
});

describe('installFrameSurface scheme', () => {
  it("follows the frame element's colour scheme as the page changes it", async () => {
    const { page, desk } = framedDesk();
    const html = document.documentElement;
    const undo = installFrameSurface(desk, 'warmthunder');
    expect(html.style.colorScheme).toBe('normal');
    page.dataset.theme = 'dark';
    await settle();
    expect(html.style.colorScheme).toBe('dark');
    undo();
    page.dataset.theme = 'light';
    await settle();
    expect(html.style.getPropertyValue('color-scheme')).toBe('');
  });

  it('stops watching the page once the frame document goes away', async () => {
    const { page, desk } = framedDesk();
    const html = document.documentElement;
    const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect');
    const undo = installFrameSurface(desk, 'warmthunder');
    window.dispatchEvent(new Event('pagehide'));
    expect(disconnect).toHaveBeenCalled();
    page.dataset.theme = 'dark';
    await settle();
    expect(html.style.colorScheme).toBe('normal');
    undo();
  });
});
