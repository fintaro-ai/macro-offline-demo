import { DEMO_MODE } from '@app/demo/mode';
import { t } from '@app/lib/i18n';

/**
 * The name of the External view (linked messengers such as WhatsApp) in the
 * sidebar, rail, phone dock, split header and the view itself. The demo calls
 * it Messengers; Macro keeps "External".
 */
export const externalViewLabel = (): string =>
  DEMO_MODE ? t('nav.messengers') : t('nav.external');
