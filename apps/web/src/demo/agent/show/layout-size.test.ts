import { createRoot } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElementSize, STAGE_ATTRIBUTE } from './layout-size';

/** An element laid out 400 x 200, painted half as large again. */
function enlarged(): HTMLElement {
  const element = document.createElement('div');
  vi.spyOn(element, 'offsetWidth', 'get').mockReturnValue(400);
  vi.spyOn(element, 'offsetHeight', 'get').mockReturnValue(200);
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 600, 300)
  );
  return element;
}

function measured(element: HTMLElement) {
  return createRoot((dispose) => {
    const { width, height } = createElementSize(element);
    dispose();
    return { width, height };
  });
}

// jsdom lays nothing out, so nothing in it ever changes its size.
class StillObserver {
  observe() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', StillObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute(STAGE_ATTRIBUTE);
  vi.restoreAllMocks();
});

describe('createElementSize', () => {
  it('reads the painted box, as the original does', () => {
    expect(measured(enlarged())).toEqual({ width: 600, height: 300 });
  });

  it('reads the size of the layout while a show enlarges the page', () => {
    document.documentElement.setAttribute(STAGE_ATTRIBUTE, '');
    expect(measured(enlarged())).toEqual({ width: 400, height: 200 });
  });
});
