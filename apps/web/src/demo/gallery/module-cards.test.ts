import { describe, expect, it } from 'vitest';
import { DEMO_PART_GROUPS, DEMO_PARTS } from '../settings/parts';
import { GALLERY_CARDS } from './cards';
import {
  countOn,
  filterModules,
  MODULE_CARDS,
  MODULE_SHOTS,
  MODULE_SPECS,
  moduleShotId,
  offeredModules,
  parseModulePrefs,
} from './module-cards';
import { OVERVIEW_CARDS } from './overview-cards';

const text = (card: (typeof MODULE_CARDS)[number]) =>
  `${card.part.id} ${card.part.labelKey}`;

describe('module cards', () => {
  it('give every switchable part its card, in the groups’ order', () => {
    expect(MODULE_CARDS.map((card) => card.part.id).sort()).toEqual(
      DEMO_PARTS.map((part) => part.id).sort()
    );
    for (const part of DEMO_PARTS) expect(MODULE_SPECS[part.id]).toBeDefined();
    const groups = MODULE_CARDS.map((card) => card.group);
    const order = groups.map((group) => DEMO_PART_GROUPS.indexOf(group));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(MODULE_CARDS.map((card) => card.id)).size).toBe(
      MODULE_CARDS.length
    );
  });

  it('reuse an existing card’s shot or share one per route', () => {
    const known = new Set([
      ...OVERVIEW_CARDS.map((card) => card.id),
      ...GALLERY_CARDS.map((card) => card.id),
      ...MODULE_SHOTS.map((shot) => shot.id),
    ]);
    for (const card of MODULE_CARDS) {
      if (card.shot) expect(known).toContain(card.shot);
    }
    const mail = MODULE_CARDS.find((card) => card.part.id === 'mail');
    expect(mail?.shot).toBe('feature-mail');
    const composer = MODULE_CARDS.find(
      (card) => card.part.id === 'home-composer'
    );
    const invite = MODULE_CARDS.find((card) => card.part.id === 'invite-team');
    expect(composer?.shot).toBe('module-home');
    expect(invite?.shot).toBe('module-home');
    // One shot per route of its own.
    expect(MODULE_SHOTS.filter((shot) => shot.id === 'module-home')).toEqual([
      { id: 'module-home', route: '/home' },
    ]);
    expect(MODULE_SHOTS.map((shot) => shot.id)).toContain(
      'module-settings-billing'
    );
  });

  it('name a route’s shot by its path', () => {
    expect(moduleShotId('/settings/billing')).toBe('module-settings-billing');
    expect(moduleShotId('/recent')).toBe('module-recent');
    expect(moduleShotId('/')).toBe('module-home');
  });

  it('offer the demo layer only with the tools', () => {
    expect(offeredModules(false).some((card) => card.part.toolsOnly)).toBe(
      false
    );
    expect(offeredModules(true)).toHaveLength(MODULE_CARDS.length);
  });

  it('filter by state and search, and count the ones that are on', () => {
    const hidden = ['mail', 'drive-types'];
    const all = filterModules(
      MODULE_CARDS,
      { state: 'all', query: '' },
      hidden,
      text
    );
    expect(all).toHaveLength(MODULE_CARDS.length);
    const off = filterModules(
      MODULE_CARDS,
      { state: 'off', query: '' },
      hidden,
      text
    ).map((card) => card.part.id);
    // Mail is listed as hidden; the opt-in parts are off unless listed, and
    // drive-types is listed, so it is on.
    expect(off).toContain('mail');
    expect(off).toContain('demo-simulation');
    expect(off).not.toContain('drive-types');
    const on = filterModules(
      MODULE_CARDS,
      { state: 'on', query: 'calendar' },
      hidden,
      text
    ).map((card) => card.part.id);
    expect(on).toEqual(['calendar']);
    expect(countOn(MODULE_CARDS, hidden)).toBe(
      MODULE_CARDS.length - off.length
    );
  });

  it('read stored preferences field by field', () => {
    expect(parseModulePrefs(null)).toEqual({ state: 'all', view: 'gallery' });
    expect(parseModulePrefs('{"state":"off","view":"list"}')).toEqual({
      state: 'off',
      view: 'list',
    });
    expect(parseModulePrefs('{"state":"maybe","view":"list"}')).toEqual({
      state: 'all',
      view: 'list',
    });
    expect(parseModulePrefs('not json')).toEqual({
      state: 'all',
      view: 'gallery',
    });
  });
});
