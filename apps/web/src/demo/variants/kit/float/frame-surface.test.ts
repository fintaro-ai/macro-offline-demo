import { afterEach, describe, expect, it } from 'vitest';
import {
  FLOAT_ATTRIBUTE,
  frameElementScheme,
  installFrameSurface,
} from './frame-surface';

afterEach(() => {
  document.body.innerHTML = '';
});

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
