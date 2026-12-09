/**
 * A real demo world for the records adapters' tests: the app's own domains
 * and seed, a store in the given language, and an adapter environment whose
 * overlay a test can read. Test-only.
 */
import { loadDemoDomains } from '../../../../handlers';
import { loadDemoSeeds, seedWorld } from '../../../../seed';
import { setDemoStore } from '../../../../store/current';
import { DemoStore } from '../../../../store/store';
import { createOverlayStore } from '../../../overlay';
import type { AdapterEnv, LiveLocale } from '../../../types';

/** Loads the seeds and domains once; slow, so give a `beforeAll` a long timeout. */
export async function loadWorldCode(): Promise<void> {
  await Promise.all([loadDemoSeeds(), loadDemoDomains()]);
}

export const WORLD_LOAD_TIMEOUT_MS = 180_000;

export type TestWorld = {
  store: DemoStore;
  env: AdapterEnv;
  overlay: ReturnType<typeof createOverlayStore>;
  abort: AbortController;
};

export async function freshWorld(
  locale: LiveLocale,
  options: { touch?: boolean } = {}
): Promise<TestWorld> {
  const store = new DemoStore(locale);
  const world = seedWorld(locale, new Date());
  await store.load({
    locale,
    version: world.version,
    seed: () => world,
    hooks: [],
  });
  setDemoStore(store);
  const overlay = createOverlayStore();
  const abort = new AbortController();
  return {
    store,
    overlay,
    abort,
    env: {
      locale,
      touch: Boolean(options.touch),
      signal: abort.signal,
      overlay: overlay.overlay,
    },
  };
}
