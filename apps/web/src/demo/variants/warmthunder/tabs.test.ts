import { describe, expect, it } from 'vitest';
import { DEMO_NAV_ORDER } from '../../nav-order';
import { VARIANT_NAV, type VariantNavMessage } from '../frame-messages';
import {
  groupLabel,
  isShown,
  liveTabs,
  orderedTabs,
  phoneTabs,
  stepTab,
  tabAt,
  tabGroups,
  tabMeta,
  tabNumber,
  withoutHidden,
} from './tabs';

const NAV: VariantNavMessage = {
  type: VARIANT_NAV,
  items: [
    { id: 'mail', href: '/mail' },
    { id: 'home', href: '/home' },
    { id: 'tasks', href: '/tasks' },
    { id: 'mystery', href: '/mystery' },
    { id: 'companies', href: '/companies' },
  ],
  unread: {},
};

describe('live tabs', () => {
  it('follows the frame’s report, in its order', () => {
    expect(liveTabs(NAV).map((item) => item.id)).toEqual([
      'mail',
      'home',
      'tasks',
      'mystery',
      'companies',
    ]);
  });

  it('shows the demo’s order before the first report, without hidden parts', () => {
    const ids = liveTabs(undefined, (id) => id !== 'calls').map(
      (item) => item.id
    );
    expect(ids).toEqual(DEMO_NAV_ORDER.filter((id) => id !== 'calls'));
    expect(liveTabs(undefined, () => true)[0]).toEqual({
      id: 'home',
      href: '/home',
    });
  });
});

describe('groups', () => {
  const groups = tabGroups(liveTabs(NAV));

  it('groups the modules as the demo does, then the native views', () => {
    expect(groups).toEqual([
      { id: 'start', ids: ['home'] },
      { id: 'communication', ids: ['mail'] },
      { id: 'planning', ids: ['tasks'] },
      { id: 'customers', ids: ['companies'] },
      { id: 'other', ids: ['mystery'] },
      { id: 'native', ids: ['board', 'notes', 'agenda', 'config'] },
    ]);
    expect(groupLabel('start')).toBeUndefined();
    expect(groupLabel('communication')).toBe('Communication');
    expect(groupLabel('native')).toBe('Warmthunder views');
  });

  it('numbers the tabs in rail order and steps through them', () => {
    expect(orderedTabs(groups)).toEqual([
      'home',
      'mail',
      'tasks',
      'companies',
      'mystery',
      'board',
      'notes',
      'agenda',
      'config',
    ]);
    expect(tabNumber('tasks', groups)).toBe(3);
    expect(tabNumber('nowhere', groups)).toBe(0);
    expect(tabAt(6, groups)).toBe('board');
    expect(tabAt(9, groups)).toBe('config');
    expect(tabAt(10, groups)).toBeUndefined();
    expect(stepTab('config', 1, groups)).toBe('home');
    expect(stepTab('home', -1, groups)).toBe('config');
  });
});

describe('hidden tabs', () => {
  it('leaves hidden modules and views out, and never the configurator', () => {
    const hidden = ['mail', 'notes', 'config'];
    const live = withoutHidden(liveTabs(NAV), hidden).map((item) => item.id);
    expect(live).not.toContain('mail');
    expect(tabGroups(withoutHidden(liveTabs(NAV), hidden), hidden)).toEqual([
      { id: 'start', ids: ['home'] },
      { id: 'planning', ids: ['tasks'] },
      { id: 'customers', ids: ['companies'] },
      { id: 'other', ids: ['mystery'] },
      { id: 'native', ids: ['board', 'agenda', 'config'] },
    ]);
    expect(isShown('config', ['config'])).toBe(true);
  });

  it('keeps the configurator out of the window layout', () => {
    const ids = tabGroups(liveTabs(NAV), [], false).flatMap(
      (group) => group.ids
    );
    expect(ids).not.toContain('config');
  });
});

describe('tab meta', () => {
  it('names a module as Macro does and a native view as the kit does', () => {
    const mail = tabMeta('mail');
    expect(mail.kind).toBe('live');
    expect(mail.label()).toBe('Email');
    expect(mail.mood()).toBe('Your inbox');
    expect(mail.macroIcon).toBeDefined();
    const board = tabMeta('board');
    expect(board.kind).toBe('native');
    expect(board.label()).toBe('Task board');
    expect(board.icon).toBe('check');
    expect(tabMeta('mystery')).toMatchObject({ kind: 'live', icon: 'window' });
  });
});

describe('phone tabs', () => {
  it('takes the first four of Home, Mail, Chat, Tasks and Calendar listed', () => {
    expect(phoneTabs(DEMO_NAV_ORDER)).toEqual([
      'home',
      'mail',
      'channels',
      'tasks',
    ]);
    // A module the frame does not list makes room for the next.
    expect(phoneTabs(['calendar', 'tasks', 'mail', 'documents'])).toEqual([
      'mail',
      'tasks',
      'calendar',
    ]);
    expect(phoneTabs([])).toEqual([]);
  });
});
