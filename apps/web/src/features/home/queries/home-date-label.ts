import { t } from '@app/lib/i18n';
import { match } from 'ts-pattern';

export const homeDateLabel = (key: string, fallback: string) =>
  match(key)
    .with('last-few-minutes', () => t('notificationsInbox.dateLastFewMinutes'))
    .with('last-hour', () => t('notificationsInbox.dateLastHour'))
    .with('this-evening', () => t('notificationsInbox.dateThisEvening'))
    .with('this-afternoon', () => t('notificationsInbox.dateThisAfternoon'))
    .with('this-morning', () => t('notificationsInbox.dateThisMorning'))
    .with('earlier-today', () => t('notificationsInbox.dateEarlierToday'))
    .with('today', () => t('suggestions.today'))
    .with('yesterday', () => t('notificationsInbox.dateYesterday'))
    .with('last-7-days', () => t('notificationsInbox.dateLast7Days'))
    .with('earlier-this-month', () =>
      t('notificationsInbox.dateEarlierThisMonth')
    )
    .with('last-month', () => t('notificationsInbox.dateLastMonth'))
    .with('older', () => t('notificationsInbox.dateOlder'))
    // A section Home adds later keeps its own name until it's translated here.
    .otherwise(() => fallback);
