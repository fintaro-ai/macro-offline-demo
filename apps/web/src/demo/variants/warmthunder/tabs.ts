/**
 * Warmthunder's tabs: Macro's modules as the live frame reports them
 * (`VARIANT_NAV`, in the single sidebar's pin order), grouped as the demo's
 * navigation groups them (`DEMO_NAV_GROUPS`), then the kit's native views.
 * The page keeps no list of modules of its own: before the frame's first
 * report it shows the demo's order with what the demo settings hide left
 * out, so the rail paints at once. Names and icons are Macro's own
 * (`SIDEBAR_NEXT_NAV_ITEMS`), drawn on Warmthunder's colour.
 */
import type { TranslationKey } from '@app/lib/i18n';
import { t } from '@app/lib/i18n';
import {
  SIDEBAR_NEXT_NAV_ITEMS,
  type SidebarNextNavItem,
} from '@components/app/sidebar-next/nav-items';
import {
  DEMO_NAV_GROUPS,
  DEMO_NAV_ORDER,
  type DemoNavGroupId,
} from '../../nav-order';
import { demoNavShown } from '../../settings/access';
import type { VariantNavItem, VariantNavMessage } from '../frame-messages';
import {
  isLive,
  liveStyle,
  NATIVE_TABS,
  nativeTab,
  type WtTabKind,
} from './catalog';
import type { IconName } from './icons';

export { isLive };

export type WtGroupId = DemoNavGroupId | 'native';

/** One rail group: its id and the tab ids in it, in order. */
export type WtTabGroup = { id: WtGroupId; ids: string[] };

/** The live modules: the frame's report, or the demo order until it comes. */
export function liveTabs(
  nav: Pick<VariantNavMessage, 'items'> | undefined,
  shown: (id: string) => boolean = demoNavShown
): VariantNavItem[] {
  if (nav) return nav.items.filter((item) => isLive(item.id));
  return DEMO_NAV_ORDER.filter(shown).map((id) => ({
    id,
    href: navItem(id)?.href ?? `/${id}`,
  }));
}

const GROUP_OF = new Map<string, DemoNavGroupId>(
  DEMO_NAV_GROUPS.flatMap((group) => group.ids.map((id) => [id, group.id]))
);

/**
 * The rail's groups: the live tabs by the demo's groups, each in the order
 * reported (a module no group names joins "other"), then the native views.
 * Empty groups are left out.
 */
export function tabGroups(live: readonly VariantNavItem[]): WtTabGroup[] {
  const groups: WtTabGroup[] = DEMO_NAV_GROUPS.map((group) => ({
    id: group.id,
    ids: [],
  }));
  for (const item of live) {
    const id = GROUP_OF.get(item.id) ?? 'other';
    groups.find((group) => group.id === id)?.ids.push(item.id);
  }
  return [
    ...groups.filter((group) => group.ids.length > 0),
    { id: 'native', ids: NATIVE_TABS.map((tab) => tab.id) },
  ];
}

/** Every tab in rail order. */
export function orderedTabs(groups: readonly WtTabGroup[]): string[] {
  return groups.flatMap((group) => group.ids);
}

/** The 1-based number Alt+number opens, or 0 past nine or for no tab. */
export function tabNumber(id: string, groups: readonly WtTabGroup[]): number {
  const index = orderedTabs(groups).indexOf(id);
  return index >= 0 && index < 9 ? index + 1 : 0;
}

/** The tab Alt+`n` opens. */
export function tabAt(
  n: number,
  groups: readonly WtTabGroup[]
): string | undefined {
  return n >= 1 && n <= 9 ? orderedTabs(groups)[n - 1] : undefined;
}

/** The tab `step` places after `id` in rail order, wrapping around. */
export function stepTab(
  id: string,
  step: 1 | -1,
  groups: readonly WtTabGroup[]
): string | undefined {
  const all = orderedTabs(groups);
  if (all.length === 0) return undefined;
  const index = all.indexOf(id);
  return all[(index + step + all.length) % all.length];
}

function navItem(id: string): SidebarNextNavItem | undefined {
  return (SIDEBAR_NEXT_NAV_ITEMS as readonly SidebarNextNavItem[]).find(
    (item) => item.id === id
  );
}

/** How the rail and the stage draw a tab. */
export type WtTabMeta = {
  id: string;
  kind: WtTabKind;
  /** Read where it renders, so it follows the interface language. */
  label: () => string;
  mood: () => string | undefined;
  color: string;
  /** Macro's icon for a module, or Warmthunder's for a native view. */
  macroIcon?: SidebarNextNavItem['icon'];
  icon?: IconName;
};

const GROUP_LABEL: Record<WtGroupId, TranslationKey | undefined> = {
  start: undefined,
  communication: 'demoVariants.wtGroupComm',
  planning: 'demoVariants.wtGroupPlan',
  work: 'demoVariants.wtGroupWork',
  customers: 'demoVariants.wtGroupCustomers',
  other: 'demoVariants.wtGroupOther',
  native: 'demoVariants.wtGroupNative',
};

/** A group's heading, or none (the start group: Home alone). */
export function groupLabel(id: WtGroupId): string | undefined {
  const key = GROUP_LABEL[id];
  return key ? t(key) : undefined;
}

export function tabMeta(id: string): WtTabMeta {
  const native = nativeTab(id);
  if (native)
    return {
      id,
      kind: 'native',
      label: () => t(native.nameKey),
      mood: () => t(native.moodKey),
      color: native.color,
      icon: native.icon,
    };
  const item = navItem(id);
  const style = liveStyle(id);
  return {
    id,
    kind: 'live',
    label: () => item?.label ?? id,
    mood: () => (style.moodKey ? t(style.moodKey) : undefined),
    color: style.color,
    macroIcon: item?.icon,
    icon: item ? undefined : 'window',
  };
}

/** The modules a phone's tab bar may hold, in its order. */
export const PHONE_TAB_IDS: readonly string[] = [
  'home',
  'mail',
  'channels',
  'tasks',
  'calendar',
];

/** How many tabs the phone's tab bar holds beside More. */
export const PHONE_TAB_COUNT = 4;

/** The phone's tab bar: the first four of its modules the frame lists. */
export function phoneTabs(liveIds: readonly string[]): string[] {
  return PHONE_TAB_IDS.filter((id) => liveIds.includes(id)).slice(
    0,
    PHONE_TAB_COUNT
  );
}
