import { createRoot } from 'solid-js';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createSidebarTabsStore,
  resetSidebarTabsStores,
  sidebarTabsStoreFor,
} from './store';
import type { SidebarTab } from './tabs';

const sales: SidebarTab = {
  documentId: 'doc-1',
  name: 'Sales pipeline',
  icon: 'chart-bar',
};
const key = (user: string) => `macro:sidebar:artifact-tabs:${user}`;

function inRoot<T>(run: () => T): T {
  return createRoot((dispose) => {
    try {
      return run();
    } finally {
      dispose();
    }
  });
}

beforeEach(() => {
  localStorage.clear();
  resetSidebarTabsStores();
});

describe('createSidebarTabsStore', () => {
  it('starts empty, adds, renames in place and removes', () =>
    inRoot(() => {
      const store = createSidebarTabsStore('u1');
      expect(store.tabs()).toEqual([]);
      store.upsert(sales);
      store.upsert({ documentId: 'doc-2', name: 'Cash', icon: 'gauge' });
      expect(store.has('doc-1')).toBe(true);
      store.upsert({ ...sales, name: 'Pipeline', icon: 'rocket' });
      expect(store.tabs().map((tab) => tab.name)).toEqual(['Pipeline', 'Cash']);
      expect(store.find('doc-1')?.icon).toBe('rocket');
      store.remove('doc-1');
      expect(store.has('doc-1')).toBe(false);
      expect(store.tabs()).toHaveLength(1);
    }));

  it('saves after every change, per user', () =>
    inRoot(() => {
      const store = createSidebarTabsStore('u1');
      store.upsert(sales);
      expect(JSON.parse(localStorage.getItem(key('u1')) ?? 'null')).toEqual([
        sales,
      ]);
      expect(localStorage.getItem(key('u2'))).toBeNull();
      store.remove('doc-1');
      expect(JSON.parse(localStorage.getItem(key('u1')) ?? 'null')).toEqual([]);
    }));

  it('reads what an earlier page saved, and ignores unreadable data', () =>
    inRoot(() => {
      localStorage.setItem(key('u1'), JSON.stringify([sales]));
      localStorage.setItem(key('u2'), '{broken');
      expect(createSidebarTabsStore('u1').tabs()).toEqual([sales]);
      expect(createSidebarTabsStore('u2').tabs()).toEqual([]);
    }));

  it('keeps tabs in memory without a user and saves nothing', () =>
    inRoot(() => {
      const store = createSidebarTabsStore(undefined);
      store.upsert(sales);
      expect(store.tabs()).toEqual([sales]);
      expect(localStorage.length).toBe(0);
    }));
});

describe('sidebarTabsStoreFor', () => {
  it('shares one store per user and separates users', () =>
    inRoot(() => {
      expect(sidebarTabsStoreFor('u1')).toBe(sidebarTabsStoreFor('u1'));
      sidebarTabsStoreFor('u1').upsert(sales);
      expect(sidebarTabsStoreFor('u1').has('doc-1')).toBe(true);
      expect(sidebarTabsStoreFor('u2').has('doc-1')).toBe(false);
    }));
});
