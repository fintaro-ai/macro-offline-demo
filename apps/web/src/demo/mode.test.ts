/**
 * `demoFrameChromeless` holds only for a framed page asked for no chrome, so
 * the plain demo keeps Macro's navigation.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHROME_PARAM, demoFrameChromeless } from './mode';

function at(search: string, framed: boolean) {
  window.history.replaceState(null, '', `/${search}`);
  vi.spyOn(window, 'parent', 'get').mockReturnValue(
    framed ? ({} as Window) : window
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('demoFrameChromeless', () => {
  it('is false at the top level, even with the parameter', () => {
    at(`?${CHROME_PARAM}=none`, false);
    expect(demoFrameChromeless()).toBe(false);
  });

  it('is false in a frame without the parameter', () => {
    at('?demo-variant-frame=warmthunder', true);
    expect(demoFrameChromeless()).toBe(false);
  });

  it('is false for another value', () => {
    at(`?${CHROME_PARAM}=full`, true);
    expect(demoFrameChromeless()).toBe(false);
  });

  it('is true in a frame with demo-chrome=none', () => {
    at(`?demo-variant-frame=warmthunder&${CHROME_PARAM}=none`, true);
    expect(demoFrameChromeless()).toBe(true);
  });
});
