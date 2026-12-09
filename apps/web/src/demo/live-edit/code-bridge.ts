/**
 * How a live-editing agent reaches the Code block. The Code block keeps its
 * text in the host (a signal in the Drive detail, a block signal in the
 * legacy block), saves what the visitor types and has no room that other
 * writers share, so the agent cannot be a collaborator the way it is in a
 * note or a sheet. This module is the one seam between them: the text-file
 * adapter publishes a frame (the file's whole text, what the preview shows,
 * a run panel) and the Code block's demo surface (`code-surface.tsx`) shows
 * it; what the visitor types in the editor goes back the other way.
 *
 * Import-free on purpose: the feature code that mounts the surface imports
 * only this and `code-surface.tsx`, both gated on `DEMO_MODE`, and a build
 * without the demo never calls either.
 */

/** One line of the run panel; `tone` colours it. */
export type LivePanelLine = {
  text: string;
  tone: 'info' | 'ok' | 'fail' | 'dim';
};

/** The scripted "terminal" under the editor: what a run printed so far. */
export type LivePanel = {
  title: string;
  state: 'running' | 'passed' | 'failed';
  lines: readonly LivePanelLine[];
};

/** Everything the surface shows of an agent's work on one file. */
export type LiveCodeFrame = {
  /** The whole text of the file now. */
  text: string;
  /**
   * What the preview shows (an HTML file). It changes less often than `text`:
   * a page that reloaded on every key would flicker.
   */
  preview?: string;
  /** Source and preview side by side, whichever mode the header is in. */
  split?: boolean;
  panel?: LivePanel;
};

type FrameListener = (frame: LiveCodeFrame | undefined) => void;
type VisitorListener = (text: string) => void;

const frames = new Map<string, LiveCodeFrame>();
const listeners = new Map<string, Set<FrameListener>>();
const visitorListeners = new Map<string, Set<VisitorListener>>();
const mounted = new Map<string, number>();

function bucket<T>(map: Map<string, Set<T>>, id: string): Set<T> {
  let set = map.get(id);
  if (!set) {
    set = new Set();
    map.set(id, set);
  }
  return set;
}

/** Shows `frame` in every surface that has the file open; later surfaces start from it. */
export function publishLiveCode(id: string, frame: LiveCodeFrame): void {
  frames.set(id, frame);
  for (const listener of [...(listeners.get(id) ?? [])]) listener(frame);
}

/** Takes the extras (panel, split, preview) off again; the text stays where the host holds it. */
export function clearLiveCode(id: string): void {
  frames.delete(id);
  for (const listener of [...(listeners.get(id) ?? [])]) listener(undefined);
}

/** The frame last published for the file, if it has not been cleared. */
export function liveCodeFrame(id: string): LiveCodeFrame | undefined {
  return frames.get(id);
}

/**
 * A surface for the file mounts: it is told the current frame at once, then
 * each change. Returns what takes it off again.
 */
export function subscribeLiveCode(
  id: string,
  listener: FrameListener
): () => void {
  bucket(listeners, id).add(listener);
  mounted.set(id, (mounted.get(id) ?? 0) + 1);
  const current = frames.get(id);
  if (current) listener(current);
  return () => {
    listeners.get(id)?.delete(listener);
    const left = (mounted.get(id) ?? 1) - 1;
    if (left <= 0) mounted.delete(id);
    else mounted.set(id, left);
  };
}

/** Whether the Code block for the file is on screen (the adapter waits for it). */
export function liveCodeSurfaceMounted(id: string): boolean {
  return (mounted.get(id) ?? 0) > 0;
}

/** The visitor changed the text in the editor: the adapter keeps up with it. */
export function reportVisitorCode(id: string, text: string): void {
  // A frame replayed to a surface that mounts later must not undo this edit.
  const frame = frames.get(id);
  if (frame && frame.text !== text) frames.set(id, { ...frame, text });
  for (const listener of [...(visitorListeners.get(id) ?? [])]) listener(text);
}

export function onVisitorCode(
  id: string,
  listener: VisitorListener
): () => void {
  bucket(visitorListeners, id).add(listener);
  return () => visitorListeners.get(id)?.delete(listener);
}

/** Forgets everything; for tests. */
export function resetLiveCodeBridge(): void {
  frames.clear();
  listeners.clear();
  visitorListeners.clear();
  mounted.clear();
}
