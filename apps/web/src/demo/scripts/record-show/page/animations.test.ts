import { describe, expect, it, vi } from 'vitest';
import { type AnimationRoot, FilmedAnimations } from './animations';

/** A running animation of 200 ms, as far as the film touches it. */
function animation(timeline: object = {}) {
  const state = {
    timeline,
    playState: 'running',
    playbackRate: 1,
    currentTime: 37,
    effect: { getComputedTiming: () => ({ endTime: 200 }) },
    pause: vi.fn(() => {
      state.playState = 'paused';
    }),
    finish: vi.fn(() => {
      state.playState = 'finished';
    }),
  };
  return state;
}

function rootWith(...list: ReturnType<typeof animation>[]): AnimationRoot[] {
  return [{ getAnimations: () => list as unknown as Animation[] }];
}

describe('FilmedAnimations', () => {
  it('begins a new animation at its frame and moves it with the film', () => {
    const film = new FilmedAnimations();
    const one = animation();
    const roots = rootWith(one);
    film.place(roots, 1000);
    expect(one.currentTime).toBe(0);
    film.place(roots, 1040);
    expect(one.currentTime).toBe(40);
    expect(one.finish).not.toHaveBeenCalled();
    film.place(roots, 1200);
    expect(one.finish).toHaveBeenCalledOnce();
  });

  it('goes on from where an animation stood when the film began', () => {
    const film = new FilmedAnimations();
    const one = animation();
    film.hold(rootWith(one), 1000);
    film.place(rootWith(one), 1040);
    expect(one.currentTime).toBe(77);
  });

  it('plays backwards from the end', () => {
    const film = new FilmedAnimations();
    const one = animation();
    one.playbackRate = -1;
    film.place(rootWith(one), 1000);
    film.place(rootWith(one), 1040);
    expect(one.currentTime).toBe(160);
    film.place(rootWith(one), 1200);
    expect(one.finish).toHaveBeenCalledOnce();
  });

  it('leaves alone what the page paused and what follows a scroll position', () => {
    const film = new FilmedAnimations();
    const held = animation();
    held.playState = 'paused';
    const scrolled = animation({ source: null });
    film.place(rootWith(held, scrolled), 1000);
    film.place(rootWith(held, scrolled), 1040);
    expect(scrolled.pause).not.toHaveBeenCalled();
    expect([held.currentTime, scrolled.currentTime]).toEqual([37, 37]);
  });
});
