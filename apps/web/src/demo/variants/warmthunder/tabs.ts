/**
 * Warmthunder's launcher entries ("tabs"): the shared launcher's modules
 * and groups (`../kit/launcher.ts`), then the kit's native views, and how
 * Warmthunder draws each: Macro's own name and icon on Warmthunder's
 * colour, with a mood line. The names below keep the tab layout's words;
 * the window desktop uses the same functions.
 */
import { t } from '@app/lib/i18n';
import type { SidebarNextNavItem } from '@components/app/sidebar-next/nav-items';
import { demoNavShown } from '../../settings/access';
import type { VariantNavItem, VariantNavMessage } from '../frame-messages';
import {
  idAt,
  type KitGroupId,
  type KitModuleGroup,
  groupLabel as kitGroupLabel,
  liveModules,
  moduleGroups,
  moduleMeta,
  numberOf,
  orderedIds,
  PHONE_MODULE_COUNT,
  PHONE_MODULE_IDS,
  phoneModules,
  stepId,
} from '../kit/launcher';
import {
  isLive,
  liveStyle,
  NATIVE_TABS,
  nativeTab,
  type WtTabKind,
} from './catalog';
import type { IconName } from './icons';

export { isLive };

export type WtGroupId = KitGroupId;

/** One rail group: its id and the tab ids in it, in order. */
export type WtTabGroup = KitModuleGroup;

/** The live modules: the frame's report, or the demo order until it comes. */
export function liveTabs(
  nav: Pick<VariantNavMessage, 'items'> | undefined,
  shown: (id: string) => boolean = demoNavShown
): VariantNavItem[] {
  return liveModules(nav, isLive, shown);
}

/**
 * The rail's groups: the live tabs by the demo's groups, each in the order
 * reported (a module no group names joins "other"), then the native views.
 * Empty groups are left out.
 */
export function tabGroups(
  live: readonly VariantNavItem[],
  hidden: readonly string[] = [],
  withConfig = true
): WtTabGroup[] {
  return moduleGroups(
    live,
    NATIVE_TABS.map((tab) => tab.id).filter(
      (id) => isShown(id, hidden) && (withConfig || id !== ALWAYS_SHOWN_TAB)
    )
  );
}

/** The configurator itself is a tab that cannot be switched off. */
export const ALWAYS_SHOWN_TAB = 'config';

/** Whether the configurator leaves a tab on. */
export function isShown(id: string, hidden: readonly string[]): boolean {
  return id === ALWAYS_SHOWN_TAB || !hidden.includes(id);
}

/** The live modules the configurator leaves on, in the order given. */
export function withoutHidden(
  live: readonly VariantNavItem[],
  hidden: readonly string[]
): VariantNavItem[] {
  return live.filter((item) => isShown(item.id, hidden));
}

/** Every tab in rail order. */
export const orderedTabs = orderedIds;
/** The 1-based number Alt+number opens, or 0 past nine or for no tab. */
export const tabNumber = numberOf;
/** The tab Alt+`n` opens. */
export const tabAt = idAt;
/** The tab `step` places after `id` in rail order, wrapping around. */
export const stepTab = stepId;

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

/** A group's heading, or none (the start group: Home alone). */
export function groupLabel(id: WtGroupId): string | undefined {
  return kitGroupLabel(id, () => t('demoVariants.wtGroupNative'));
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
  const module = moduleMeta(id);
  const style = liveStyle(id);
  return {
    id,
    kind: 'live',
    label: module.label,
    mood: () => (style.moodKey ? t(style.moodKey) : undefined),
    color: style.color,
    macroIcon: module.macroIcon,
    icon: module.macroIcon ? undefined : 'window',
  };
}

/** The modules a phone's tab bar may hold, in its order. */
export const PHONE_TAB_IDS = PHONE_MODULE_IDS;
/** How many tabs the phone's tab bar holds beside More. */
export const PHONE_TAB_COUNT = PHONE_MODULE_COUNT;
/** The phone's tab bar: the first four of its modules the frame lists. */
export const phoneTabs = phoneModules;
