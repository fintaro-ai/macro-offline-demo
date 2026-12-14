import { financeEnabled } from '@app/demo/finance/enabled';
import { financeNavItem } from '@app/demo/finance/nav';
import { EXTERNAL_VIEW_PATH, LIST_VIEW_PATHS } from '@app/constants/list-views';
import { DRIVE_TYPE_NAV_ITEMS } from '@app/demo/drive-types';
import { DEMO_MODE } from '@app/demo/mode';
import { demoNavShown } from '@app/demo/settings/access';
import { BRANDING_STUDIO_NAV_ITEM } from '@app/demo/studio/nav';
import { DEMO_TOOLS } from '@app/demo/tools';
import { calendarPath } from '@app/features/calendar-view/calendar-url';
import { externalViewLabel } from '@app/features/external-view/view-label';
import { t } from '@app/lib/i18n';
import type { SidebarItem } from '@components/app/app-sidebar/sidebar';
import { TOKENS } from '@core/hotkey/tokens';
import BellFillIcon from '@icon/system/fill/bell-fill.svg';
import BuildingsFillIcon from '@icon/system/fill/buildings-fill.svg';
import CalendarBlankFillIcon from '@icon/system/fill/calendar-blank-fill.svg';
import ChatsCircleFillIcon from '@icon/system/fill/chats-circle-fill.svg';
import EnvelopeFillIcon from '@icon/system/fill/envelope-fill.svg';
import FolderSimpleFillIcon from '@icon/system/fill/folder-simple-fill.svg';
import GitPullRequestFillIcon from '@icon/system/fill/git-pull-request-fill.svg';
import HouseFillIcon from '@icon/system/fill/house-fill.svg';
import LightbulbFillIcon from '@icon/system/fill/lightbulb-fill.svg';
import ListChecksFillIcon from '@icon/system/fill/list-checks-fill.svg';
import LockFillIcon from '@icon/system/fill/lock-fill.svg';
import PhoneCallFillIcon from '@icon/system/fill/phone-call-fill.svg';
import PlugFillIcon from '@icon/system/fill/plug-fill.svg';
import AgentFillIcon from '@icon/system/fill/sparkle-fill.svg';
import BellIcon from '@icon/system/regular/bell.svg';
import BuildingsIcon from '@icon/system/regular/buildings.svg';
import CalendarBlankIcon from '@icon/system/regular/calendar-blank.svg';
import CalendarCheckIcon from '@icon/system/regular/calendar-check.svg';
import ChatsCircleIcon from '@icon/system/regular/chats-circle.svg';
import EnvelopeIcon from '@icon/system/regular/envelope.svg';
import FolderSimpleIcon from '@icon/system/regular/folder-simple.svg';
import GitPullRequestIcon from '@icon/system/regular/git-pull-request.svg';
import HouseIcon from '@icon/system/regular/house.svg';
import LightbulbIcon from '@icon/system/regular/lightbulb.svg';
import ListChecksIcon from '@icon/system/regular/list-checks.svg';
import PasswordIcon from '@icon/system/regular/lock.svg';
import PhoneCallIcon from '@icon/system/regular/phone-call.svg';
import PlugIcon from '@icon/system/regular/plug.svg';
import PulseIcon from '@icon/system/regular/pulse.svg';
import SignatureIcon from '@icon/system/regular/signature.svg';
import AgentIcon from '@icon/system/regular/sparkle.svg';
import PulseFillIcon from '@phosphor-fill/pulse-fill.svg';
import type { NavIcon } from './nav-glyph';
import type { SidebarPrefs } from './use-sidebar-prefs';

/**
 * A SidebarRail nav button's definition: a `SidebarItem` plus the filled icon
 * the button switches to while its view is active. Both are required here,
 * unlike `SidebarItem['icon']` — a rail button is nothing but its glyph.
 */
export type SidebarNextNavItem = Omit<SidebarItem, 'hotkeyToken'> & {
  /** Only destinations with a registered GoTo shortcut expose a key hint. */
  hotkeyToken?: SidebarItem['hotkeyToken'];
  icon: NavIcon;
  /** Matching active variant of `icon`, shown while the view is active. */
  iconActive: NavIcon;
};

/** More-menu destinations do not require an active icon or keyboard shortcut. */
export type SidebarNextMenuItem = Omit<
  SidebarNextNavItem,
  'iconActive' | 'hotkeyToken'
>;

/**
 * SidebarRail's nav buttons, in default render order.
 *
 * Original Macro icons inherit `currentColor`, so the active button's `text-ink-muted` colours
 * the glyph.
 *
 * Every destination is an existing view id, so the `hotkeyToken`s are the ones
 * `GoToHotkeys` registers off `buildSidebarLinks` — `g h` reaches Home, `g f`
 * reaches Drive. These tokens only label the tooltips.
 */
export const SIDEBAR_NEXT_NAV_ITEMS = [
  {
    id: 'home',
    get label() {
      return t('nav.home');
    },
    href: LIST_VIEW_PATHS.home,
    icon: HouseIcon,
    iconActive: HouseFillIcon,
    hotkey: 'h',
    hotkeyToken: TOKENS.sidebar.goTo.home,
  },
  ...(financeEnabled ? [financeNavItem] : []),
  // Demo builds only: the Branding Studio (src/demo/studio).
  ...(DEMO_MODE && DEMO_TOOLS ? [BRANDING_STUDIO_NAV_ITEM] : []),
  {
    id: 'for-you',
    get label() {
      return t('nav.forYou');
    },
    href: '/for-you',
    icon: LightbulbIcon,
    iconActive: LightbulbFillIcon,
  },
  {
    id: 'notifications',
    get label() {
      return t('nav.notifications');
    },
    href: '/notifications',
    icon: BellIcon,
    iconActive: BellFillIcon,
    hotkey: 'i',
    hotkeyToken: TOKENS.sidebar.goTo.notifications,
  },
  {
    id: 'documents',
    get label() {
      return t('nav.drive');
    },
    href: LIST_VIEW_PATHS.documents,
    icon: FolderSimpleIcon,
    iconActive: FolderSimpleFillIcon,
    hotkey: 'f',
    hotkeyToken: TOKENS.sidebar.goTo.documents,
  },
  // Demo builds only: Drive's types as entries, behind the opt-in part
  // `drive-types` (src/demo/drive-types.ts).
  ...(DEMO_MODE ? DRIVE_TYPE_NAV_ITEMS : []),
  {
    id: 'mail',
    get label() {
      return t('nav.email');
    },
    href: LIST_VIEW_PATHS.mail,
    icon: EnvelopeIcon,
    iconActive: EnvelopeFillIcon,
    hotkey: 'e',
    hotkeyToken: TOKENS.sidebar.goTo.mail,
  },
  {
    id: 'channels',
    get label() {
      return t('nav.chat');
    },
    href: LIST_VIEW_PATHS.channels,
    icon: ChatsCircleIcon,
    iconActive: ChatsCircleFillIcon,
    hotkey: 'c',
    hotkeyToken: TOKENS.sidebar.goTo.channels,
  },
  {
    id: 'tasks',
    get label() {
      return t('nav.tasks');
    },
    href: LIST_VIEW_PATHS.tasks,
    icon: ListChecksIcon,
    iconActive: ListChecksFillIcon,
    hotkey: 't',
    hotkeyToken: TOKENS.sidebar.goTo.tasks,
  },
  {
    id: 'calendar',
    get label() {
      return t('nav.calendar');
    },
    href: calendarPath('timeGridWeek'),
    icon: CalendarBlankIcon,
    iconActive: CalendarBlankFillIcon,
    hotkey: 'r',
    hotkeyToken: TOKENS.sidebar.goTo.calendar,
  },
  {
    id: 'passwords',
    get label() {
      return t('passwords.title');
    },
    href: '/passwords',
    icon: PasswordIcon,
    iconActive: LockFillIcon,
  },
  {
    id: 'agents',
    get label() {
      return t('nav.agents');
    },
    href: LIST_VIEW_PATHS.agents,
    icon: AgentIcon,
    iconActive: AgentFillIcon,
    hotkey: 'a',
    hotkeyToken: TOKENS.sidebar.goTo.agents,
  },
  {
    id: 'companies',
    get label() {
      return t('nav.customers');
    },
    href: LIST_VIEW_PATHS.companies,
    icon: BuildingsIcon,
    iconActive: BuildingsFillIcon,
    hotkey: 'o',
    hotkeyToken: TOKENS.sidebar.goTo.companies,
  },
  {
    id: 'contracts',
    get label() {
      return t('nav.contracts');
    },
    href: '/contracts',
    icon: SignatureIcon,
    iconActive: SignatureIcon,
  },
  {
    id: 'calls',
    get label() {
      return t('nav.calls');
    },
    href: LIST_VIEW_PATHS.calls,
    icon: PhoneCallIcon,
    iconActive: PhoneCallFillIcon,
    hotkey: 'l',
    hotkeyToken: TOKENS.sidebar.goTo.calls,
  },
  {
    id: 'reviews',
    get label() {
      return t('nav.reviews');
    },
    href: '/reviews',
    icon: GitPullRequestIcon,
    iconActive: GitPullRequestFillIcon,
    hotkey: 'v',
    hotkeyToken: TOKENS.sidebar.goTo.reviews,
  },
  {
    id: 'activity',
    get label() {
      return t('nav.activity');
    },
    href: '/activity',
    icon: PulseIcon,
    iconActive: PulseFillIcon,
    hotkey: 'y',
    hotkeyToken: TOKENS.sidebar.goTo.activity,
  },
  {
    id: 'booking-links',
    get label() {
      return t('nav.scheduling');
    },
    href: '/scheduling',
    icon: CalendarCheckIcon,
    iconActive: CalendarCheckIcon,
  },
  {
    id: 'external',
    get label() {
      return externalViewLabel();
    },
    href: EXTERNAL_VIEW_PATH,
    icon: PlugIcon,
    iconActive: PlugFillIcon,
    hotkey: 'x',
    hotkeyToken: TOKENS.sidebar.goTo.external,
  },
] satisfies SidebarNextNavItem[];

/** Availability gates for sidebar destinations. */
export type NavItemGates = {
  showNotifications: boolean;
  showForYou: boolean;
  showCustomers: boolean;
  showCalls: boolean;
  showReviews: boolean;
  showActivity: boolean;
  showExternal: boolean;
  showPasswords: boolean;
  showContracts: boolean;
  /**
   * Demo builds: the HTML artifacts the person added as tabs of their own
   * (`src/demo/sidebar-tabs`). Absent everywhere else, so the catalog stays
   * as it is.
   */
  custom?: readonly SidebarNextNavItem[];
  /** User preferences for which items are shown and in what order. */
  prefs: SidebarPrefs;
};

/** Whether a feature-gated item is available for this account. */
export const isNavItemAvailable = (
  item: SidebarNextNavItem,
  gates: NavItemGates
): boolean => {
  // Demo builds: an area the presenter hid (src/demo/settings).
  if (DEMO_MODE && !demoNavShown(item.id)) return false;
  if (item.id === 'notifications') return gates.showNotifications;
  if (item.id === 'for-you') return gates.showForYou;
  if (item.id === 'companies') return gates.showCustomers;
  if (item.id === 'calls') return gates.showCalls;
  if (item.id === 'reviews') return gates.showReviews;
  if (item.id === 'activity') return gates.showActivity;
  if (item.id === 'passwords') return gates.showPasswords;
  if (item.id === 'contracts') return gates.showContracts;
  if (item.id === 'external') return gates.showExternal;
  return true;
};

/**
 * Passwords joined the rail after people saved custom orders. A saved order
 * without it places it right after Calendar, its default slot, instead of last;
 * every other id keeps the user's order.
 */
const withPasswords = (order: readonly string[]): readonly string[] => {
  if (order.includes('passwords')) return order;
  const calendar = order.indexOf('calendar');
  if (calendar === -1) return order;
  return [
    ...order.slice(0, calendar + 1),
    'passwords',
    ...order.slice(calendar + 1),
  ];
};

/**
 * Demo builds: a saved order without the drive type entries (src/demo)
 * places them right after Drive instead of last.
 */
const withDriveTypes = (order: readonly string[]): readonly string[] => {
  if (!DEMO_MODE) return order;
  const drive = order.indexOf('documents');
  const missing = DRIVE_TYPE_NAV_ITEMS.map((item) => item.id).filter(
    (id) => !order.includes(id)
  );
  if (drive === -1 || missing.length === 0) return order;
  return [...order.slice(0, drive + 1), ...missing, ...order.slice(drive + 1)];
};

/**
 * Apply the user's custom order. Home stays first. Ids absent from `order`
 * keep their relative catalog position after ordered ones.
 */
export const orderNavItems = (
  items: SidebarNextNavItem[],
  order: readonly string[]
): SidebarNextNavItem[] => {
  if (order.length === 0) return items;

  const byId = new Map(items.map((item) => [item.id, item]));
  const used = new Set<string>();
  const result: SidebarNextNavItem[] = [];

  const home = byId.get('home');
  if (home) {
    result.push(home);
    used.add('home');
  }

  // For you sits under Home until the person gives it a place of its own.
  const forYou = byId.get('for-you');
  if (forYou && !order.includes('for-you')) {
    result.push(forYou);
    used.add('for-you');
  }

  for (const id of withDriveTypes(withPasswords(order))) {
    if (id === 'home' || used.has(id)) continue;
    const item = byId.get(id);
    if (item) {
      result.push(item);
      used.add(id);
    }
  }

  for (const item of items) {
    if (!used.has(item.id)) result.push(item);
  }

  return result;
};

/**
 * Available items in customize-menu order — includes both shown and hidden.
 * Home is always first.
 */
export const customizableNavItems = (
  gates: NavItemGates
): SidebarNextNavItem[] =>
  orderNavItems(
    [
      ...SIDEBAR_NEXT_NAV_ITEMS.filter((item) =>
        isNavItemAvailable(item, gates)
      ),
      // Added tabs follow the catalog until the person orders them.
      ...(gates.custom ?? []),
    ],
    gates.prefs.order
  );

/** Hidden rail items, available for quick open in the More menu. */
export const moreMenuItems = (gates: NavItemGates): SidebarNextMenuItem[] =>
  customizableNavItems(gates).filter(
    (item) => item.id !== 'home' && gates.prefs.hidden.has(item.id)
  );

/**
 * The nav buttons currently on the outer rail.
 *
 * Gates are passed in rather than read here: they are PostHog-backed, and
 * `isFeatureEnabled` does not track them, so a flag that resolves after mount
 * would never reach the rendered list. Callers subscribe with `useFeatureFlag`.
 */
export const visibleNavItems = (gates: NavItemGates): SidebarNextNavItem[] =>
  customizableNavItems(gates).filter(
    (item) => item.id === 'home' || !gates.prefs.hidden.has(item.id)
  );
