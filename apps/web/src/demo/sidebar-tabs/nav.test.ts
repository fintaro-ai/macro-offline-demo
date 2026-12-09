import type { SplitContent } from '@components/app/split-layout/layoutManager';
import { describe, expect, it } from 'vitest';
import {
  openDocumentId,
  tabContent,
  tabContentForNavId,
  tabNavActive,
  tabNavItem,
  tabNavItems,
} from './nav';
import { type SidebarTab, tabNavId } from './tabs';

const sales: SidebarTab = {
  documentId: 'doc-1',
  name: 'Sales pipeline',
  icon: 'chart-bar',
};
const cash: SidebarTab = {
  documentId: 'doc-2',
  name: 'Cash flow',
  icon: 'not-an-icon',
};

describe('tabNavItem', () => {
  it('is a nav entry with the tab id, name and the page as its content', () => {
    const item = tabNavItem(sales);
    expect(item.id).toBe(tabNavId('doc-1'));
    expect(item.label).toBe('Sales pipeline');
    expect(item.params).toEqual({ artifactTab: 'doc-1' });
    expect(typeof item.icon).toBe('function');
    expect(typeof item.iconActive).toBe('function');
  });

  it('is the same object while the tab is unchanged, a new one after an edit', () => {
    expect(tabNavItem(sales)).toBe(tabNavItem({ ...sales }));
    expect(tabNavItem({ ...sales, name: 'Pipeline' })).not.toBe(
      tabNavItem(sales)
    );
    expect(tabNavItem({ ...sales, icon: 'rocket' }).label).toBe(
      'Sales pipeline'
    );
  });

  it('keeps an unknown icon name from breaking the entry', () => {
    expect(tabNavItem(cash).label).toBe('Cash flow');
  });
});

describe('tabNavItems', () => {
  it('keeps the saved order', () => {
    expect(tabNavItems([cash, sales]).map((item) => item.label)).toEqual([
      'Cash flow',
      'Sales pipeline',
    ]);
    expect(tabNavItems([])).toEqual([]);
  });
});

describe('tab content', () => {
  it('opens the document in its own block', () => {
    expect(tabContent('doc-1')).toEqual({ type: 'code', id: 'doc-1' });
    expect(tabContentForNavId(tabNavId('doc-1'))).toEqual({
      type: 'code',
      id: 'doc-1',
    });
  });

  it('is undefined for the app own ids', () => {
    expect(tabContentForNavId('mail')).toBeUndefined();
    expect(tabContentForNavId('drive-forms')).toBeUndefined();
  });
});

describe('openDocumentId', () => {
  const drive = (documentId?: string) =>
    ({
      type: 'component',
      id: 'documents',
      entryMetadata: {
        route: { matches: [{ id: 'drive', params: { documentId } }] },
      },
    }) as SplitContent;

  it('names the page of code content and of a document open in Drive', () => {
    expect(openDocumentId({ type: 'code', id: 'doc-1' })).toBe('doc-1');
    expect(openDocumentId(drive('doc-1'))).toBe('doc-1');
  });
  it('names nothing for a Drive list or other content', () => {
    expect(openDocumentId(drive())).toBeUndefined();
    expect(openDocumentId({ type: 'md', id: 'doc-1' })).toBeUndefined();
    expect(
      openDocumentId({ type: 'component', id: 'calendar' })
    ).toBeUndefined();
  });
});

describe('tabNavActive', () => {
  const has = (id: string) => id === 'doc-1';
  const page = { type: 'code', id: 'doc-1' } as SplitContent;

  it('lights the tab whose page shows and keeps Drive off beside it', () => {
    expect(tabNavActive(has, tabNavId('doc-1'), page)).toBe(true);
    expect(tabNavActive(has, 'documents', page)).toBe(false);
  });
  it('leaves other tabs off and other pages to the app', () => {
    expect(tabNavActive(has, tabNavId('doc-2'), page)).toBe(false);
    expect(
      tabNavActive(has, 'documents', { type: 'code', id: 'doc-2' })
    ).toBeUndefined();
    expect(
      tabNavActive(has, tabNavId('doc-1'), {
        type: 'component',
        id: 'calendar',
      })
    ).toBe(false);
  });
});
