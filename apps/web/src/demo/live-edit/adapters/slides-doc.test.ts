/** The slides adapter's pure helpers: entry diffs, remembered changes and shape boxes. */
import { describe, expect, it } from 'vitest';
import {
  emptyRefs,
  entryChanges,
  placeholderOf,
  shapeBox,
  slideRefOfShape,
  withChanges,
} from './slides-doc';

describe('slides-doc entries', () => {
  const before = { pptxParts: { a: '1', b: '2' }, pptxSlides: { s: 'x' } };
  const after = { pptxParts: { a: '1', b: '3', c: '4' }, pptxSlides: {} };

  it('lists what turns one set of shared maps into another', () => {
    const changes = entryChanges(before, after);
    expect(changes).toContainEqual({
      container: 'pptxParts',
      key: 'b',
      value: '3',
    });
    expect(changes).toContainEqual({
      container: 'pptxParts',
      key: 'c',
      value: '4',
    });
    expect(changes).toContainEqual({
      container: 'pptxSlides',
      key: 's',
      value: null,
    });
    expect(changes).toHaveLength(3);
    expect(entryChanges(before, before)).toEqual([]);
  });

  it('applies changes to a copy and round-trips the diff', () => {
    const next = withChanges(before, entryChanges(before, after));
    expect(next).toEqual(after);
    expect(before.pptxParts.b).toBe('2');
  });

  it('keeps a new container the engine writes', () => {
    const next = withChanges({}, [
      { container: 'pptxShapes', key: 'k', value: 'v' },
    ]);
    expect(next.pptxShapes).toEqual({ k: 'v' });
  });
});

describe('slides-doc outline helpers', () => {
  const outline = {
    width: 960,
    height: 540,
    slides: [
      {
        id: 7,
        shapes: [
          {
            id: 1,
            placeholder: 'title',
            textEditable: true,
            x: 96,
            y: 54,
            w: 480,
            h: 108,
          },
          {
            id: 2,
            placeholder: 'body',
            textEditable: true,
            x: 0,
            y: 0,
            w: 960,
            h: 540,
          },
          { id: 3, textEditable: true, x: 0, y: 0, w: 10, h: 10 },
        ],
      },
    ],
  } as never;

  it('finds the title and body placeholders', () => {
    expect(placeholderOf(outline, 7, 'title')).toBe(1);
    expect(placeholderOf(outline, 7, 'body')).toBe(2);
    expect(placeholderOf(outline, 8, 'title')).toBeUndefined();
  });

  it('turns a shape box into fractions of the slide', () => {
    expect(shapeBox(outline, { slide: 7, shape: 1 })).toEqual({
      x: 0.1,
      y: 0.1,
      w: 0.5,
      h: 0.2,
    });
    expect(shapeBox(outline, { slide: 7, shape: 99 })).toBeUndefined();
  });

  it('names the slide a shape sits on', () => {
    const refs = emptyRefs();
    refs.slides.set('cover', 7);
    refs.shapes.set('title', { slide: 7, shape: 1 });
    expect(slideRefOfShape(refs, 'title')).toBe('cover');
    expect(slideRefOfShape(refs, 'nope')).toBeUndefined();
  });
});
