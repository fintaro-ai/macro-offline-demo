/**
 * Plays the scene a link asked for (`?demo-live=<id>`, `request.ts`) once the
 * app is on screen: the boot shell has gone, so the router can take the
 * scene's route. Detached by the installer; a page that never asked loads
 * none of this.
 */
import { waitFor } from './adapters/dom';
import { type LiveEditRequest, takeLiveEditRequest } from './request';

/** How long the page may take to show the app before the link's scene is dropped. */
const APP_TIMEOUT_MS = 45_000;
/** A beat after the boot shell leaves, so the first screen settles before the file opens. */
const SETTLE_MS = 600;

function appShown(): true | undefined {
  return document.getElementById('boot-shell') ? undefined : true;
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Starts the link's scene; resolves when it has started (not when it ends). */
export async function startRequestedLiveScene(
  request: LiveEditRequest | undefined = takeLiveEditRequest()
): Promise<void> {
  if (!request) return;
  await waitFor(appShown, {
    signal: new AbortController().signal,
    timeoutMs: APP_TIMEOUT_MS,
    intervalMs: 150,
  });
  await pause(SETTLE_MS);
  const { startLiveScene } = await import('./live');
  await startLiveScene(request.sceneId, {
    agents: request.agents,
    speed: request.speed,
  });
}
