import { interfaceLanguage, t } from '@app/lib/i18n';
import { formatCompactRelativeTimestamp } from '@entity/utils/timestamp';
import { match } from 'ts-pattern';

/**
 * How long ago a row happened, as short as it reads: `5m`, `17h` and `2y` in
 * English, "5 Min.", "17 Std." and "2 Jahre" in German.
 */
export function compactAge(occurredAt: string): string {
  const age = formatCompactRelativeTimestamp(occurredAt);
  if (interfaceLanguage() === 'en') return age;
  if (age === 'now') return t('activity.ageNow');
  const [, digits, unit] = /^(\d+)(mo|[mhdwy])$/.exec(age) ?? [];
  const count = Number(digits);
  return match(unit)
    .with('m', () => t('activity.ageMinutes', { count }))
    .with('h', () => t('activity.ageHours', { count }))
    .with('d', () => t('activity.ageDays', { count }))
    .with('w', () => t('activity.ageWeeks', { count }))
    .with('mo', () => t('activity.ageMonths', { count }))
    .with('y', () => t('activity.ageYears', { count }))
    .otherwise(() => age);
}
