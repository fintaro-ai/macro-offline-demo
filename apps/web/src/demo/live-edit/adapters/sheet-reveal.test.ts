// @vitest-environment jsdom
/**
 * `revealCell` scrolls the grid just far enough to bring a cell on screen,
 * past the sticky headers. jsdom has no layout, so the boxes are given by hand.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { revealCell } from './sheet';

type Box = { left: number; top: number; width: number; height: number };

function rect(box: Box): DOMRect {
  return {
    ...box,
    x: box.left,
    y: box.top,
    right: box.left + box.width,
    bottom: box.top + box.height,
    toJSON: () => ({}),
  } as DOMRect;
}

let scroller: HTMLElement;
let scrollTo: ReturnType<typeof vi.fn>;

/** A grid 390 wide and 600 high at the window's origin, with 40 x 30 headers. */
function build(cells: Record<string, Box>, scrollLeft = 0, scrollTop = 0) {
  scroller = document.createElement('div');
  scroller.style.overflowX = 'auto';
  scroller.style.overflowY = 'auto';
  vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue(
    rect({ left: 0, top: 0, width: 390, height: 600 })
  );
  Object.defineProperty(scroller, 'scrollLeft', {
    value: scrollLeft,
    configurable: true,
  });
  Object.defineProperty(scroller, 'scrollTop', {
    value: scrollTop,
    configurable: true,
  });
  scrollTo = vi.fn();
  scroller.scrollTo = scrollTo as unknown as typeof scroller.scrollTo;
  for (const [ref, box] of Object.entries(cells)) {
    const cell = document.createElement('div');
    cell.setAttribute('data-address', ref);
    vi.spyOn(cell, 'getBoundingClientRect').mockReturnValue(rect(box));
    scroller.append(cell);
  }
  document.body.append(scroller);
}

beforeEach(() => {
  document.body.innerHTML = '';
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('revealCell', () => {
  it('leaves the grid alone for a cell that is already on screen', () => {
    build({
      A1: { left: 40, top: 30, width: 170, height: 21 },
      C2: { left: 214, top: 51, width: 84, height: 21 },
    });
    revealCell('C2');
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('scrolls right by the least distance that shows a cell past the right edge', () => {
    build({
      A1: { left: 40, top: 30, width: 170, height: 21 },
      F2: { left: 460, top: 51, width: 96, height: 21 },
    });
    revealCell('F2');
    // The cell's right edge (556) comes to the window's right edge less the margin (378).
    expect(scrollTo).toHaveBeenCalledWith({ left: 178, top: 0 });
  });

  it('scrolls back to a cell that is behind the row headers', () => {
    // Scrolled by 174: A1 sits at -134 now, A2 is hidden under the headers.
    build(
      {
        A1: { left: -134, top: 30, width: 170, height: 21 },
        A2: { left: -134, top: 51, width: 170, height: 21 },
      },
      174
    );
    revealCell('A2');
    expect(scrollTo).toHaveBeenCalledWith({ left: 0, top: 0 });
  });

  it('scrolls down to a cell under the bottom edge and takes the first cell of a range', () => {
    build({
      A1: { left: 40, top: 30, width: 170, height: 21 },
      A30: { left: 40, top: 640, width: 170, height: 21 },
    });
    revealCell('A30:C30');
    expect(scrollTo).toHaveBeenCalledWith({ left: 0, top: 73 });
  });

  it('does nothing for a cell that is not drawn', () => {
    build({ A1: { left: 40, top: 30, width: 170, height: 21 } });
    revealCell('Z99');
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
