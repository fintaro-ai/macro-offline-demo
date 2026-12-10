/**
 * The canvas adapter's pure part, against a real scene read from the golden
 * blank canvas of the demo: every op yields a scene the graphics package
 * accepts, text is typed into labels and free texts, an arrow is bound to
 * its shapes and an op for a missing shape does nothing.
 */

import type { GraphicsDocument } from '@macro-inc/graphics';
import {
  createLoroGraphicsBackendFromDoc,
  readLoroGraphicsDocument,
} from '@macro-inc/graphics/loro';
import { LoroDoc } from 'loro-crdt';
import { describe, expect, it } from 'vitest';
import { canvasSnapshot } from '../../handlers/documents-editors/content/canvas';
import {
  applyCanvasOp,
  CANVAS_COLORS,
  compactOp,
  drawnIds,
  emptyScene,
  labelHeight,
  lineCount,
  parseTextTarget,
  type TypedTexts,
} from './canvas-doc';

function blank(): { doc: LoroDoc; scene: GraphicsDocument; rootId: string } {
  const doc = new LoroDoc();
  doc.import(canvasSnapshot('canvas-doc-test', 'en'));
  const rootId = doc.getMap('canvasMeta').get('rootId') as string;
  return { doc, rootId, scene: readLoroGraphicsDocument(doc, rootId) };
}

function run(
  scene: GraphicsDocument,
  op: Record<string, unknown>,
  typed: TypedTexts
) {
  return applyCanvasOp(scene, { kind: 'x', ...op }, typed);
}

describe('canvas-doc', () => {
  it('parses the typing targets', () => {
    expect(parseTextTarget('label:a-1')).toEqual({ kind: 'label', id: 'a-1' });
    expect(parseTextTarget('text:t')).toEqual({ kind: 'text', id: 't' });
    expect(parseTextTarget('A1')).toBeUndefined();
  });

  it('replaces the place, size and anchors with the compact entry, and leaves other ops alone', () => {
    const box = {
      kind: 'box',
      id: 'b',
      x: 40,
      y: 90,
      w: 170,
      h: 70,
      compact: { x: 20, y: 124, w: 150 },
    };
    expect(compactOp(box)).toEqual({
      kind: 'box',
      id: 'b',
      x: 20,
      y: 124,
      w: 150,
      h: 70,
    });
    expect(
      compactOp({
        kind: 'text-box',
        id: 't',
        x: 40,
        y: 24,
        w: 520,
        size: 24,
        compact: { x: 20, y: 76, w: 350, size: 19 },
      })
    ).toEqual({ kind: 'text-box', id: 't', x: 20, y: 76, w: 350, size: 19 });
    expect(
      compactOp({
        kind: 'link',
        id: 'l',
        from: 'a',
        to: 'b',
        fromAnchor: 'right',
        compact: { fromAnchor: 'bottom', toAnchor: 'left' },
      })
    ).toEqual({
      kind: 'link',
      id: 'l',
      from: 'a',
      to: 'b',
      fromAnchor: 'bottom',
      toAnchor: 'left',
    });
    const plain = { kind: 'box', id: 'p', x: 1, y: 2, w: 3, h: 4 };
    expect(compactOp(plain)).toBe(plain);
    const typing = { kind: 'insert', target: 'label:b', text: 'x' };
    expect(compactOp(typing)).toBe(typing);
  });

  it('draws free text and arrows in the theme inks unless a colour is given', () => {
    const { scene } = blank();
    const typed: TypedTexts = new Map();
    const text = run(
      scene,
      { kind: 'text-box', id: 't', x: 0, y: 0, w: 100 },
      typed
    );
    expect(text?.document.items.t?.appearance.stroke).toBe('var(--color-ink)');
    const own = run(
      scene,
      { kind: 'text-box', id: 't2', x: 0, y: 0, w: 100, color: '#ff0000' },
      typed
    );
    expect(own?.document.items.t2?.appearance.stroke).toBe('#ff0000');
  });

  it('counts the lines of a label', () => {
    expect(lineCount('one')).toBe(1);
    expect(lineCount('one\ntwo')).toBe(2);
    expect(labelHeight('a\nb', 14)).toBeCloseTo(37.8, 1);
  });

  it('draws a shape on top of the others, typed text becomes its label', () => {
    const typed: TypedTexts = new Map();
    const { scene } = blank();
    const first = run(
      scene,
      { kind: 'box', id: 'a', x: 40, y: 40, w: 160, h: 60 },
      typed
    );
    expect(first?.flash).toBe(true);
    const second = run(
      first?.document ?? scene,
      { kind: 'box', id: 'b', x: 300, y: 40, w: 160, h: 60, shape: 'ellipse' },
      typed
    );
    const doc = second?.document as GraphicsDocument;
    const a = doc.items.a;
    const b = doc.items.b;
    expect(a?.type).toBe('rectangle');
    expect(b?.type).toBe('ellipse');
    if (a?.type === 'surface' || b?.type === 'surface' || !a || !b)
      throw new Error('missing');
    expect(a.placement.sortKey < b.placement.sortKey).toBe(true);

    const typedA = run(
      doc,
      { kind: 'insert', target: 'label:a', text: 'Gate' },
      typed
    );
    const typedB = run(
      typedA?.document ?? doc,
      { kind: 'insert', target: 'label:a', text: 'way' },
      typed
    );
    const labelled = typedB?.document.items.a;
    expect(typed.get('label:a')).toBe('Gateway');
    expect(
      labelled &&
        labelled.type === 'rectangle' &&
        labelled.geometry.label?.fontSize
    ).toBeGreaterThan(0);
    const removed = run(
      typedB?.document ?? doc,
      { kind: 'delete', target: 'label:a', count: 3 },
      typed
    );
    expect(typed.get('label:a')).toBe('Gate');
    expect(removed).toBeDefined();
  });

  it('binds an arrow to its shapes and skips one whose shape is missing', () => {
    const typed: TypedTexts = new Map();
    let scene = blank().scene;
    expect(
      run(scene, { kind: 'link', id: 'l', from: 'a', to: 'b' }, typed)
    ).toBeUndefined();
    for (const [id, x] of [
      ['a', 40],
      ['b', 300],
    ] as const) {
      scene =
        run(scene, { kind: 'box', id, x, y: 40, w: 160, h: 60 }, typed)
          ?.document ?? scene;
    }
    const linked = run(
      scene,
      { kind: 'link', id: 'l', from: 'a', to: 'b' },
      typed
    );
    const link = linked?.document.items.l;
    expect(link?.type).toBe('connector');
    if (link?.type !== 'connector') throw new Error('no connector');
    expect(link.geometry.start.binding?.targetId).toBe('a');
    expect(link.geometry.end.binding?.targetId).toBe('b');
    expect(link.geometry.endHead).toBe('arrow');
    // Free ends sit on the sides the arrow is bound to.
    expect(link.geometry.start.point.x).toBe(200);
    expect(link.geometry.end.point.x).toBe(300);
  });

  it('moves, recolours and types into a free text; unknown ids do nothing', () => {
    const typed: TypedTexts = new Map();
    let scene = blank().scene;
    scene =
      run(
        scene,
        { kind: 'text-box', id: 't', x: 10, y: 10, w: 300, size: 24 },
        typed
      )?.document ?? scene;
    scene =
      run(scene, { kind: 'insert', target: 'text:t', text: 'Overview' }, typed)
        ?.document ?? scene;
    const text = scene.items.t;
    expect(text?.type === 'text' && text.geometry.fontSize).toBe(24);
    scene =
      run(scene, { kind: 'box', id: 'a', x: 0, y: 0, w: 100, h: 50 }, typed)
        ?.document ?? scene;
    const moved = run(scene, { kind: 'move', id: 'a', x: 120, y: 80 }, typed);
    expect(
      moved?.document.items.a &&
        'transform' in moved.document.items.a &&
        moved.document.items.a.transform.slice(4)
    ).toEqual([120, 80]);
    const recoloured = run(
      scene,
      { kind: 'recolor', id: 'a', fill: CANVAS_COLORS.rose },
      typed
    );
    const item = recoloured?.document.items.a;
    expect(
      item &&
        item.type !== 'surface' &&
        item.type !== 'group' &&
        item.appearance.fill
    ).toBe(CANVAS_COLORS.rose);
    expect(
      run(scene, { kind: 'move', id: 'nope', x: 1, y: 1 }, typed)
    ).toBeUndefined();
    expect(
      run(scene, { kind: 'insert', target: 'label:nope', text: 'x' }, typed)
    ).toBeUndefined();
  });

  it('refuses a duplicate id, a bad size and an unknown kind', () => {
    const typed: TypedTexts = new Map();
    const scene = run(
      blank().scene,
      { kind: 'box', id: 'a', x: 0, y: 0, w: 100, h: 50 },
      typed
    )?.document as GraphicsDocument;
    expect(() =>
      run(scene, { kind: 'box', id: 'a', x: 0, y: 0, w: 100, h: 50 }, typed)
    ).toThrow(/exists/);
    expect(() =>
      run(scene, { kind: 'box', id: 'z', x: 0, y: 0, w: 0, h: 50 }, typed)
    ).toThrow(/valid/);
    expect(() => run(scene, { kind: 'frobnicate' }, typed)).toThrow(
      /not known/
    );
  });

  it('keeps a sticky note without an outline, slightly turned', () => {
    const typed: TypedTexts = new Map();
    const scene = run(
      blank().scene,
      {
        kind: 'box',
        id: 's',
        x: 40,
        y: 40,
        w: 150,
        h: 110,
        sticky: true,
        fill: CANVAS_COLORS.stickyYellow,
      },
      typed
    )?.document as GraphicsDocument;
    const note = scene.items.s;
    if (!note || note.type === 'surface' || note.type === 'group')
      throw new Error('no note');
    expect(note.appearance.strokeWidth).toBe(0);
    expect(note.transform[1]).not.toBe(0);
  });

  it('commits through the graphics backend and reads back, and clears to the surface', () => {
    const typed: TypedTexts = new Map();
    const { doc, rootId, scene } = blank();
    const change = run(
      scene,
      { kind: 'box', id: 'a', x: 40, y: 40, w: 160, h: 60 },
      typed
    );
    const backend = createLoroGraphicsBackendFromDoc(doc, rootId);
    try {
      backend.commit((change as { document: GraphicsDocument }).document);
    } finally {
      backend.dispose();
    }
    const read = readLoroGraphicsDocument(doc, rootId);
    expect(drawnIds(read)).toContain('a');
    expect(drawnIds(emptyScene(read))).toEqual([]);
    expect(emptyScene(read).items[rootId]).toBeDefined();
  });
});
