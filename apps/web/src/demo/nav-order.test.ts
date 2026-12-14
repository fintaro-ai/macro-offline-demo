import { SIDEBAR_NEXT_NAV_ITEMS } from '@components/app/sidebar-next/nav-items';
import {
  defaultSingleSidebarPins,
  normalizePins,
} from '@components/app/sidebar-next/single-sidebar-pins';
import { defaultSidebarPrefs } from '@components/app/sidebar-next/use-sidebar-prefs';
import { describe, expect, it } from 'vitest';
import { demoFlagValue } from './flags';
import { DEMO_NAV_GROUPS, DEMO_NAV_ORDER, inDemoNavOrder } from './nav-order';
import { DRIVE_TYPE_NAV_IDS } from './settings/parts';

/** Demo-only entries the catalog lists only in demo builds. */
const DEMO_ONLY_IDS: readonly string[] = [...DRIVE_TYPE_NAV_IDS, 'finance'];

describe('sidebar demo flags', () => {
  it('are on in every demo, plain link included', () => {
    expect(demoFlagValue({ key: 'demo-all-products-nav' })).toBe(true);
    expect(demoFlagValue({ env: 'DEMO_FINANCE' })).toBe(true);
    expect(demoFlagValue({ key: 'demo-compact-recents' })).toBe(true);
  });
});

describe('DEMO_NAV_ORDER', () => {
  it('lists every product of the sidebar catalog once', () => {
    const products = SIDEBAR_NEXT_NAV_ITEMS.map((item) => item.id).filter(
      // The demo-only Branding Studio is not a product, and the drive type
      // entries are in the catalog only in demo builds.
      (id) => id !== 'branding-studio' && !DEMO_ONLY_IDS.includes(id)
    );
    expect(new Set(DEMO_NAV_ORDER).size).toBe(DEMO_NAV_ORDER.length);
    expect(
      DEMO_NAV_ORDER.filter((id) => !DEMO_ONLY_IDS.includes(id)).sort()
    ).toEqual([...products].sort());
  });

  it('starts with Home and groups communication before planning and work', () => {
    expect(DEMO_NAV_ORDER.slice(0, 7)).toEqual([
      'home',
      'finance',
      'notifications',
      'mail',
      'channels',
      'calls',
      // Messengers (WhatsApp) sit with the other conversations.
      'external',
    ]);
    expect(DEMO_NAV_ORDER.slice(7, 16)).toEqual([
      'calendar',
      'booking-links',
      'tasks',
      'documents',
      // Drive's opt-in type entries follow Drive.
      'drive-databases',
      'drive-forms',
      'drive-canvases',
      'drive-spreadsheets',
      'agents',
    ]);
  });
});

describe('DEMO_NAV_GROUPS', () => {
  it('holds the order, group by group, each id once', () => {
    expect(DEMO_NAV_GROUPS.map((group) => group.id)).toEqual([
      'start',
      'communication',
      'planning',
      'work',
      'customers',
      'other',
    ]);
    expect(DEMO_NAV_GROUPS.flatMap((group) => group.ids)).toEqual(
      DEMO_NAV_ORDER
    );
    expect(DEMO_NAV_GROUPS[0]?.ids).toEqual(['home', 'finance']);
  });
});

describe('inDemoNavOrder', () => {
  it('sorts known ids by the demo order and keeps others after them', () => {
    expect(
      inDemoNavOrder(['tasks', 'unknown', 'mail', 'home', 'other'])
    ).toEqual(['home', 'mail', 'tasks', 'unknown', 'other']);
  });
});

describe('defaultSingleSidebarPins', () => {
  it('pins every product in demo order with demoAllProductsNav', () => {
    const pins = defaultSingleSidebarPins({
      allProducts: true,
      finance: true,
      demoTools: false,
    });
    expect(pins).toEqual(DEMO_NAV_ORDER);
    // Every default pin survives normalization against the catalog (the
    // drive type entries are in it only in demo builds).
    const available = new Set(SIDEBAR_NEXT_NAV_ITEMS.map((item) => item.id));
    expect(normalizePins(pins)).toEqual(pins.filter((id) => available.has(id)));
  });

  it.each([
    false,
    true,
  ])('keeps Finance beside Home with demoTools=%s on desktop and phone', (demoTools) => {
    const build = { allProducts: true, finance: true, demoTools };
    const pins = defaultSingleSidebarPins(build);
    const tools = demoTools ? ['branding-studio'] : [];
    expect(pins.slice(0, 2)).toEqual(['home', 'finance']);
    expect(defaultSidebarPrefs(true, tools, true).order).toEqual(pins);
    expect(pins.includes('branding-studio')).toBe(demoTools);
    expect(new Set(pins).size).toBe(pins.length);
    expect(inDemoNavOrder(['mail', 'finance', 'home', 'calendar'])).toEqual([
      'home',
      'finance',
      'mail',
      'calendar',
    ]);
  });

  it('respects disabled Finance without hiding the presenter tools', () => {
    const build = { allProducts: true, demoTools: true, finance: false };
    const pins = defaultSingleSidebarPins(build);
    expect(pins).not.toContain('finance');
    expect(pins.slice(0, 2)).toEqual(['home', 'branding-studio']);
    expect(defaultSidebarPrefs(true, ['branding-studio'], false).order).toEqual(
      pins
    );
  });

  it('keeps the product defaults with the flag off', () => {
    expect(
      defaultSingleSidebarPins({
        allProducts: false,
        finance: false,
        demoTools: false,
      })
    ).toEqual(['mail', 'calendar', 'tasks', 'documents']);
    expect(
      defaultSingleSidebarPins({
        allProducts: false,
        finance: false,
        demoTools: true,
      })
    ).toEqual([
      'home',
      'branding-studio',
      'mail',
      'calendar',
      'tasks',
      'documents',
    ]);
  });
});

describe('defaultSidebarPrefs', () => {
  it('shows every rail item in demo order with demoAllProductsNav', () => {
    const prefs = defaultSidebarPrefs(true, [], true);
    expect([...prefs.hidden]).toEqual([]);
    expect(prefs.order).toEqual(DEMO_NAV_ORDER);
  });

  it('keeps the studio after the product shortcuts', () => {
    const prefs = defaultSidebarPrefs(true, ['branding-studio'], true);
    expect(prefs.order.slice(0, 3)).toEqual([
      'home',
      'finance',
      'branding-studio',
    ]);
  });

  it('keeps the product defaults with the flag off', () => {
    const prefs = defaultSidebarPrefs(false, []);
    expect([...prefs.hidden]).toEqual([
      'calls',
      'reviews',
      'booking-links',
      'activity',
      'contracts',
    ]);
    expect(prefs.order).toEqual([]);
  });
});
