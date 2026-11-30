import { describe, expect, it } from 'vitest';
import {
  fitSize,
  INITIAL_VIEW,
  MAX_SCALE,
  MIN_SCALE,
  mermaidAltText,
  panView,
  viewAfterKey,
  zoomView,
} from './mermaid-viewer';

const container = { width: 400, height: 300 };
const content = { width: 400, height: 200 };

describe('zoomView', () => {
  it('multiplies the scale by the factor', () => {
    expect(zoomView(INITIAL_VIEW, 2, container, content).scale).toBe(2);
  });

  it('clamps the scale to its limits', () => {
    expect(zoomView(INITIAL_VIEW, 1000, container, content).scale).toBe(
      MAX_SCALE
    );
    expect(zoomView(INITIAL_VIEW, 0.0001, container, content).scale).toBe(
      MIN_SCALE
    );
  });

  it('keeps the point under the origin fixed while zooming', () => {
    // 100px right of the container's center stays at 100px after a 2x zoom.
    const next = zoomView(INITIAL_VIEW, 2, container, content, {
      x: 100,
      y: 0,
    });
    expect(next.scale).toBe(2);
    expect(next.x).toBe(-100);
    expect(next.y).toBe(0);
  });

  it('centers the diagram again when zoomed back to its fit size or less', () => {
    const zoomed = { scale: 2, x: 120, y: 0 };
    expect(zoomView(zoomed, 0.5, container, content)).toEqual({
      scale: 1,
      x: 0,
      y: 0,
    });
  });
});

describe('panView', () => {
  it('does not move a diagram that is not zoomed in', () => {
    expect(panView(INITIAL_VIEW, 50, 50, container, content)).toEqual(
      INITIAL_VIEW
    );
  });

  it('moves a zoomed diagram and stops at its edge', () => {
    const zoomed = { scale: 2, x: 0, y: 0 };
    // Content is 800 wide at 2x in a 400 container: 200 of room each way.
    expect(panView(zoomed, 30, 0, container, content)).toEqual({
      scale: 2,
      x: 30,
      y: 0,
    });
    expect(panView(zoomed, 999, 0, container, content).x).toBe(200);
    expect(panView(zoomed, -999, 0, container, content).x).toBe(-200);
    // Content is 400 high at 2x in a 300 container: 50 of room each way.
    expect(panView(zoomed, 0, 999, container, content).y).toBe(50);
  });
});

describe('viewAfterKey', () => {
  const zoomed = { scale: 2, x: 0, y: 0 };

  it('zooms with + and -, = and _', () => {
    expect(viewAfterKey(INITIAL_VIEW, '+', container, content)?.scale).toBe(
      1.25
    );
    expect(viewAfterKey(INITIAL_VIEW, '=', container, content)?.scale).toBe(
      1.25
    );
    expect(viewAfterKey(zoomed, '-', container, content)?.scale).toBe(1.6);
    expect(viewAfterKey(zoomed, '_', container, content)?.scale).toBe(1.6);
  });

  it('resets with 0', () => {
    expect(
      viewAfterKey({ scale: 3, x: 5, y: 5 }, '0', container, content)
    ).toEqual(INITIAL_VIEW);
  });

  it('pans a zoomed diagram with the arrow keys', () => {
    expect(viewAfterKey(zoomed, 'ArrowLeft', container, content)?.x).toBe(40);
    expect(viewAfterKey(zoomed, 'ArrowRight', container, content)?.x).toBe(-40);
    expect(viewAfterKey(zoomed, 'ArrowUp', container, content)?.y).toBe(40);
    expect(viewAfterKey(zoomed, 'ArrowDown', container, content)?.y).toBe(-40);
  });

  it('leaves arrows and other keys to the page when there is nothing to do', () => {
    expect(
      viewAfterKey(INITIAL_VIEW, 'ArrowDown', container, content)
    ).toBeUndefined();
    expect(viewAfterKey(zoomed, 'a', container, content)).toBeUndefined();
    expect(viewAfterKey(zoomed, 'Tab', container, content)).toBeUndefined();
  });
});

describe('mermaidAltText', () => {
  const fallback = 'Mermaid diagram';

  it('falls back when the source says nothing', () => {
    expect(mermaidAltText('graph TD\n A-->B', fallback)).toBe(fallback);
  });

  it('uses accTitle and accDescr', () => {
    const source =
      'graph TD\n accTitle: Release flow\n accDescr: From build to deploy\n A-->B';
    expect(mermaidAltText(source, fallback)).toBe(
      'Release flow: From build to deploy'
    );
  });

  it('uses either one alone', () => {
    expect(
      mermaidAltText('graph TD\naccTitle: Only title\nA-->B', fallback)
    ).toBe('Only title');
    expect(
      mermaidAltText('graph TD\naccDescr: Only text\nA-->B', fallback)
    ).toBe('Only text');
  });

  it('reads a multi-line accDescr block', () => {
    const source =
      'graph TD\naccDescr {\n  First line\n  second line\n}\nA-->B';
    expect(mermaidAltText(source, fallback)).toBe('First line second line');
  });
});

describe('fitSize', () => {
  it('shrinks a picture to fit the box and keeps its shape', () => {
    expect(
      fitSize({ width: 800, height: 400 }, { width: 400, height: 300 })
    ).toEqual({ width: 400, height: 200 });
  });

  it('never enlarges a small picture', () => {
    expect(
      fitSize({ width: 100, height: 50 }, { width: 400, height: 300 })
    ).toEqual({ width: 100, height: 50 });
  });

  it('keeps the size while the box has none', () => {
    expect(
      fitSize({ width: 100, height: 50 }, { width: 0, height: 0 })
    ).toEqual({ width: 100, height: 50 });
  });
});
