/**
 * Scrolls a conversation to its end within its own scroll area only;
 * `scrollIntoView` would move the page too (the header and team bar would
 * scroll away while it loads).
 */
export function scrollToEnd(el: HTMLElement | undefined, smooth = true) {
  let box = el?.parentElement ?? null;
  while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY))
    box = box.parentElement;
  if (box && box !== document.scrollingElement && box !== document.body)
    box.scrollTo({
      top: box.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
}

/** The nearest ancestor that scrolls on its own, else none (the window). */
function scrollArea(el: HTMLElement): HTMLElement | null {
  let box = el.parentElement;
  while (
    box &&
    box !== document.body &&
    !/(auto|scroll)/.test(getComputedStyle(box).overflowY)
  )
    box = box.parentElement;
  return box && box !== document.body && box !== document.documentElement
    ? box
    : null;
}

/**
 * Sizes the element to reach the bottom of the visible area (the window or
 * the pane it scrolls in), so the chat's input stays in view without
 * scrolling. Returns the cleanup.
 */
export function fitToSpace(el: HTMLElement, min = 360, gap = 16): () => void {
  const measure = () => {
    const area = scrollArea(el);
    // On a phone the tab bar lies over the content: leave its height out.
    const bar = document.querySelector<HTMLElement>('.ws-mobil-leiste');
    const barHeight =
      !area && bar && getComputedStyle(bar).display !== 'none'
        ? window.innerHeight - bar.getBoundingClientRect().top
        : 0;
    const bottom = area
      ? area.getBoundingClientRect().bottom
      : window.innerHeight - barHeight;
    // Measured apart from the scroll position (a page change may keep the old one).
    const top = area
      ? el.getBoundingClientRect().top + area.scrollTop
      : el.getBoundingClientRect().top + window.scrollY;
    const free = Math.floor(bottom - top - gap);
    const whole =
      (area ? area.clientHeight : window.innerHeight - barHeight) - 2 * gap;
    const least = barHeight ? Math.min(min, 240) : min;
    el.style.height = `${free >= least ? free : Math.max(least, whole)}px`;
  };
  measure();
  // After a page change the layout often settles a little later.
  const frame = requestAnimationFrame(measure);
  const early = setTimeout(measure, 200);
  const late = setTimeout(measure, 800);
  window.addEventListener('resize', measure);
  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(early);
    clearTimeout(late);
    window.removeEventListener('resize', measure);
  };
}
