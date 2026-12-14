import { t } from '@app/lib/i18n';
import Receipt from '@phosphor/receipt.svg';
import ReceiptFill from '@phosphor-fill/receipt-fill.svg';

export const financeNavItem = {
  id: 'finance' as const,
  get label() {
    return t('demoFinance.nav');
  },
  href: '/finance',
  icon: Receipt,
  iconActive: ReceiptFill,
};
