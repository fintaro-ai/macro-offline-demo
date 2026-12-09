/**
 * Which section of a long card view the viewer is reading, for the section
 * chips (`view-toolbar.tsx`): one `IntersectionObserver` over the sections,
 * rooted in the nearest scrolling ancestor, with the reading line just under
 * the sticky bar. A jump from a chip scrolls there and holds the answer until
 * the scroll settles, so the highlight does not run through every section on
 * the way.
 */
import { debounce } from '@core/util/debounce';
import { createEffect, createSignal, onCleanup } from 'solid-js';
import { pickActiveSection } from './view-state';

/** How long after a jump the observer's answers are ignored. */
const JUMP_HOLD_MS = 800;

/** The share of the scrolling area, from the bottom, the reading line leaves out. */
const READING_LINE_BOTTOM = '-65%';

function scrollParent(element: HTMLElement | null): HTMLElement | null {
  for (let each = element?.parentElement; each; each = each.parentElement) {
    const overflow = getComputedStyle(each).overflowY;
    if (overflow === 'auto' || overflow === 'scroll') return each;
  }
  return null;
}

function motion(): ScrollBehavior {
  return typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 'auto'
    : 'smooth';
}

export function createScrollSpy(options: {
  /** The sticky bar the sections scroll under. */
  bar: () => HTMLElement | undefined;
  /** The shown sections' ids, in page order. */
  sections: () => readonly string[];
  /** The element of a section, once it is on the page. */
  element: (id: string) => HTMLElement | null | undefined;
}) {
  const [active, setActive] = createSignal<string>();
  let held = false;
  const release = debounce(() => {
    held = false;
  }, JUMP_HOLD_MS);
  onCleanup(() => release.clear());

  createEffect(() => {
    const bar = options.bar();
    const order = options.sections();
    if (!bar || order.length === 0) return;
    const holder = bar.parentElement;
    const root = scrollParent(bar);
    // Sections scroll to just under the bar, whatever height it has now.
    const measure = () => {
      holder?.style.setProperty('--demo-view-bar', `${bar.offsetHeight}px`);
    };
    measure();
    const resize =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(measure)
        : undefined;
    resize?.observe(bar);
    onCleanup(() => resize?.disconnect());
    if (typeof IntersectionObserver !== 'function') {
      setActive((previous) => previous ?? order[0]);
      return;
    }
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = entry.target.getAttribute('data-view-section');
          if (!id) continue;
          if (entry.isIntersecting) visible.add(id);
          else visible.delete(id);
        }
        if (held) return;
        setActive((previous) => pickActiveSection(visible, order, previous));
      },
      {
        root,
        rootMargin: `-${bar.offsetHeight + 4}px 0px ${READING_LINE_BOTTOM} 0px`,
      }
    );
    for (const id of order) {
      const element = options.element(id);
      if (element) observer.observe(element);
    }
    setActive((previous) =>
      previous !== undefined && order.includes(previous) ? previous : order[0]
    );
    onCleanup(() => observer.disconnect());
  });

  const jump = (id: string) => {
    const element = options.element(id);
    if (!element) return;
    held = true;
    release();
    setActive(id);
    element.scrollIntoView({ block: 'start', behavior: motion() });
  };

  return { active, jump, reset: () => setActive(options.sections()[0]) };
}
