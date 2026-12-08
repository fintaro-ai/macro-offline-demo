import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FLOAT_ATTRIBUTE,
  frameElementScheme,
  frameElementTokens,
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

describe('installFrameSurface brand tokens', () => {
  /** A frame element whose computed tokens follow the page root's style. */
  function brandedDesk() {
    document.body.innerHTML =
      '<div id="page"><div id="owner"></div></div><div id="desk"></div>';
    const owner = document.getElementById('owner') as HTMLElement;
    const page = document.getElementById('page') as HTMLElement;
    const desk = document.getElementById('desk') as HTMLElement;
    vi.spyOn(window, 'frameElement', 'get').mockReturnValue(owner);
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      if (element !== owner) return computed(element);
      const kira = (page.getAttribute('style') ?? '').includes('kira');
      const values: Record<string, string> = kira
        ? { '--kit-accent': ' #4b2bd6', '--kit-font-body': 'Manrope' }
        : { '--kit-accent': '#327b82', '--kit-radius': '17px' };
      return {
        colorScheme: 'normal',
        getPropertyValue: (name: string) => values[name] ?? '',
      } as unknown as CSSStyleDeclaration;
    });
    return { page, desk };
  }

  it('reads the tokens the page computes for the frame element', () => {
    brandedDesk();
    expect(frameElementTokens(window)).toEqual({
      '--kit-accent': '#327b82',
      '--kit-radius': '17px',
    });
    expect(frameElementTokens({ frameElement: null } as never)).toEqual({});
  });

  it('copies them onto the frame root, follows a brand change and undoes it', async () => {
    const { page, desk } = brandedDesk();
    const html = document.documentElement;
    const undo = installFrameSurface(desk, 'warmthunder');
    expect(html.style.getPropertyValue('--kit-accent')).toBe('#327b82');
    expect(html.style.getPropertyValue('--kit-radius')).toBe('17px');
    page.setAttribute('style', '--brand: kira');
    await settle();
    expect(html.style.getPropertyValue('--kit-accent')).toBe('#4b2bd6');
    expect(html.style.getPropertyValue('--kit-font-body')).toBe('Manrope');
    // A token the page no longer sets falls back to Macro's own.
    expect(html.style.getPropertyValue('--kit-radius')).toBe('');
    undo();
    expect(html.style.getPropertyValue('--kit-accent')).toBe('');
    expect(html.style.getPropertyValue('--kit-font-body')).toBe('');
  });
});
