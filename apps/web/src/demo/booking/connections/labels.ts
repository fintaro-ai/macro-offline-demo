import { t } from '@app/lib/i18n';
import type { DemoProvider } from './accounts';

/** The provider's name, never its logo: the demo copies no provider marks. */
export function providerName(provider: DemoProvider): string {
  return provider === 'GMAIL'
    ? t('bookingDemo.providerGoogle')
    : t('bookingDemo.providerOutlook');
}
