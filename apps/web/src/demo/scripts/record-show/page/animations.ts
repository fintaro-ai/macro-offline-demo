/**
 * CSS animations, CSS transitions and the Web Animations API on the film's
 * time: every animation is paused where it begins, and placed anew for each
 * frame.
 */

type Placed = {
  /** The film's time it was taken over at, and where it stood then. */
  since: number;
  from: number;
};

export type AnimationRoot = Pick<DocumentOrShadowRoot, 'getAnimations'>;

function endOf(animation: Animation): number {
  return Number(animation.effect?.getComputedTiming().endTime ?? 0);
}

export class FilmedAnimations {
  private readonly placed = new WeakMap<Animation, Placed>();

  /** Takes over what already runs, where the browser has brought it. */
  hold(roots: Iterable<AnimationRoot>, now: number): void {
    this.each(roots, (animation) => {
      this.take(animation, now, Number(animation.currentTime ?? 0));
    });
  }

  /** Brings every animation to `now`; one not seen before begins here. */
  place(roots: Iterable<AnimationRoot>, now: number): void {
    this.each(roots, (animation) => {
      const placed = this.placed.get(animation);
      // One the page started again runs, although it was paused here.
      if (!placed || animation.playState === 'running') {
        const backwards = animation.playbackRate < 0;
        this.take(animation, now, backwards ? endOf(animation) : 0);
        return;
      }

      const rate = animation.playbackRate;
      if (rate === 0) return;
      const at = placed.from + (now - placed.since) * rate;
      const over = rate > 0 ? at >= endOf(animation) : at <= 0;
      if (!over) {
        animation.currentTime = at;
        return;
      }
      // Its events and promises follow from this, as at a natural end.
      this.placed.delete(animation);
      animation.finish();
    });
  }

  private each(
    roots: Iterable<AnimationRoot>,
    run: (animation: Animation) => void
  ): void {
    for (const root of roots) {
      for (const animation of root.getAnimations()) {
        const { timeline } = animation;
        // Animations that follow a scroll position do not follow time.
        if (timeline && !('source' in timeline)) run(animation);
      }
    }
  }

  /** An animation the page holds itself, or that has ended, is left alone. */
  private take(animation: Animation, now: number, from: number): void {
    if (animation.playState !== 'running') return;
    animation.pause();
    animation.currentTime = from;
    this.placed.set(animation, { since: now, from });
  }
}
