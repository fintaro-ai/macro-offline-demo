import { fireAndForget } from '@core/util/fireAndForget';
import { type ScreenId, screenForPage } from '../../core/nav';

/**
 * Switching screens like Stage Manager: the browser's View Transition API
 * snapshots before the switch, we navigate, and once the new page has drawn a
 * second snapshot follows; elements with the same `view-transition-name`
 * (mini desktop `screen-x` ↔ large screen `screen-x`) morph into each other.
 * Browsers without view transitions simply navigate.
 */
let finishPending: (() => void) | null = null;

/** Called once the shown page has changed: takes the second snapshot. */
export function stageTransitionDone() {
  const finish = finishPending;
  finishPending = null;
  finish?.();
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => Promise<void>) => {
    finished: Promise<void>;
  };
};

/** Whether it switched with an animation; otherwise the caller navigates itself. */
export function stageTransition(
  from: string | undefined,
  to: string,
  navigate: () => void
): boolean {
  const doc = document as ViewTransitionDocument;
  if (
    typeof doc.startViewTransition !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return false;
  // Per direction: the screen shrinking into the bar stays large and sharp for
  // long; the screen growing to the front switches early to its large image.
  const old: ScreenId | undefined = screenForPage(from)?.id;
  const next: ScreenId | undefined = screenForPage(to)?.id;
  const style = document.createElement('style');
  style.textContent = [
    old &&
      `::view-transition-old(screen-${old}){animation-name:ws-stage-spaet-aus}::view-transition-new(screen-${old}){animation-name:ws-stage-spaet-ein}`,
    next &&
      `::view-transition-old(screen-${next}){animation-name:ws-stage-frueh-aus}::view-transition-new(screen-${next}){animation-name:ws-stage-frueh-ein}`,
  ]
    .filter(Boolean)
    .join('');
  document.head.appendChild(style);
  const transition = doc.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        finishPending = resolve;
        navigate();
        // Safety net: a slow page continues without the animation.
        setTimeout(() => {
          if (finishPending === resolve) stageTransitionDone();
        }, 3000);
      })
  );
  const cleanup = async () => {
    try {
      await transition.finished;
    } finally {
      style.remove();
    }
  };
  fireAndForget(cleanup(), 'workspace-shell.stage-transition');
  return true;
}
