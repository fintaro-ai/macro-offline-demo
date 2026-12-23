/** Scrolls the page under a show gradually, where the browser would jump. */

/** Takes the page a share of the way, from 0 to 1. */
export type Glide = (progress: number) => void;

type Way = {
  box: Element;
  from: { top: number; left: number };
  to: { top: number; left: number };
};

function placeOf(box: Element) {
  return { top: box.scrollTop, left: box.scrollLeft };
}

function boxesAround(element: Element): Element[] {
  const boxes: Element[] = [];
  let box = element.parentElement;
  while (box) {
    boxes.push(box);
    box = box.parentElement;
  }
  return boxes;
}

const between = (from: number, to: number, p: number) => from + (to - from) * p;

/**
 * Scrolls `element` into view at once and says how to get there from where the
 * page was: `glide(0)` puts it back, `glide(1)` ends where it is now, also when
 * a list measured its rows on the way. Nothing when it was in view already.
 */
export function glideTo(
  element: Element,
  block: ScrollLogicalPosition
): Glide | undefined {
  const before = boxesAround(element).map((box) => ({
    box,
    from: placeOf(box),
  }));
  const jump = () =>
    element.scrollIntoView({ block, inline: 'nearest', behavior: 'instant' });
  jump();
  const ways: Way[] = before
    .map(({ box, from }) => ({ box, from, to: placeOf(box) }))
    .filter(({ from, to }) => from.top !== to.top || from.left !== to.left);
  if (ways.length === 0) return undefined;
  return (progress) => {
    for (const { box, from, to } of ways) {
      box.scrollTo({
        top: between(from.top, to.top, progress),
        left: between(from.left, to.left, progress),
        behavior: 'instant',
      });
    }
    if (progress >= 1) jump();
  };
}
