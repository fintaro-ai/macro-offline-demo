/**
 * What the Markdown adapter needs from the page: the element of a place inside
 * a block (a table cell, a list item) and the boxes of a stretch of its text,
 * so the overlay can draw an agent's caret or selection there. Only reads.
 */
import type { Rect } from '../types';

/** The element a path points at inside the rendered block: a cell, an item; the block for no path. */
export function subElement(
  block: Element,
  path: readonly number[]
): Element | undefined {
  if (path.length === 0) return block;
  if (path.length === 2) {
    const row = block.querySelectorAll('tr')[path[0] as number];
    return row?.children[path[1] as number] ?? undefined;
  }
  if (path.length === 1) {
    return block.querySelectorAll('li')[path[0] as number] ?? undefined;
  }
  return undefined;
}

/**
 * The boxes of `length` characters from `offset` of the element's text (its
 * text nodes in reading order). A length of 0 is a caret: one thin box one
 * line high. Nothing when the element is not laid out or holds too little text.
 */
export function textRects(
  element: Element,
  offset: number,
  length: number
): Rect[] {
  if (typeof document.createRange !== 'function') return [];
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const end = offset + Math.max(0, length);
  let position = 0;
  let started = false;
  let last: Text | undefined;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    const size = text.data.length;
    if (size === 0) continue;
    last = text;
    if (!started && offset <= position + size) {
      range.setStart(text, Math.max(0, offset - position));
      started = true;
      if (length === 0) {
        range.collapse(true);
        break;
      }
    }
    if (started && end <= position + size) {
      range.setEnd(text, Math.max(0, end - position));
      break;
    }
    position += size;
  }
  if (!started && last) {
    range.setStart(last, last.data.length);
    range.collapse(true);
  } else if (!started) return [];
  else if (length > 0 && range.collapsed && last) {
    range.setEnd(last, last.data.length);
  }

  const rects = [...(range.getClientRects?.() ?? [])]
    .filter((rect) => rect.height > 0)
    .map((rect) => ({
      left: rect.left,
      top: rect.top,
      width: length === 0 ? 2 : rect.width,
      height: rect.height,
    }));
  if (rects.length > 0)
    return length === 0 ? [rects[rects.length - 1] as Rect] : rects;
  // A caret at a line's end may have no box of its own: take the one of the character before it.
  const box = element.getBoundingClientRect();
  if (box.width === 0 && box.height === 0) return [];
  const style = getComputedStyle(element);
  const height = Number.parseFloat(style.lineHeight) || 20;
  return [{ left: box.left, top: box.top, width: 2, height }];
}

/** What a caret may come close to before the page follows it: room for the header above and the dock below. */
export type FollowMargins = { top: number; bottom: number };

/** Where the followed caret comes to rest, as a share of the window's height from the top. */
const FOLLOW_REST = 0.42;

/**
 * How far the page must scroll (down is positive) so the writing place stays in
 * view: nothing while the caret sits between the margins, else enough to bring
 * it to a calm resting height, so it jumps rarely and never line by line.
 */
export function followDelta(
  caret: { top: number; height: number },
  viewportHeight: number,
  margins: FollowMargins
): number {
  const bottom = caret.top + caret.height;
  if (caret.top >= margins.top && bottom <= viewportHeight - margins.bottom) {
    return 0;
  }
  return Math.round(caret.top - viewportHeight * FOLLOW_REST);
}

/** The element that scrolls the editor: its nearest ancestor with room to scroll. */
export function scrollerOf(element: Element): HTMLElement | undefined {
  for (
    let node: HTMLElement | null = element.parentElement;
    node;
    node = node.parentElement
  ) {
    const { overflowY } = getComputedStyle(node);
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      node.scrollHeight > node.clientHeight + 1
    ) {
      return node;
    }
  }
  return undefined;
}
