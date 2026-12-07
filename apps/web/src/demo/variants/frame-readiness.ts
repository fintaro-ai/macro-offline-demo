/**
 * When a variant's live frame tells the page around it that it has loaded.
 * Two signals, in this order:
 *
 * 1. `VARIANT_PAINTED` once the first view has drawn text: the boot shell
 *    is gone (or leaving) and a view shell or split layer holds content. The
 *    page lifts its poster then, so the person sees the app as soon as it is
 *    there.
 * 2. `FRAME_READY` once the demo backend has also gone quiet, so the page
 *    may start the next frame or send it work.
 *
 * Files that keep arriving (the route warm-up prefetches chunks after a few
 * seconds) do not hold either back, unlike the booking simulator's rule
 * (`booking/frame-ready.ts`), which stays as it is.
 */
import { FRAME_READY, ownOrigin } from '../booking/frame-ready';
import { whenDemoIdle } from '../runtime/activity';
import { detach } from '../runtime/timing';
import { VARIANT_PAINTED } from './frame-messages';

/** A frame that never paints still announces itself after this long. */
export const PAINT_WAIT_MS = 12_000;
const PAINT_POLL_MS = 100;
/** The backend counts as quiet after this long without a request. */
const IDLE_QUIET_MS = 250;
/** A backend that keeps polling stops holding `FRAME_READY` after this. */
const IDLE_LIMIT_MS = 4000;

/** Whether `doc` shows its first view: boot shell gone, a view with text. */
export function viewPainted(doc: Document): boolean {
  const boot = doc.getElementById('boot-shell');
  if (boot && boot.dataset.leaving === undefined) return false;
  const views = doc.querySelectorAll<HTMLElement>(
    '[data-view-shell], [data-split-layer]'
  );
  for (const view of views) {
    // `textContent` where layout is absent (jsdom has no `innerText`).
    const text =
      typeof view.innerText === 'string'
        ? view.innerText
        : (view.textContent ?? '');
    if (text.trim().length > 0) return true;
  }
  return false;
}

/**
 * Resolves `true` once `doc` shows its first view, or `false` after
 * `limitMs`. Watches the document and polls as well: text set in place does
 * not always change the tree.
 */
export function whenViewPainted(
  doc: Document,
  limitMs = PAINT_WAIT_MS
): Promise<boolean> {
  return new Promise((resolve) => {
    if (viewPainted(doc)) {
      resolve(true);
      return;
    }
    const finish = (painted: boolean) => {
      observer.disconnect();
      clearInterval(poll);
      clearTimeout(limit);
      resolve(painted);
    };
    const check = () => {
      if (viewPainted(doc)) finish(true);
    };
    const observer = new MutationObserver(check);
    observer.observe(doc.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['data-leaving'],
    });
    const poll = setInterval(check, PAINT_POLL_MS);
    const limit = setTimeout(() => finish(false), limitMs);
  });
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

/** Posts `VARIANT_PAINTED`, then `FRAME_READY`, to the page around it. */
export async function announceWhenPainted(): Promise<void> {
  await whenViewPainted(document);
  performance.mark('demo-variant-painted');
  window.parent.postMessage({ type: VARIANT_PAINTED }, ownOrigin());
  await whenDemoIdle(IDLE_QUIET_MS, IDLE_LIMIT_MS);
  await nextFrame();
  performance.mark('demo-variant-ready');
  window.parent.postMessage({ type: FRAME_READY }, ownOrigin());
}

/** Starts announcing this variant frame; nothing in a top-level page. */
export function announceVariantFrame(): void {
  if (typeof window === 'undefined' || window.parent === window) return;
  detach(announceWhenPainted(), 'variant frame ready');
}
