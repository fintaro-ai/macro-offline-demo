/**
 * Alt+Shift+L (⌥⇧L) opens "Zusammen live" from anywhere in a demo build with
 * the demo tools on, or once a session was asked for (`liveTogetherOffered`). It
 * reads the physical key (`code`), since Option turns `key` into another
 * letter on a Mac, and leaves text fields alone. Loaded with the demo shell's
 * mount, so it imports nothing of the app.
 */
import { liveTogetherOffered, requestLiveTogether } from './request';

export function isLiveTogetherHotkey(event: KeyboardEvent): boolean {
  if (event.code !== 'KeyL' || !event.altKey || !event.shiftKey) return false;
  if (event.metaKey || event.ctrlKey || event.repeat) return false;
  const target = event.target as HTMLElement | null;
  if (!target || typeof target.closest !== 'function') return true;
  return !target.closest(
    'input, textarea, select, [contenteditable=""], [contenteditable="true"]'
  );
}

/** Listens on the window; returns the function that stops listening. */
export function registerLiveTogetherHotkey(): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (!isLiveTogetherHotkey(event) || !liveTogetherOffered()) return;
    event.preventDefault();
    requestLiveTogether();
  };
  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
