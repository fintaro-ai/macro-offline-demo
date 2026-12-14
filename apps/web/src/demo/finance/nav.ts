import { interfaceLanguage } from '@app/lib/i18n';
import ReceiptFill from '@phosphor-fill/receipt-fill.svg';
import Receipt from '@phosphor/receipt.svg';

export const financeNavItem = {
  id: 'finance' as const,
  get label() {
    return interfaceLanguage() === 'de' ? 'Finanzen' : 'Finance';
  },
  href: '/finance',
  icon: Receipt,
  iconActive: ReceiptFill,
};
