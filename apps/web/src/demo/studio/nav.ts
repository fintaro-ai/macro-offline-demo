// The Branding Studio's sidebar rail entry, added in demo builds only
// (`components/app/sidebar-next/nav-items.ts`).
import { t } from '@app/lib/i18n';
import type { SidebarNextNavItem } from '@components/app/sidebar-next/nav-items';
import PaletteIcon from '@icon/system/regular/palette.svg';
import PaletteFillIcon from '@phosphor-fill/palette-fill.svg';
import { BRANDING_STUDIO_PATH, BRANDING_STUDIO_VIEW_ID } from './ui/route-path';

export const BRANDING_STUDIO_NAV_ITEM: SidebarNextNavItem = {
  id: BRANDING_STUDIO_VIEW_ID,
  get label() {
    return t('brandingStudio.title');
  },
  href: `/${BRANDING_STUDIO_PATH}`,
  icon: PaletteIcon,
  iconActive: PaletteFillIcon,
};
