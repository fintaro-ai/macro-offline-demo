import type { DemoStore } from './store';

let current: DemoStore | undefined;

/** The store the installer created for this page's locale. */
export function getDemoStore(): DemoStore {
  if (!current) throw new Error('[demo] the demo store is not installed');
  return current;
}

export function setDemoStore(store: DemoStore): void {
  current = store;
}
