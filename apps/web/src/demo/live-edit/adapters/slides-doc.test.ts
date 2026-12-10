/** The slides adapter's pure helpers: entry diffs, remembered changes and shape boxes. */
import { describe, expect, it } from 'vitest';
import {
  emptyRefs,
  entryChanges,
  placeholderOf,
  planSlideOp,
  shapeBox,
  slideRefOfShape,
  textBoxesOf,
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

describe('slides-doc adopt on a slide without placeholders', () => {
  // The sample's cover: a full-bleed rectangle and three text boxes.
  const outline = {
    width: 960,
    height: 540,
    slides: [
      {
        id: 256,
        shapes: [
          {
            id: 2,
            kind: 'shape',
            textEditable: true,
            hidden: false,
            x: 0,
            y: 0,
            w: 960,
            h: 540,
          },
          {
            id: 5,
            kind: 'text',
            textEditable: true,
            hidden: false,
            x: 65,
            y: 446,
            w: 828,
            h: 43,
          },
          {
            id: 3,
            kind: 'text',
            textEditable: true,
            hidden: false,
            x: 65,
            y: 166,
            w: 828,
            h: 100,
          },
          {
            id: 4,
            kind: 'text',
            textEditable: true,
            hidden: false,
            x: 65,
            y: 274,
            w: 828,
            h: 72,
          },
          {
            id: 6,
            kind: 'text',
            textEditable: true,
            hidden: true,
            x: 0,
            y: 0,
            w: 5,
            h: 5,
          },
        ],
      },
    ],
  } as never;

  it('lists the visible text boxes in reading order', () => {
    expect(textBoxesOf(outline, 256)).toEqual([3, 4, 5]);
    expect(textBoxesOf(outline, 1)).toEqual([]);
  });

  it('binds the title and body to the first two boxes and empties the third', () => {
    const facts = { width: 960, height: 540, layouts: [] };
    const plan = planSlideOp(
      {
        kind: 'adopt',
        ref: 'cover',
        index: 0,
        title: 't',
        body: 'b',
        clearRest: true,
      },
      facts,
      new Map(),
      'en'
    );
    const refs = emptyRefs();
    const [bind, clear] = plan?.stages ?? [];
    bind?.bindOutline?.(outline, refs);
    expect(refs.shapes.get('t')).toEqual({ slide: 256, shape: 3 });
    expect(refs.shapes.get('b')).toEqual({ slide: 256, shape: 4 });
    expect(clear?.ops(refs)).toEqual([
      { op: 'setText', slide: 256, shape: 5, text: '' },
    ]);
  });

  it('leaves the other boxes alone without clearRest', () => {
    const plan = planSlideOp(
      { kind: 'adopt', ref: 'cover', index: 0, title: 't' },
      { width: 960, height: 540, layouts: [] },
      new Map(),
      'en'
    );
    const refs = emptyRefs();
    const [bind, clear] = plan?.stages ?? [];
    bind?.bindOutline?.(outline, refs);
    expect(clear?.ops(refs)).toEqual([]);
  });
});
