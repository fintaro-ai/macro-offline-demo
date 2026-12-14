/**
 * The icon of each module card (`module-section.tsx`): a part with a place
 * in the navigation wears that entry's own icon (`nav-items.ts`, the drive
 * type entries and the Branding Studio's), the rest one of Macro's icons that
 * says what the part is.
 */

import type { NavIcon } from '@components/app/sidebar-next/nav-glyph';
import {
  SIDEBAR_NEXT_NAV_ITEMS,
  type SidebarNextNavItem,
} from '@components/app/sidebar-next/nav-items';
import AppWindowIcon from '@icon/system/regular/app-window.svg';
import BracketsCurlyIcon from '@icon/system/regular/brackets-curly.svg';
import CalendarCheckIcon from '@icon/system/regular/calendar-check.svg';
import ClockCounterClockwiseIcon from '@icon/system/regular/clock-counter-clockwise.svg';
import ComposeIcon from '@icon/system/regular/compose.svg';
import CpuIcon from '@icon/system/regular/cpu.svg';
import CreditCardIcon from '@icon/system/regular/credit-card.svg';
import CursorIcon from '@icon/system/regular/cursor.svg';
import DownloadSimpleIcon from '@icon/system/regular/download-simple.svg';
import FilmStripIcon from '@icon/system/regular/film-strip.svg';
import FunnelIcon from '@icon/system/regular/funnel.svg';
import LayoutIcon from '@icon/system/regular/layout.svg';
import LightningIcon from '@icon/system/regular/lightning.svg';
import MicrophoneIcon from '@icon/system/regular/microphone.svg';
import NavigationArrowIcon from '@icon/system/regular/navigation-arrow.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import PlugIcon from '@icon/system/regular/plug.svg';
import PlugsConnectedIcon from '@icon/system/regular/plugs-connected.svg';
import RepeatIcon from '@icon/system/regular/repeat.svg';
import RobotIcon from '@icon/system/regular/robot.svg';
import SparkleIcon from '@icon/system/regular/sparkle.svg';
import SquaresFourIcon from '@icon/system/regular/squares-four.svg';
import StarIcon from '@icon/system/regular/star.svg';
import TrayArrowDownIcon from '@icon/system/regular/tray-arrow-down.svg';
import UserPlusIcon from '@icon/system/regular/user-plus.svg';
import { DRIVE_TYPE_NAV_ITEMS } from '../drive-types';
import type { DemoPart } from '../settings/parts';
import { BRANDING_STUDIO_NAV_ITEM } from '../studio/nav';

/** Parts whose navigation entry is not the one they are about. */
const OWN_ICONS: Readonly<Record<string, NavIcon>> = {
  'connect-tools': PlugsConnectedIcon,
  'invite-team': UserPlusIcon,
  'tutorial-videos': FilmStripIcon,
  'view-tours': NavigationArrowIcon,
  'setup-prompts': LightningIcon,
  'download-app': DownloadSimpleIcon,
  billing: CreditCardIcon,
  'drive-types': FunnelIcon,
  routines: RepeatIcon,
  favorites: StarIcon,
  recents: ClockCounterClockwiseIcon,
  'home-composer': ComposeIcon,
  'model-picker': CpuIcon,
  'voice-input': MicrophoneIcon,
  'ai-entries': SparkleIcon,
  'integrations-settings': PlugIcon,
  'import-cards': TrayArrowDownIcon,
  'demo-agent': RobotIcon,
  'demo-booking-simulator': CalendarCheckIcon,
  'demo-variants': LayoutIcon,
  'demo-webmcp': BracketsCurlyIcon,
  'demo-simulation': PlayIcon,
  'demo-start-dialog': AppWindowIcon,
  'demo-launcher': CursorIcon,
};

const NAV_ITEMS: readonly Pick<SidebarNextNavItem, 'id' | 'icon'>[] = [
  ...SIDEBAR_NEXT_NAV_ITEMS,
  ...DRIVE_TYPE_NAV_ITEMS,
  BRANDING_STUDIO_NAV_ITEM,
];

/** The part's icon: its own, else its first navigation entry's, else a tile. */
export function moduleIcon(part: DemoPart): NavIcon {
  const own = OWN_ICONS[part.id];
  if (own) return own;
  for (const navId of part.apply.nav ?? []) {
    const item = NAV_ITEMS.find((entry) => entry.id === navId);
    if (item) return item.icon;
  }
  return SquaresFourIcon;
}
