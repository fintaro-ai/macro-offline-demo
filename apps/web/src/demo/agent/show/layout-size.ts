/**
 * `@solid-primitives/resize-observer` for demo builds (`../../vite-plugin.ts`
 * puts it in its place). The original's `createElementSize` reads an element's
 * painted box. While a show turns and enlarges the page (`stage.ts`) that box
 * is not the size the element is laid out with, and a pane that takes its
 * width from it grows with every reading. Here a show reads the layout's own
 * size; without one nothing differs from the original.
 */
import { type Accessor, createEffect, on, onCleanup } from 'solid-js';
import { createStore } from 'solid-js/store';

export * from '@solid-primitives/resize-observer';

/** On `<html>` while a show has the stage: the backdrop (`ui/show.css`). */
export const STAGE_ATTRIBUTE = 'data-demo-show';

type ElementSize = { width: number | null; height: number | null };

function sizeOf(element: Element): ElementSize {
  if (
    element instanceof HTMLElement &&
    document.documentElement.hasAttribute(STAGE_ATTRIBUTE)
  ) {
    return { width: element.offsetWidth, height: element.offsetHeight };
  }
  const { width, height } = element.getBoundingClientRect();
  return { width, height };
}

/** The original's, with `sizeOf` in place of the painted box. */
export function createElementSize(
  target: Element | Accessor<Element | false | undefined | null>
): Readonly<ElementSize> {
  const element = () =>
    (typeof target === 'function' ? target() : target) || undefined;
  const [size, setSize] = createStore<ElementSize>(
    typeof target === 'function'
      ? { width: null, height: null }
      : sizeOf(target)
  );
  const observer = new ResizeObserver(() => {
    const now = element();
    if (now) setSize(sizeOf(now));
  });
  onCleanup(() => observer.disconnect());
  createEffect(
    on(element, (now) => {
      if (!now) return;
      setSize(sizeOf(now));
      observer.observe(now);
      onCleanup(() => observer.unobserve(now));
    })
  );
  return size;
}
