import { t } from '@app/lib/i18n';
import type { BrandKit } from '../../../engine/types';

export type LogoSlot = keyof BrandKit['logos'];

export const LOGO_SLOTS: readonly LogoSlot[] = [
  'icon',
  'wordmark',
  'mono',
  'inverted',
  'favicon',
  'appIcon192',
  'appIcon512',
];

export function logoSlotLabel(slot: LogoSlot): string {
  const labels: Record<LogoSlot, () => string> = {
    icon: () => t('brandingStudio.logoSlotIcon'),
    wordmark: () => t('brandingStudio.logoSlotWordmark'),
    mono: () => t('brandingStudio.logoSlotMono'),
    inverted: () => t('brandingStudio.logoSlotInverted'),
    favicon: () => t('brandingStudio.logoSlotFavicon'),
    appIcon192: () => t('brandingStudio.logoSlotAppIcon192'),
    appIcon512: () => t('brandingStudio.logoSlotAppIcon512'),
  };
  return labels[slot]();
}
