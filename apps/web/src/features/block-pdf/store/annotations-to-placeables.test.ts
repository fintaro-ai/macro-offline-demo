import type { PageViewport } from 'pdfjs-dist';
import { describe, expect, it } from 'vitest';
import type { Annotation } from '../type/pdfJs';
import { annotationsToPlaceables } from './placeables';

const viewport = { width: 600, height: 800 } as PageViewport;

const square = (over: Partial<Annotation> = {}) =>
  ({
    subtype: 'Square',
    rect: [60, 400, 300, 480],
    rawColor: [1, 0, 0],
    borderStyle: { width: 2 },
    ...over,
  }) as unknown as Annotation;

const shapeFill = (annotation: Annotation) => {
  const [placeable] = annotationsToPlaceables({
    pageIndex: 0,
    annotations: [annotation],
    pageViewport: viewport,
  });
  if (placeable?.payloadType !== 'shape-annotation') throw new Error('shape');
  return placeable.payload.fillColor;
};

describe('annotationsToPlaceables', () => {
  it('keeps a shape without an interior colour an outline', () => {
    expect(shapeFill(square()).alpha).toBe(0);
  });

  it('fills a shape with its interior colour', () => {
    expect(shapeFill(square({ rawInteriorColor: [0, 0, 1] } as never))).toEqual(
      { red: 0, green: 0, blue: 1 }
    );
  });
});
