import { describe, expect, it } from 'vitest';
import {
  cleanTabName,
  DEFAULT_TAB_ICON,
  findTab,
  hasTab,
  isTabNavId,
  MAX_TAB_NAME_LENGTH,
  parseStoredTabs,
  parseTabs,
  removeTab,
  type SidebarTab,
  tabDocumentId,
  tabNavId,
  upsertTab,
} from './tabs';

const sales: SidebarTab = {
  documentId: 'doc-1',
  name: 'Sales pipeline',
  icon: 'chart-bar',
};
const cash: SidebarTab = {
  documentId: 'doc-2',
  name: 'Cash flow',
  icon: 'gauge',
};

describe('nav ids', () => {
  it('round-trips a document id and rejects other ids', () => {
    expect(tabNavId('doc-1')).toBe('artifact-tab:doc-1');
    expect(isTabNavId(tabNavId('doc-1'))).toBe(true);
    expect(tabDocumentId(tabNavId('doc-1'))).toBe('doc-1');
    expect(isTabNavId('mail')).toBe(false);
    expect(isTabNavId('artifact-tab:')).toBe(false);
    expect(tabDocumentId('mail')).toBeUndefined();
  });

  it('keeps ids with colons whole', () => {
    expect(tabDocumentId(tabNavId('a:b'))).toBe('a:b');
  });
});

describe('cleanTabName', () => {
  it('collapses whitespace and trims', () => {
    expect(cleanTabName('  Sales \n  pipeline  ')).toBe('Sales pipeline');
  });

  it('caps the length by characters, not code units', () => {
    const long = '\u{1F4C8}'.repeat(MAX_TAB_NAME_LENGTH + 10);
    expect([...cleanTabName(long)]).toHaveLength(MAX_TAB_NAME_LENGTH);
  });

  it('falls back when blank', () => {
    expect(cleanTabName('   ', 'Cash  flow')).toBe('Cash flow');
    expect(cleanTabName('')).toBe('');
  });
});

describe('parseTabs', () => {
  it('keeps valid tabs in order', () => {
    expect(parseTabs([sales, cash])).toEqual([sales, cash]);
  });

  it('drops entries that are not tabs, blank names and duplicate documents', () => {
    expect(
      parseTabs([
        sales,
        null,
        'x',
        { documentId: '', name: 'a', icon: 'star' },
        { documentId: 'doc-3', name: '  ', icon: 'star' },
        { documentId: 'doc-4', name: 'Bad icon', icon: '../evil' },
        { ...sales, name: 'Second' },
        cash,
      ])
    ).toEqual([sales, cash]);
  });

  it('cleans stored names', () => {
    expect(parseTabs([{ ...sales, name: '  A   B ' }])[0]?.name).toBe('A B');
  });

  it('is empty for anything but an array', () => {
    expect(parseTabs({})).toEqual([]);
    expect(parseTabs(undefined)).toEqual([]);
  });
});

describe('parseStoredTabs', () => {
  it('reads saved text and survives garbage', () => {
    expect(parseStoredTabs(JSON.stringify([sales]))).toEqual([sales]);
    expect(parseStoredTabs('{nope')).toEqual([]);
    expect(parseStoredTabs(null)).toEqual([]);
  });
});

describe('upsertTab', () => {
  it('appends a new tab', () => {
    expect(upsertTab([sales], cash)).toEqual([sales, cash]);
  });

  it('replaces icon and name in place, keeping the position', () => {
    const renamed = { ...sales, name: 'Pipeline', icon: 'rocket' };
    expect(upsertTab([sales, cash], renamed)).toEqual([renamed, cash]);
  });

  it('uses the document name for a blank name', () => {
    expect(
      upsertTab([], { ...sales, name: '  ' }, 'Sales  pipeline')[0]?.name
    ).toBe('Sales pipeline');
  });

  it('adds nothing without any usable name', () => {
    expect(upsertTab([sales], { ...cash, name: ' ' })).toEqual([sales]);
  });

  it('does not change the list it is given', () => {
    const tabs = [sales];
    upsertTab(tabs, cash);
    expect(tabs).toEqual([sales]);
  });
});

describe('removeTab, hasTab, findTab', () => {
  it('removes by document', () => {
    expect(removeTab([sales, cash], 'doc-1')).toEqual([cash]);
    expect(removeTab([sales], 'missing')).toEqual([sales]);
  });

  it('finds by document', () => {
    expect(hasTab([sales], 'doc-1')).toBe(true);
    expect(hasTab([sales], 'doc-2')).toBe(false);
    expect(findTab([sales, cash], 'doc-2')).toBe(cash);
  });
});

it('has a default icon name that the parser accepts', () => {
  expect(parseTabs([{ ...sales, icon: DEFAULT_TAB_ICON }])).toHaveLength(1);
});
