/**
 * What a UI kit variant's live frame (`?demo-variant-frame=<variant>`) does
 * differently from an ordinary page. A variant (`variants/`, e.g.
 * Warmthunder) shows the real app inside a same-origin frame; the frame:
 *
 * - keeps out of the browser's history, which it shares with the page
 *   around it (`booking/frame-env.ts`, `keepOutOfHistory`);
 * - shares its store writes with the page around it and every other frame
 *   of the variant over the world bridge (`runtime/world-bridge.ts`), from
 *   before its world has loaded, so a write the page makes while the frame
 *   loads is not lost;
 * - once loaded, follows the route the page picks, reports where it is and
 *   says when it is ready (`frame-runtime.ts`, loaded lazily: it reaches app
 *   modules).
 *
 * `install.ts` calls `applyVariantFrameEnvironment` right after it made the
 * store, before any app module runs. A page that is not such a frame is
 * never changed.
 */
import { keepOutOfHistory } from '../booking/frame-env';
import {
  startWorldBridge,
  type WorldBridge,
  type WorldBridgeChange,
} from '../runtime/world-bridge';
import type { DemoStore } from '../store/store';
import { createRemovalRecorder } from './soup-patches';

/** The frame parameter; its value names the variant. */
export const VARIANT_FRAME_PARAM = 'demo-variant-frame';

/** The channel a variant's page and frames share their writes on. */
export function variantChannel(store: DemoStore): string {
  return `macro-demo-variant:${store.locale}`;
}

/** The variant this document is a live frame of, if any. */
export function variantFrameOf(): string | undefined {
  if (typeof window === 'undefined' || window.parent === window)
    return undefined;
  return (
    new URLSearchParams(location.search).get(VARIANT_FRAME_PARAM) ?? undefined
  );
}

/** Refreshes the views after writes of another document, loaded lazily. */
async function refreshViews(
  store: DemoStore,
  changes: readonly WorldBridgeChange[],
  removed: ReadonlyMap<string, string>
): Promise<void> {
  const { refreshAfterRemoteWrites } = await import('./bridge-refresh');
  refreshAfterRemoteWrites(store, changes, removed);
}

/**
 * Starts the variant bridge for `store` with the views' refresh. The page
 * around the frames calls it when a variant opens; a frame calls it here.
 * Removed entities are named before their rows go, so the refresh can tell
 * the GraphQL cache to drop them.
 */
export function startVariantBridge(store: DemoStore): WorldBridge {
  const removals = createRemovalRecorder(store);
  return startWorldBridge(store, {
    channel: variantChannel(store),
    beforeApply: (change) => removals.beforeApply(change),
    refresh: (changes) => {
      refreshViews(store, changes, removals.take()).catch((error: unknown) =>
        console.error('[demo] variant refresh failed', error)
      );
    },
  });
}

async function runFrame(store: DemoStore): Promise<void> {
  await store.ready;
  const { startVariantFrameRuntime } = await import('./frame-runtime');
  startVariantFrameRuntime();
}

/** Prepares a variant frame; does nothing in any other document. */
export function applyVariantFrameEnvironment(store: DemoStore): void {
  if (!variantFrameOf()) return;
  keepOutOfHistory();
  startVariantBridge(store);
  runFrame(store).catch((error: unknown) =>
    console.error('[demo] variant frame could not start', error)
  );
}
