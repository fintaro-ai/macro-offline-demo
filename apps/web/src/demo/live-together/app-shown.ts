/**
 * Waits for the app to be on screen: the boot shell index.html paints is
 * gone or fading out (`dismissBootShell`). A guest link connects as soon as
 * `client.js` runs, long before that, and a toast under the shell is never
 * seen.
 */

/** Past this the notice shows anyway, whatever the shell does. */
const APP_TIMEOUT_MS = 45_000;

function shown(): boolean {
  const shell = document.getElementById('boot-shell');
  return !shell || shell.dataset.leaving !== undefined;
}

/**
 * Runs `then` once the app is shown (at once if it is). Returns a cancel
 * function, for a session that ends before then.
 */
export function whenAppShown(
  then: () => void,
  timeoutMs = APP_TIMEOUT_MS
): () => void {
  if (shown()) {
    then();
    return () => undefined;
  }
  const shell = document.getElementById('boot-shell');
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    observer.disconnect();
    clearTimeout(timer);
    then();
  };
  // The shell's own attributes (data-leaving) and its parent's children (a
  // removal without the fade): never the whole document while the app renders.
  const observer = new MutationObserver(() => {
    if (shown()) finish();
  });
  if (shell) observer.observe(shell, { attributeFilter: ['data-leaving'] });
  if (shell?.parentNode)
    observer.observe(shell.parentNode, { childList: true });
  const timer = setTimeout(finish, timeoutMs);
  return () => {
    done = true;
    observer.disconnect();
    clearTimeout(timer);
  };
}
