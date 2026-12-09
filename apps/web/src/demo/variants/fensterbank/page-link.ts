/**
 * The two small requests Fensterbank's title bar, which draws inside the
 * floating frame, makes of the page around it: snap this window into a zone
 * (the maximize button's flyout), and step the window switcher (Ctrl+Alt+Tab
 * pressed while the frame has focus). The frame is same-origin, so the bar
 * dispatches a DOM event on the page's own frame element, which bubbles to
 * the shell's frame host; the shell turns it into the kit's window ops
 * (`engine.window`). Nothing is posted raw and nothing of the frame's DOM
 * is touched by the page.
 */
import { SNAP_ZONES, type SnapZone } from '../kit/float/geometry';
import { altReleased } from '../kit/keys';
import { ctrlAltTab } from './keys';

export const SNAP_EVENT = 'fensterbank:snap';
export const SWITCH_EVENT = 'fensterbank:switch';
export const SWITCH_END_EVENT = 'fensterbank:switch-end';
export const PREVIEW_EVENT = 'fensterbank:snap-preview';

export type SnapRequest = { pane: string; zone: SnapZone };
export type SwitchRequest = { back: boolean };
/** The zone a hovered layout cell would snap to; none: the preview goes. */
export type PreviewRequest = { zone: SnapZone | undefined };

/** A window with its globals (`CustomEvent`, `KeyboardEvent`): `window` or a frame's. */
export type FrameWindow = Window & typeof globalThis;

/** The page's element holding this frame, if the page is ours to read. */
export function pageFrameElement(view: Window): Element | null {
  try {
    return view.frameElement;
  } catch {
    // A frame element of another origin is not ours to reach.
    return null;
  }
}

/** Asks the page to snap window `pane` into `zone`; false without a page. */
export function requestSnap(
  view: FrameWindow,
  pane: string,
  zone: SnapZone
): boolean {
  const owner = pageFrameElement(view);
  if (!owner) return false;
  owner.dispatchEvent(
    new view.CustomEvent<SnapRequest>(SNAP_EVENT, {
      bubbles: true,
      detail: { pane, zone },
    })
  );
  return true;
}

/** Shows (or, without a zone, takes away) the page's snap preview. */
export function requestPreview(
  view: FrameWindow,
  zone: SnapZone | undefined
): boolean {
  const owner = pageFrameElement(view);
  if (!owner) return false;
  owner.dispatchEvent(
    new view.CustomEvent<PreviewRequest>(PREVIEW_EVENT, {
      bubbles: true,
      detail: { zone },
    })
  );
  return true;
}

/** The zone a preview event carries, or undefined for none. */
export function readPreviewRequest(event: Event): SnapZone | undefined {
  const detail = (event as CustomEvent<unknown>).detail;
  if (typeof detail !== 'object' || detail === null) return undefined;
  const { zone } = detail as Record<string, unknown>;
  return SNAP_ZONES.find((each) => each === zone);
}

/** The snap a page-side event carries, or undefined for anything else. */
export function readSnapRequest(event: Event): SnapRequest | undefined {
  const detail = (event as CustomEvent<unknown>).detail;
  if (typeof detail !== 'object' || detail === null) return undefined;
  const { pane, zone } = detail as Record<string, unknown>;
  if (typeof pane !== 'string' || pane === '') return undefined;
  const found = SNAP_ZONES.find((each) => each === zone);
  return found ? { pane, zone: found } : undefined;
}

/** The switcher step a page-side event carries. */
export function readSwitchRequest(event: Event): SwitchRequest {
  const detail = (event as CustomEvent<unknown>).detail;
  const back =
    typeof detail === 'object' &&
    detail !== null &&
    (detail as Record<string, unknown>).back === true;
  return { back };
}

/** How many title bars of this frame want the key forwarder. */
const forwarders = new WeakMap<Document, { count: number; stop: () => void }>();

/** Dispatches `type` (with `detail`) on the page's frame element. */
function tell(view: FrameWindow, type: string, detail?: object): boolean {
  const owner = pageFrameElement(view);
  if (!owner) return false;
  owner.dispatchEvent(
    new view.CustomEvent(type, { bubbles: true, detail: detail ?? {} })
  );
  return true;
}

/**
 * While the frame has focus its keys never reach the page, so the title bar
 * forwards Ctrl+Alt+Tab: one listener per frame document, shared by every
 * bar, taken down with the last one. Returns the release.
 */
export function forwardSwitchKeys(view: FrameWindow): () => void {
  const doc = view.document;
  const existing = forwarders.get(doc);
  if (existing) {
    existing.count += 1;
  } else {
    const onKeyDown = (event: KeyboardEvent) => {
      const step = ctrlAltTab(event);
      if (!step || event.repeat) return;
      if (!tell(view, SWITCH_EVENT, step)) return;
      event.preventDefault();
    };
    // Alt let go in the frame ends the switcher the page shows.
    const onKeyUp = (event: KeyboardEvent) => {
      if (altReleased(event)) tell(view, SWITCH_END_EVENT);
    };
    doc.addEventListener('keydown', onKeyDown, true);
    doc.addEventListener('keyup', onKeyUp, true);
    forwarders.set(doc, {
      count: 1,
      stop: () => {
        doc.removeEventListener('keydown', onKeyDown, true);
        doc.removeEventListener('keyup', onKeyUp, true);
      },
    });
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const entry = forwarders.get(doc);
    if (!entry) return;
    entry.count -= 1;
    if (entry.count > 0) return;
    entry.stop();
    forwarders.delete(doc);
  };
}
