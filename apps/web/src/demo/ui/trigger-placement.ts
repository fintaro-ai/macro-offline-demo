/**
 * Where the launcher's corner sits (`panel.tsx`, `hot-corner-button.tsx`), kept
 * apart from the controls so the hot corner on the plain page does not load
 * them.
 */
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { createSignal, type JSX, onCleanup, onMount } from 'solid-js';

/**
 * Where the launcher sits: the bottom right corner, clear of a rail docked
 * right or at the bottom (`--dock-inset-*`) and of the safe areas; on a phone
 * above the dock. `aboveDock` is the dock's distance from the bottom edge.
 */
export type TriggerPlacement = {
  aboveDock: number | undefined;
  hidden?: boolean;
};

/** The corner gap: tight on desktop, a thumb's width more on touch. */
const EDGE = 8;
const TOUCH_EDGE = 12;
const DOCK_GAP = 8;

export function measureTrigger(): TriggerPlacement {
  // A page that fills a phone with its own chrome (a UI kit variant) has no
  // free corner for the launcher; it marks itself and leaves via its own exit.
  if (document.querySelector('[data-demo-trigger-hidden]')) {
    return { aboveDock: undefined, hidden: true };
  }
  if (!isTouchDevice()) return { aboveDock: undefined };
  const dock = document.querySelector('[data-mobile-dock-island]');
  const box = dock?.getBoundingClientRect();
  // A dock slid away below the screen leaves the corner free.
  if (!box || box.height === 0 || box.top >= window.innerHeight) {
    return { aboveDock: undefined };
  }
  return { aboveDock: Math.round(window.innerHeight - box.top) + DOCK_GAP };
}

export function triggerStyle(placement: TriggerPlacement): JSX.CSSProperties {
  const edge = isTouchDevice() ? TOUCH_EDGE : EDGE;
  return {
    right: `calc(${edge}px + var(--safe-right, 0px) + var(--dock-inset-right, 0px))`,
    bottom:
      placement.aboveDock === undefined
        ? `calc(${edge}px + var(--safe-bottom, 0px) + var(--dock-inset-bottom, 0px))`
        : `${placement.aboveDock}px`,
  };
}

const PLACEMENT_POLL_MS = 1000;

/** Follows the phone dock and pages that take the corner, which come and go. */
export function createTriggerPlacement() {
  const [placement, setPlacement] = createSignal<TriggerPlacement>(
    measureTrigger()
  );
  onMount(() => {
    const update = () => {
      const next = measureTrigger();
      const current = placement();
      if (
        next.aboveDock !== current.aboveDock ||
        next.hidden !== current.hidden
      )
        setPlacement(next);
    };
    update();
    const timer = setInterval(update, PLACEMENT_POLL_MS);
    window.addEventListener('resize', update);
    onCleanup(() => {
      clearInterval(timer);
      window.removeEventListener('resize', update);
    });
  });
  return placement;
}
