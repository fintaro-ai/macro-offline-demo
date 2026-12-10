/**
 * The canvas adapter's pure part: how one agent's operation changes the scene
 * of a canvas (`GraphicsDocument`). No Loro, no page: the adapter reads the
 * scene from its copy of the room's document, applies an op here and commits
 * the new scene through the graphics backend, so the open editor merges it
 * like a collaborator's edit.
 *
 * Operations (`EditOp.kind`):
 * - `box`: a shape. `{ id, shape?, x, y, w, h, fill?, stroke?, strokeWidth?,
 *   radius?, dashed?, opacity?, sticky? }`. It starts without a
 *   label; text typed into `label:<id>` becomes its label.
 * - `text-box`: a free text. `{ id, x, y, w, size?, color? }`; typed into
 *   `text:<id>`.
 * - `link`: a connector bound to two shapes. `{ id, from, to, fromAnchor?,
 *   toAnchor?, route?, head?, color?, dashed? }`; the arrow follows the
 *   shapes when they move.
 * - `move` (`{ id, x, y }`) and `recolor` (`{ id, fill }`).
 * - `insert` / `delete` on `label:<id>` or `text:<id>`: the session's typing.
 */
import {
  type Appearance,
  type ConnectorAnchor,
  type ConnectorHead,
  type ConnectorRoute,
  children,
  type GraphicsDocument,
  type GraphicsItem,
  resolveConnector,
  type ShapeItem,
  sortKeysBetween,
  translation,
  withShapeLabel,
} from '@macro-inc/graphics';
import { plainRichText } from '@macro-inc/lexical-core/canvas-text';
import { match } from 'ts-pattern';
import { type EditOp, isDeleteOp, isInsertOp } from '../types';

/** The Lexical line height the canvas labels use, per font size. */
const LINE_HEIGHT = 1.35;
/** The sticky note's slight turn, in radians (kept small: text stays readable). */
const STICKY_TURN = -0.025;

export const CANVAS_COLORS = {
  ink: '#1e293b',
  /** Free text and arrows follow the theme, as the canvas's own default ink does. */
  text: 'var(--color-ink)',
  connector: 'var(--color-ink-muted)',
  line: '#475569',
  blue: '#dbeafe',
  green: '#dcfce7',
  amber: '#fef3c7',
  rose: '#ffe4e6',
  slate: '#e2e8f0',
  violet: '#ede9fe',
  /** Sticky-note yellows, strong enough to read as paper on a white canvas. */
  stickyYellow: '#fde68a',
  stickyPink: '#fbcfe8',
  stickyGreen: '#bbf7d0',
  stickyBlue: '#bfdbfe',
} as const;

export type CanvasBoxOp = {
  kind: 'box';
  id: string;
  shape?: 'rectangle' | 'ellipse';
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  radius?: number;
  dashed?: boolean;
  opacity?: number;
  /** A sticky note: a slight turn and no outline. */
  sticky?: boolean;
  /** Where and how large it stands on a narrow screen (see `compactOp`). */
  compact?: CompactBox;
};

/** The box an item takes on a narrow screen; what it leaves out stays as drawn. */
export type CompactBox = { x: number; y: number; w?: number; h?: number };

export type CanvasTextBoxOp = {
  kind: 'text-box';
  id: string;
  x: number;
  y: number;
  w: number;
  size?: number;
  color?: string;
  /** Where it stands on a narrow screen; `size` replaces the font size. */
  compact?: CompactBox & { size?: number };
};

export type CanvasLinkOp = {
  kind: 'link';
  id: string;
  from: string;
  to: string;
  fromAnchor?: ConnectorAnchor;
  toAnchor?: ConnectorAnchor;
  route?: ConnectorRoute;
  head?: ConnectorHead;
  color?: string;
  dashed?: boolean;
  /** The anchors it uses on a narrow screen. */
  compact?: { fromAnchor?: ConnectorAnchor; toAnchor?: ConnectorAnchor };
};

export type CanvasMoveOp = { kind: 'move'; id: string; x: number; y: number };
export type CanvasRecolorOp = { kind: 'recolor'; id: string; fill: string };

/**
 * The op as a narrow screen draws it (a phone, a small window): the box,
 * text or anchors its `compact` entry names replace the desktop ones. Any
 * other op, and an op without a `compact` entry, is returned as it is.
 */
export function compactOp(op: EditOp): EditOp {
  const named = op as { kind?: string; compact?: unknown };
  if (!named.compact) return op;
  const { compact, ...rest } = named as typeof named & {
    compact: Record<string, unknown>;
  };
  const detail = Object.fromEntries(
    Object.entries(compact).filter(([, value]) => value !== undefined)
  );
  return { ...rest, ...detail } as EditOp;
}

/** The result of one op: the new scene and what it touched (for the cursor and the flash). */
export type CanvasChange = {
  document: GraphicsDocument;
  /** The scene item the agent now works at. */
  ref: string;
  /** Whether the item is new or changed visibly (the adapter flashes it). */
  flash: boolean;
};

/** Typed text by target, kept by the adapter across ops (a label is a whole-string register). */
export type TypedTexts = Map<string, string>;

type Placement = { parentId: string; sortKey: string };

/** The sort key that puts a new item on top of the others. */
function topPlacement(document: GraphicsDocument): Placement {
  const siblings = children(document);
  const last = document.items[siblings[siblings.length - 1] ?? ''];
  const lastKey =
    last && last.type !== 'surface' ? last.placement.sortKey : null;
  return {
    parentId: document.rootId,
    sortKey: sortKeysBetween(lastKey, null, 1)[0] as string,
  };
}

function withItem(
  document: GraphicsDocument,
  item: GraphicsItem
): GraphicsDocument {
  return { ...document, items: { ...document.items, [item.id]: item } };
}

function numbers(...values: number[]): boolean {
  return values.every((value) => Number.isFinite(value));
}

/** The number of lines a text takes (an explicit break starts a line). */
export function lineCount(text: string): number {
  return Math.max(1, text.split('\n').length);
}

/** The label height the canvas stores before its own text measurement. */
export function labelHeight(text: string, fontSize: number): number {
  return Math.round(lineCount(text) * fontSize * LINE_HEIGHT * 100) / 100;
}

function createBox(document: GraphicsDocument, op: CanvasBoxOp): CanvasChange {
  if (!numbers(op.x, op.y, op.w, op.h) || op.w <= 0 || op.h <= 0) {
    throw new Error(`canvas box "${op.id}": a size or position is not valid`);
  }
  if (document.items[op.id]) {
    throw new Error(`canvas box "${op.id}": the id exists already`);
  }
  const appearance: Appearance = {
    fill: op.fill ?? CANVAS_COLORS.slate,
    stroke: op.sticky ? 'transparent' : (op.stroke ?? CANVAS_COLORS.line),
    strokeWidth: op.strokeWidth ?? 2,
    ...(op.dashed ? { strokeStyle: 'dashed' as const } : {}),
    ...(op.opacity === undefined ? {} : { opacity: op.opacity }),
    cornerRadius: op.radius ?? (op.sticky ? 6 : 12),
  };
  // A sticky note keeps a readable label colour although it has no outline.
  const labelInk = op.sticky ? CANVAS_COLORS.ink : undefined;
  const base = {
    id: op.id,
    placement: topPlacement(document),
    transform: op.sticky
      ? turned(op.x, op.y, op.w, op.h, STICKY_TURN)
      : translation(op.x, op.y),
    appearance: labelInk ? { ...appearance, stroke: labelInk } : appearance,
    geometry: { width: op.w, height: op.h },
  };
  const item: ShapeItem<'rectangle' | 'ellipse'> = {
    ...base,
    type: op.shape ?? 'rectangle',
  };
  // A sticky note's outline is drawn thin and in the paper's own tone, so the
  // ink colour above only serves the label.
  const finished = op.sticky
    ? { ...item, appearance: { ...item.appearance, strokeWidth: 0 } }
    : item;
  return { document: withItem(document, finished), ref: op.id, flash: true };
}

/** A matrix that turns a box by `angle` around its centre and puts it at (x, y). */
function turned(
  x: number,
  y: number,
  w: number,
  h: number,
  angle: number
): readonly [number, number, number, number, number, number] {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const cx = w / 2;
  const cy = h / 2;
  return [
    cos,
    sin,
    -sin,
    cos,
    x + cx - (cos * cx - sin * cy),
    y + cy - (sin * cx + cos * cy),
  ];
}

function createTextBox(
  document: GraphicsDocument,
  op: CanvasTextBoxOp
): CanvasChange {
  if (!numbers(op.x, op.y, op.w) || op.w <= 0) {
    throw new Error(`canvas text "${op.id}": a size or position is not valid`);
  }
  if (document.items[op.id]) {
    throw new Error(`canvas text "${op.id}": the id exists already`);
  }
  const size = op.size ?? 20;
  const item: ShapeItem<'text'> = {
    id: op.id,
    type: 'text',
    placement: topPlacement(document),
    transform: translation(op.x, op.y),
    appearance: {
      fill: 'transparent',
      stroke: op.color ?? CANVAS_COLORS.text,
      strokeWidth: 2,
      opacity: 1,
      cornerRadius: 0,
    },
    geometry: {
      width: op.w,
      height: labelHeight('', size),
      content: plainRichText('', 'left'),
      fontSize: size,
      fontFamily: 'sans',
      autoWidth: false,
    },
  };
  return { document: withItem(document, item), ref: op.id, flash: false };
}

/** The point of a box's side or centre, in the box's own parent space (fallback of a connector end). */
function anchorPoint(
  item: ShapeItem<'rectangle' | 'ellipse'>,
  anchor: ConnectorAnchor
): { x: number; y: number } {
  const { width, height } = item.geometry;
  const tx = item.transform[4];
  const ty = item.transform[5];
  return match(anchor)
    .with('top', () => ({ x: tx + width / 2, y: ty }))
    .with('bottom', () => ({ x: tx + width / 2, y: ty + height }))
    .with('left', () => ({ x: tx, y: ty + height / 2 }))
    .with('right', () => ({ x: tx + width, y: ty + height / 2 }))
    .otherwise(() => ({ x: tx + width / 2, y: ty + height / 2 }));
}

function createLink(
  document: GraphicsDocument,
  op: CanvasLinkOp
): CanvasChange | undefined {
  const from = document.items[op.from];
  const to = document.items[op.to];
  if (
    !from ||
    !to ||
    (from.type !== 'rectangle' && from.type !== 'ellipse') ||
    (to.type !== 'rectangle' && to.type !== 'ellipse')
  ) {
    // The shape it points at is not there (yet): nothing to connect.
    return undefined;
  }
  if (document.items[op.id]) {
    throw new Error(`canvas link "${op.id}": the id exists already`);
  }
  const fromAnchor = op.fromAnchor ?? 'right';
  const toAnchor = op.toAnchor ?? 'left';
  const connector: ShapeItem<'connector'> = {
    id: op.id,
    type: 'connector',
    placement: topPlacement(document),
    transform: translation(0, 0),
    appearance: {
      fill: 'transparent',
      stroke: op.color ?? CANVAS_COLORS.connector,
      strokeWidth: 2,
      ...(op.dashed ? { strokeStyle: 'dashed' as const } : {}),
      opacity: 1,
      cornerRadius: 0,
    },
    geometry: {
      start: {
        point: anchorPoint(from, fromAnchor),
        binding: { targetId: op.from, anchor: fromAnchor },
      },
      end: {
        point: anchorPoint(to, toAnchor),
        binding: { targetId: op.to, anchor: toAnchor },
      },
      route: op.route ?? 'smooth',
      startHead: 'none',
      endHead: op.head ?? 'arrow',
    },
  };
  const next = withItem(document, connector);
  // The editor stores the visible endpoints as the fallback of a bound end.
  return {
    document: withItem(next, resolveConnector(next, connector)),
    ref: op.id,
    flash: true,
  };
}

function moveItem(
  document: GraphicsDocument,
  op: CanvasMoveOp
): CanvasChange | undefined {
  const item = document.items[op.id];
  if (!item || item.type === 'surface' || !numbers(op.x, op.y)) {
    return undefined;
  }
  const [a, b, c, d] = item.transform;
  return {
    document: withItem(document, {
      ...item,
      transform: [a, b, c, d, op.x, op.y],
    }),
    ref: op.id,
    flash: false,
  };
}

function recolorItem(
  document: GraphicsDocument,
  op: CanvasRecolorOp
): CanvasChange | undefined {
  const item = document.items[op.id];
  if (!item || item.type === 'surface' || item.type === 'group') {
    return undefined;
  }
  return {
    document: withItem(document, {
      ...item,
      appearance: { ...item.appearance, fill: op.fill },
    }),
    ref: op.id,
    flash: true,
  };
}

/** Which text a typing target is: `label:<id>` (a shape's label) or `text:<id>` (a free text). */
export function parseTextTarget(
  target: string
): { kind: 'label' | 'text'; id: string } | undefined {
  const match = /^(label|text):(.+)$/.exec(target);
  if (!match) return undefined;
  return { kind: match[1] as 'label' | 'text', id: match[2] as string };
}

/** Writes `text` as the whole text of a label or a free text. */
function writeText(
  document: GraphicsDocument,
  target: { kind: 'label' | 'text'; id: string },
  text: string
): CanvasChange | undefined {
  const item = document.items[target.id];
  if (!item) return undefined;
  if (target.kind === 'text') {
    if (item.type !== 'text') return undefined;
    const size = item.geometry.fontSize;
    return {
      document: withItem(document, {
        ...item,
        geometry: {
          ...item.geometry,
          content: plainRichText(text, 'left'),
          height: labelHeight(text, size),
        },
      }),
      ref: target.id,
      flash: false,
    };
  }
  if (item.type !== 'rectangle' && item.type !== 'ellipse') return undefined;
  const fontSize =
    item.geometry.label?.fontSize ?? labelSizeOf(item.geometry.width);
  const next = text
    ? withShapeLabel(item, {
        content: plainRichText(text, 'center'),
        fontSize,
        fontFamily: 'sans',
        height: labelHeight(text, fontSize),
      })
    : withShapeLabel(item);
  return { document: withItem(document, next), ref: target.id, flash: false };
}

/** A label size that suits the box: notes read at 14 px, boxes at 15 px. */
function labelSizeOf(width: number): number {
  return width < 160 ? 14 : 15;
}

/**
 * Applies one op to a scene. Returns `undefined` when the op has nothing to
 * do (the shape it names is gone, say); throws for an op that is wrong.
 */
export function applyCanvasOp(
  document: GraphicsDocument,
  op: EditOp,
  typed: TypedTexts
): CanvasChange | undefined {
  if (isInsertOp(op) || isDeleteOp(op)) {
    const target = parseTextTarget(op.target);
    if (!target) return undefined;
    const key = op.target;
    const before = typed.get(key) ?? '';
    const text = isInsertOp(op)
      ? before + op.text
      : before.slice(0, Math.max(0, before.length - op.count));
    const change = writeText(document, target, text);
    if (change) typed.set(key, text);
    return change;
  }
  return match(op.kind)
    .with('box', () => createBox(document, op as CanvasBoxOp))
    .with('text-box', () => createTextBox(document, op as CanvasTextBoxOp))
    .with('link', () => createLink(document, op as CanvasLinkOp))
    .with('move', () => moveItem(document, op as CanvasMoveOp))
    .with('recolor', () => recolorItem(document, op as CanvasRecolorOp))
    .otherwise(() => {
      throw new Error(`canvas: the op "${op.kind}" is not known`);
    });
}

/** The scene without anything an agent drew: only the surface stays. */
export function emptyScene(document: GraphicsDocument): GraphicsDocument {
  const root = document.items[document.rootId];
  return {
    ...document,
    items: root ? { [document.rootId]: root } : {},
  };
}

/** The ids of the items of a scene that are not the surface, in paint order. */
export function drawnIds(document: GraphicsDocument): string[] {
  return Object.keys(document.items).filter(
    (id) => document.items[id]?.type !== 'surface'
  );
}
