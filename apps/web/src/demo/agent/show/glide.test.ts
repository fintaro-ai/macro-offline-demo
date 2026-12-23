// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { glideTo } from './glide';

/** A box that scrolls, with a line that `scrollIntoView` finds at `at`. */
function page(at: number) {
  document.body.innerHTML = '<div id="box"><p id="line"></p></div>';
  const box = document.querySelector<HTMLElement>('#box')!;
  const line = document.querySelector<HTMLElement>('#line')!;
  box.scrollTo = ((place: ScrollToOptions) => {
    box.scrollTop = place.top ?? 0;
    box.scrollLeft = place.left ?? 0;
  }) as typeof box.scrollTo;
  let place = at;
  line.scrollIntoView = () => {
    box.scrollTop = place;
  };
  return {
    box,
    line,
    grow: (by: number) => {
      place += by;
    },
  };
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('glideTo', () => {
  it('goes from where the page was to the element', () => {
    const { box, line } = page(400);
    box.scrollTop = 100;
    const glide = glideTo(line, 'center');
    glide?.(0);
    expect(box.scrollTop).toBe(100);
    glide?.(0.5);
    expect(box.scrollTop).toBe(250);
    glide?.(1);
    expect(box.scrollTop).toBe(400);
  });

  it('leaves the page alone when the element is in view', () => {
    const { box, line } = page(100);
    box.scrollTop = 100;
    expect(glideTo(line, 'nearest')).toBeUndefined();
    expect(box.scrollTop).toBe(100);
  });

  it('ends at the element when the page grew on the way', () => {
    const { box, line, grow } = page(400);
    const glide = glideTo(line, 'center');
    grow(60);
    glide?.(1);
    expect(box.scrollTop).toBe(460);
  });
});
