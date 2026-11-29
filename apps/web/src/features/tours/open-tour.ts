import { onCleanup } from 'solid-js';

/**
 * Demo builds open a view's tour only when someone asks for it: the help
 * menu's "Tour this view" and the demo guide send this request, and the
 * mounted `ViewTour` it is meant for starts from its first step.
 */
const OPEN_VIEW_TOUR_EVENT = 'macro:open-view-tour';

export type ViewTourRequest = {
  /** The tour to open (`ViewTour.id`); without it, the active split's tour. */
  tourId?: string;
};

type RequestDetail = ViewTourRequest & { handled: boolean };

/**
 * Asks the mounted tours to open `request`'s tour. True when one did, so the
 * caller can say when the view has none.
 */
export function requestViewTour(request: ViewTourRequest = {}): boolean {
  const detail: RequestDetail = { ...request, handled: false };
  window.dispatchEvent(new CustomEvent(OPEN_VIEW_TOUR_EVENT, { detail }));
  return detail.handled;
}

/**
 * Answers tour requests while the calling owner lives. `open` returns true
 * when it opened its tour; the first tour that does handles the request.
 */
export function onViewTourRequest(
  open: (request: ViewTourRequest) => boolean
): void {
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<RequestDetail>).detail;
    if (!detail || detail.handled) return;
    if (open({ tourId: detail.tourId })) detail.handled = true;
  };
  window.addEventListener(OPEN_VIEW_TOUR_EVENT, listener);
  onCleanup(() => window.removeEventListener(OPEN_VIEW_TOUR_EVENT, listener));
}
