/**
 * Where an agent's caret and selection are drawn in the Code block's editor
 * (CodeMirror), and keeping the place it writes in view. Reads the page only:
 * the text itself reaches the editor through `code-bridge.ts`, not through
 * this module, so nothing here edits.
 */
import { EditorView } from '@codemirror/view';
import type { Rect } from '../types';

/** What the adapter needs of the editor; tests stand in for it. */
export type CodeViewPort = {
  /** Whether an editor is on screen and ready. */
  ready(): boolean;
  /** The box of a caret at `pos`, or a selection `from`..`to`; none while not drawn. */
  rects(from: number, to: number): Rect[];
  /** Scrolls so `pos` is in view, when it is not. */
  reveal(pos: number): void;
};

const MAX_SELECTION_LINES = 40;
const REVEAL_MARGIN = 56;

/** The visible editors of the page, biggest first. */
function editors(): EditorView[] {
  const views: { view: EditorView; area: number }[] = [];
  for (const dom of document.querySelectorAll<HTMLElement>('.cm-editor')) {
    const view = EditorView.findFromDOM(dom);
    if (!view) continue;
    const box = dom.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) continue;
    views.push({ view, area: box.width * box.height });
  }
  return views.sort((a, b) => b.area - a.area).map((entry) => entry.view);
}

function firstView(): EditorView | undefined {
  return editors()[0];
}

function clamp(view: EditorView, pos: number): number {
  return Math.max(0, Math.min(pos, view.state.doc.length));
}

/** The phone's floating bottom chrome (composer, dock), which can lie over the editor's lower edge. */
const BOTTOM_CHROME_SELECTOR = '[data-mobile-dock-island],[data-float-region]';

/** The editor's scroller, cut off above the phone's bottom chrome that covers it. */
function visibleBox(view: EditorView): DOMRect {
  const box = view.scrollDOM.getBoundingClientRect();
  let bottom = box.bottom;
  for (const element of document.querySelectorAll(BOTTOM_CHROME_SELECTOR)) {
    const chrome = element.getBoundingClientRect();
    if (chrome.width <= 0 || chrome.height <= 0) continue;
    if (chrome.top > box.top + REVEAL_MARGIN && chrome.top < bottom) {
      bottom = chrome.top;
    }
  }
  return new DOMRect(box.left, box.top, box.width, bottom - box.top);
}

/** The caret as a thin box one line high. */
function caretRect(view: EditorView, pos: number): Rect | undefined {
  const coords = view.coordsAtPos(clamp(view, pos));
  if (!coords) return undefined;
  const scroller = visibleBox(view);
  if (coords.bottom < scroller.top || coords.top > scroller.bottom) {
    return undefined;
  }
  // A caret on a long line can lie right of the editor; keep its flag at the edge.
  return {
    left: Math.max(scroller.left, Math.min(coords.left, scroller.right - 2)),
    top: coords.top,
    width: 2,
    height: Math.max(coords.bottom - coords.top, 12),
  };
}

/** One box per line of a selection; lines outside the editor's window are left out. */
function selectionRects(view: EditorView, from: number, to: number): Rect[] {
  const scroller = visibleBox(view);
  const rects: Rect[] = [];
  const lo = clamp(view, Math.min(from, to));
  const hi = clamp(view, Math.max(from, to));
  const first = view.state.doc.lineAt(lo).number;
  const last = view.state.doc.lineAt(hi).number;
  for (
    let number = first;
    number <= last && rects.length < MAX_SELECTION_LINES;
    number += 1
  ) {
    const line = view.state.doc.line(number);
    const start = Math.max(lo, line.from);
    const end = Math.min(hi, line.to);
    const a = view.coordsAtPos(start);
    const b = view.coordsAtPos(end, -1) ?? a;
    if (!a || !b) continue;
    if (a.bottom < scroller.top || a.top > scroller.bottom) continue;
    rects.push({
      left: a.left,
      top: a.top,
      width: Math.max(b.right - a.left, 6),
      height: Math.max(a.bottom - a.top, 12),
    });
  }
  return rects;
}

export const domCodeViewPort: CodeViewPort = {
  ready: () => firstView() !== undefined,
  rects(from, to) {
    const view = firstView();
    if (!view) return [];
    if (from === to) {
      const rect = caretRect(view, to);
      return rect ? [rect] : [];
    }
    return selectionRects(view, from, to);
  },
  reveal(pos) {
    const view = firstView();
    if (!view) return;
    const at = clamp(view, pos);
    const coords = view.coordsAtPos(at);
    const scroller = visibleBox(view);
    const inView =
      coords &&
      coords.top >= scroller.top + REVEAL_MARGIN / 2 &&
      coords.bottom <= scroller.bottom - REVEAL_MARGIN / 2;
    // A long line (an assertion) never drags the code sideways: the view
    // always shows the lines from their first column, under the gutter.
    const home = () => {
      if (view.scrollDOM.scrollLeft !== 0) view.scrollDOM.scrollLeft = 0;
    };
    if (inView) {
      home();
      return;
    }
    view.dispatch({
      effects: EditorView.scrollIntoView(at, {
        y: 'nearest',
        yMargin:
          REVEAL_MARGIN +
          (view.scrollDOM.getBoundingClientRect().bottom - scroller.bottom),
      }),
    });
    // The editor scrolls on its next measure, and sideways too when the line
    // is long; put the first column back once it has.
    requestAnimationFrame(() => requestAnimationFrame(home));
  },
};
