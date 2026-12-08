/**
 * `demoFrameChromeless` holds only for a framed page asked for no chrome, so
 * the plain demo keeps Macro's navigation.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CHROME_PARAM,
  demoFrameChromeless,
  demoFrameFloating,
  LAYOUT_PARAM,
} from './mode';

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

describe('demoFrameFloating', () => {
  it('is false at the top level, even with both parameters', () => {
    at(`?${CHROME_PARAM}=none&${LAYOUT_PARAM}=float`, false);
    expect(demoFrameFloating()).toBe(false);
  });

  it('is false in a frame with only the layout parameter', () => {
    at(`?${LAYOUT_PARAM}=float`, true);
    expect(demoFrameFloating()).toBe(false);
  });

  it('is false for another layout', () => {
    at(`?${CHROME_PARAM}=none&${LAYOUT_PARAM}=other`, true);
    expect(demoFrameFloating()).toBe(false);
  });

  it('is true in a chromeless frame with demo-layout=float', () => {
    at(`?${CHROME_PARAM}=none&${LAYOUT_PARAM}=float`, true);
    expect(demoFrameFloating()).toBe(true);
  });
});
