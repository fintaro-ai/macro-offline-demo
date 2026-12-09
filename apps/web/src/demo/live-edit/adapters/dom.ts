/**
 * What adapters need from the page: waiting for an editor to be on screen,
 * and finding the box of the place an agent writes at, so the overlay can
 * draw its cursor. Everything here only reads the page.
 */
import type { Rect } from '../types';

export type WaitOptions = {
  signal: AbortSignal;
  timeoutMs?: number;
  intervalMs?: number;
};

const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_INTERVAL_MS = 80;

/**
 * Resolves once `ready` returns something; rejects when the run stops or the
 * time is up. Polls, because the editor mounts when the router and its lazy
 * chunks are done, which nothing announces.
 */
export function waitFor<T>(
  ready: () => T | undefined | null | false,
  options: WaitOptions
): Promise<T> {
  const { signal } = options;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const intervalMs = options.intervalMs ?? DEFAULT_INTERVAL_MS;
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error('aborted'));
      return;
    }
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      if (timer !== undefined) clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      stop();
      reject(new Error('aborted'));
    };
    const check = () => {
      timer = undefined;
      const value = ready();
      if (value) {
        stop();
        resolve(value);
        return;
      }
      if (Date.now() - started >= timeoutMs) {
        stop();
        reject(new Error('timed out'));
        return;
      }
      timer = setTimeout(check, intervalMs);
    };
    signal.addEventListener('abort', onAbort, { once: true });
    check();
  });
}

/** Whether the hash route already is (or lies under) `route`. */
export function routeIsShown(route: string): boolean {
  const current = location.hash.replace(/^#/, '').split('?')[0] ?? '';
  return current === route || current.startsWith(`${route}/`);
}

/** Shows `route` in the app the way a link does: the demo routes in the hash. */
export function showRoute(route: string): void {
  if (!routeIsShown(route)) location.hash = `#${route}`;
}

/** The visible rich-text editors of the page (Lexical roots), biggest first. */
export function editorRoots(): HTMLElement[] {
  const roots = [
    ...document.querySelectorAll<HTMLElement>('[data-lexical-editor="true"]'),
  ];
  return roots
    .map((root) => ({ root, rect: root.getBoundingClientRect() }))
    .filter(({ rect }) => rect.width > 0 && rect.height > 0)
    .sort((a, b) => b.rect.width * b.rect.height - a.rect.width * a.rect.height)
    .map(({ root }) => root);
}

/** The editor whose text holds `text`: the document body, not a title field or a composer. */
export function editorHolding(text: string): HTMLElement | undefined {
  return editorRoots().find((root) => root.textContent?.includes(text));
}

function toRect(rect: DOMRect | Rect): Rect {
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

/**
 * The caret at the end of `element`'s text, as a thin box one line high: where
 * a person who just typed it would be. An element without text gets its
 * start, and one that is not laid out gets nothing.
 */
export function caretRectAtEnd(element: Element): Rect | undefined {
  const box = element.getBoundingClientRect();
  if (box.width === 0 && box.height === 0) return undefined;

  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let last: Text | undefined;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if ((node.textContent ?? '').length > 0) last = node as Text;
  }
  if (last && typeof document.createRange === 'function') {
    const range = document.createRange();
    const end = last.textContent?.length ?? 0;
    range.setStart(last, end);
    range.setEnd(last, end);
    const rects = range.getClientRects?.();
    const rect =
      rects && rects.length > 0 ? rects[rects.length - 1] : undefined;
    if (rect && rect.height > 0) {
      return { left: rect.left, top: rect.top, width: 2, height: rect.height };
    }
    // A caret at a line's end may have no rect of its own: the last character's.
    if (end > 0) {
      range.setStart(last, end - 1);
      const around = range.getClientRects?.();
      const char =
        around && around.length > 0 ? around[around.length - 1] : undefined;
      if (char && char.height > 0) {
        return {
          left: char.right,
          top: char.top,
          width: 2,
          height: char.height,
        };
      }
    }
  }
  const style = getComputedStyle(element);
  const height = Number.parseFloat(style.lineHeight) || 20;
  const inset = Number.parseFloat(style.paddingLeft) || 0;
  return toRect({ left: box.left + inset, top: box.top, width: 2, height });
}
