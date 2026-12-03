import { homeDateLabel } from '@app/features/home/queries/home-date-label';
import { t } from '@app/lib/i18n';
import { match } from 'ts-pattern';

/**
 * A date section's name in the interface language, by its stable key: the
 * server's date groups here, the client's relative sections through Home's.
 * A key neither knows keeps the label it came with.
 */
export const dateGroupLabel = (key: string, fallback: string) =>
  match(key)
    .with('this_week', () => t('dateGroups.thisWeek'))
    .with('last_week', () => t('dateGroups.lastWeek'))
    .with('this_month', () => t('dateGroups.thisMonth'))
    .with('last_month', () => t('dateGroups.lastMonth'))
    .otherwise(() => homeDateLabel(key, fallback));
