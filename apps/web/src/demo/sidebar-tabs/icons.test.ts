import { describe, expect, it } from 'vitest';
import { filterIconNames } from './icon-search';
import { ICON_NAMES, isKnownIcon, resolveIconName, tabIcon } from './icons';
import { DEFAULT_TAB_ICON } from './tabs';

describe('the icon catalog', () => {
  it('lists Macro interface icons, sorted, with the default among them', () => {
    expect(ICON_NAMES.length).toBeGreaterThan(300);
    expect([...ICON_NAMES]).toEqual([...ICON_NAMES].sort());
    expect(ICON_NAMES).toContain(DEFAULT_TAB_ICON);
    expect(ICON_NAMES).toContain('rocket');
    expect(ICON_NAMES.every((name) => /^[a-z0-9-]+$/.test(name))).toBe(true);
  });

  it('is searchable by words of the name', () => {
    expect(filterIconNames(ICON_NAMES, 'chart bar')).toContain('chart-bar');
  });

  it('falls back to the default for an unknown name', () => {
    expect(isKnownIcon('rocket')).toBe(true);
    expect(isKnownIcon('nope')).toBe(false);
    expect(resolveIconName('nope')).toBe(DEFAULT_TAB_ICON);
    expect(resolveIconName('rocket')).toBe('rocket');
  });

  it('gives the same icon components per name', () => {
    expect(tabIcon('rocket')).toBe(tabIcon('rocket'));
    expect(tabIcon('nope')).toBe(tabIcon(DEFAULT_TAB_ICON));
  });

  it('uses one drawing for both states where the set has no filled one', () => {
    const noFill = ICON_NAMES.find((name) => name === 'acorn');
    expect(noFill).toBeDefined();
    const icon = tabIcon('acorn');
    expect(icon.iconActive).toBe(icon.icon);
  });
});
