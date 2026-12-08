/**
 * A UI kit's launcher, kit-agnostic: Macro's modules as the live frame
 * reports them (`VARIANT_NAV`, in the single sidebar's pin order), grouped
 * as the demo's navigation groups them (`DEMO_NAV_GROUPS`), then the kit's
 * own views in one group of their own. The page keeps no list of modules:
 * before the frame's first report it shows the demo's order with what the
 * demo settings hide left out, so the launcher paints at once. Names and
 * icons are Macro's (`SIDEBAR_NEXT_NAV_ITEMS`, drawn by `macro-icon.tsx`).
 *
 * In a floating frame (`demo-layout=float`) each entry also marks its
 * module's windows (`windowMarks`), from the frame's `VARIANT_WINDOWS`.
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
import type {
  VariantNavItem,
  VariantNavMessage,
  VariantWindowInfo,
} from '../frame-messages';

/** A launcher group: one of the demo's, or the kit's own views. */
export type KitGroupId = DemoNavGroupId | 'native';

/** One launcher group: its id and the entry ids in it, in order. */
export type KitModuleGroup = { id: KitGroupId; ids: string[] };

/**
 * The live modules: the frame's report, or the demo order until it comes.
 * `isLive` leaves out the kit's own views, should the frame list one.
 */
export function liveModules(
  nav: Pick<VariantNavMessage, 'items'> | undefined,
  isLive: (id: string) => boolean,
  shown: (id: string) => boolean = demoNavShown
): VariantNavItem[] {
  if (nav) return nav.items.filter((item) => isLive(item.id));
  return DEMO_NAV_ORDER.filter(shown).map((id) => ({
    id,
    href: navItemOf(id)?.href ?? `/${id}`,
  }));
}

const GROUP_OF = new Map<string, DemoNavGroupId>(
  DEMO_NAV_GROUPS.flatMap((group) => group.ids.map((id) => [id, group.id]))
);

/**
 * The launcher's groups: the live modules by the demo's groups, each in the
 * order reported (a module no group names joins "other"), then the kit's
 * own views (`native`). Empty groups are left out.
 */
export function moduleGroups(
  live: readonly VariantNavItem[],
  native: readonly string[]
): KitModuleGroup[] {
  const groups: KitModuleGroup[] = DEMO_NAV_GROUPS.map((group) => ({
    id: group.id,
    ids: [],
  }));
  for (const item of live) {
    const id = GROUP_OF.get(item.id) ?? 'other';
    groups.find((group) => group.id === id)?.ids.push(item.id);
  }
  const shown = groups.filter((group) => group.ids.length > 0);
  return native.length > 0
    ? [...shown, { id: 'native', ids: [...native] }]
    : shown;
}

/** Every entry in launcher order. */
export function orderedIds(groups: readonly KitModuleGroup[]): string[] {
  return groups.flatMap((group) => group.ids);
}

/** The 1-based number Alt+number opens, or 0 past nine or for no entry. */
export function numberOf(
  id: string,
  groups: readonly KitModuleGroup[]
): number {
  const index = orderedIds(groups).indexOf(id);
  return index >= 0 && index < 9 ? index + 1 : 0;
}

/** The entry Alt+`n` opens. */
export function idAt(
  n: number,
  groups: readonly KitModuleGroup[]
): string | undefined {
  return n >= 1 && n <= 9 ? orderedIds(groups)[n - 1] : undefined;
}

/** The entry `step` places after `id` in launcher order, wrapping around. */
export function stepId(
  id: string,
  step: 1 | -1,
  groups: readonly KitModuleGroup[]
): string | undefined {
  const all = orderedIds(groups);
  if (all.length === 0) return undefined;
  const index = all.indexOf(id);
  return all[(index + step + all.length) % all.length];
}

/** Macro's launcher of a module, by its view id. */
export function navItemOf(id: string): SidebarNextNavItem | undefined {
  return (SIDEBAR_NEXT_NAV_ITEMS as readonly SidebarNextNavItem[]).find(
    (item) => item.id === id
  );
}

/** What every kit draws for a Macro module: Macro's own name and icon. */
export type KitModuleMeta = {
  id: string;
  /** Read where it renders, so it follows the interface language. */
  label: () => string;
  macroIcon?: SidebarNextNavItem['icon'];
};

export function moduleMeta(id: string): KitModuleMeta {
  const item = navItemOf(id);
  return { id, label: () => item?.label ?? id, macroIcon: item?.icon };
}

const GROUP_LABEL: Record<DemoNavGroupId, TranslationKey | undefined> = {
  start: undefined,
  communication: 'demoVariants.kitGroupComm',
  planning: 'demoVariants.kitGroupPlan',
  work: 'demoVariants.kitGroupWork',
  customers: 'demoVariants.kitGroupCustomers',
  other: 'demoVariants.kitGroupOther',
};

/**
 * A group's heading, or none (the start group: Home alone). The kit names
 * its own views' group (`native`).
 */
export function groupLabel(
  id: KitGroupId,
  nativeLabel?: () => string
): string | undefined {
  if (id === 'native') return nativeLabel?.();
  const key = GROUP_LABEL[id];
  return key ? t(key) : undefined;
}

/** The modules a phone's tab bar may hold, in its order. */
export const PHONE_MODULE_IDS: readonly string[] = [
  'home',
  'mail',
  'channels',
  'tasks',
  'calendar',
];

/** How many modules the phone's tab bar holds beside its last button. */
export const PHONE_MODULE_COUNT = 4;

/** The phone's tab bar: the first four of its modules the frame lists. */
export function phoneModules(liveIds: readonly string[]): string[] {
  return PHONE_MODULE_IDS.filter((id) => liveIds.includes(id)).slice(
    0,
    PHONE_MODULE_COUNT
  );
}

/**
 * What a launcher entry shows of its module's windows: `front` while one is
 * the active window, `open` while one shows, `min` while all are minimized,
 * and how many there are.
 */
export type WindowMark = {
  state: 'front' | 'open' | 'min';
  count: number;
  /** Its windows, back to front. */
  panes: string[];
};

/** Each module's mark, from a floating frame's windows (back to front). */
export function windowMarks(
  windows: readonly VariantWindowInfo[]
): Record<string, WindowMark> {
  const marks: Record<string, WindowMark> = {};
  for (const win of windows) {
    const id = win.viewId ?? win.native;
    if (!id) continue;
    const mark = marks[id] ?? { state: 'min', count: 0, panes: [] };
    mark.count += 1;
    mark.panes.push(win.pane);
    if (win.active && win.state !== 'min') mark.state = 'front';
    else if (win.state !== 'min' && mark.state === 'min') mark.state = 'open';
    marks[id] = mark;
  }
  return marks;
}

/**
 * What a press on a module's launcher entry does in a floating frame:
 * `open` a new window when it has none (or with `newWindow`), `raise` its
 * window when one is open but not in front (restoring a minimized one), and
 * take the window in front `home` to the module's own route.
 */
export function launchAction(
  mark: WindowMark | undefined,
  options: { newWindow: boolean }
): 'open' | 'raise' | 'home' {
  if (options.newWindow || !mark) return 'open';
  return mark.state === 'front' ? 'home' : 'raise';
}

/**
 * The windows in most recently used order, the active one first: `mru` is
 * the order so far, panes it has not seen yet join behind it in stacking
 * order, front first, and closed panes drop out.
 */
export function recentWindows(
  mru: readonly string[],
  windows: readonly VariantWindowInfo[]
): string[] {
  const present = new Set(windows.map((win) => win.pane));
  const active = windows.find((win) => win.active)?.pane;
  const kept = mru.filter((pane) => present.has(pane) && pane !== active);
  const unseen = [...windows]
    .sort((a, b) => b.z - a.z)
    .map((win) => win.pane)
    .filter((pane) => pane !== active && !kept.includes(pane));
  return active ? [active, ...kept, ...unseen] : [...kept, ...unseen];
}
