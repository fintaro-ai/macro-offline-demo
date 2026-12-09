/**
 * The person's sidebar tabs, saved per user in the browser and shared by every
 * place that shows or changes them (the rail, the sidebar, the phone dock,
 * Customize sidebar, the Add button). One signal per user lives for the page,
 * so a change in one place reaches the others at once.
 */
import { useUserId } from '@core/context/user';
import { createUserScopedStorage } from '@core/util/userScopedStorage';
import { type Accessor, createMemo, createSignal } from 'solid-js';
import {
  findTab,
  hasTab,
  parseStoredTabs,
  removeTab,
  type SidebarTab,
  upsertTab,
} from './tabs';

const STORAGE_KEY = 'macro:sidebar:artifact-tabs';

export type SidebarTabsStore = {
  tabs: Accessor<readonly SidebarTab[]>;
  has: (documentId: string) => boolean;
  find: (documentId: string) => SidebarTab | undefined;
  /** Adds the tab, or changes the icon and name of the document's own. */
  upsert: (tab: SidebarTab, documentName?: string) => void;
  remove: (documentId: string) => void;
};

/**
 * A store over `storage`, for one user. Reads what was saved once, writes
 * after every change; storage failures leave the in-memory tabs working.
 */
export function createSidebarTabsStore(
  userId: string | undefined,
  storage = createUserScopedStorage(STORAGE_KEY)
): SidebarTabsStore {
  const [tabs, setTabs] = createSignal<readonly SidebarTab[]>(
    userId ? parseStoredTabs(storage.read(userId)) : []
  );
  const change = (update: (current: readonly SidebarTab[]) => SidebarTab[]) => {
    const next = update(tabs());
    setTabs(next);
    if (userId) storage.write(userId, JSON.stringify(next));
  };
  return {
    tabs,
    has: (documentId) => hasTab(tabs(), documentId),
    find: (documentId) => findTab(tabs(), documentId),
    upsert: (tab, documentName) =>
      change((current) => upsertTab(current, tab, documentName)),
    remove: (documentId) => change((current) => removeTab(current, documentId)),
  };
}

const stores = new Map<string, SidebarTabsStore>();
const signedOut = createSidebarTabsStore(undefined);

/** The page's store for a user, created on first use. */
export function sidebarTabsStoreFor(
  userId: string | undefined
): SidebarTabsStore {
  if (!userId) return signedOut;
  let store = stores.get(userId);
  if (!store) {
    store = createSidebarTabsStore(userId);
    stores.set(userId, store);
  }
  return store;
}

/** Forgets the page's stores, so the next use reads storage again (tests). */
export function resetSidebarTabsStores(): void {
  stores.clear();
}

/** The signed-in user's sidebar tabs; follows a change of user. */
export function useSidebarTabs(): SidebarTabsStore {
  const userId = useUserId();
  const store = createMemo(() => sidebarTabsStoreFor(userId()));
  return {
    tabs: () => store().tabs(),
    has: (documentId) => store().has(documentId),
    find: (documentId) => store().find(documentId),
    upsert: (tab, documentName) => store().upsert(tab, documentName),
    remove: (documentId) => store().remove(documentId),
  };
}
