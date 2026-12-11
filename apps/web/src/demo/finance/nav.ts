import type { SidebarNextNavItem } from '@components/app/sidebar-next/nav-items';
import WalletIcon from '@phosphor/wallet.svg';
import WalletFillIcon from '@phosphor-fill/wallet-fill.svg';

export const FINANCE_NAV_ITEM = {
  id: 'finance',
  label: 'Finanzen',
  href: '/finance',
  icon: WalletIcon,
  iconActive: WalletFillIcon,
} as const satisfies SidebarNextNavItem;
