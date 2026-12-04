import { t } from '@app/lib/i18n';
import { match } from 'ts-pattern';

export type BookingValueUnitId =
  | 'minutes'
  | 'hours'
  | 'days'
  | 'weeks'
  | 'bookings';

export type BookingValueUnit = {
  id: BookingValueUnitId;
  /** The unit's name in the interface language. */
  readonly label: string;
  factor: number;
  /** Units without decimal places use whole amounts. */
  decimalPlaces?: number;
};

function unitLabel(id: BookingValueUnitId): string {
  return match(id)
    .with('minutes', () => t('scheduling.unitMinutes'))
    .with('hours', () => t('scheduling.unitHours'))
    .with('days', () => t('scheduling.unitDays'))
    .with('weeks', () => t('scheduling.unitWeeks'))
    .with('bookings', () => t('scheduling.unitBookings'))
    .exhaustive();
}

function bookingUnit(
  id: BookingValueUnitId,
  factor: number,
  decimalPlaces?: number
): BookingValueUnit {
  return {
    id,
    get label() {
      return unitLabel(id);
    },
    factor,
    ...(decimalPlaces === undefined ? {} : { decimalPlaces }),
  };
}

export const MINUTE_UNITS: readonly BookingValueUnit[] = [
  bookingUnit('minutes', 1),
  bookingUnit('hours', 60, 2),
];
export const NOTICE_UNITS: readonly BookingValueUnit[] = [
  ...MINUTE_UNITS,
  bookingUnit('days', 1440),
];
export const BOOKING_COUNT_UNITS: readonly BookingValueUnit[] = [
  bookingUnit('bookings', 1),
];
export const DAY_UNITS: readonly BookingValueUnit[] = [
  bookingUnit('days', 1),
  bookingUnit('weeks', 7),
];

/** `count` of `unit` in words, such as "30 minutes". */
export function bookingUnitAmount(
  unit: BookingValueUnit,
  count: number
): string {
  return match(unit.id)
    .with('minutes', () => t('scheduling.amountMinutes', { count }))
    .with('hours', () => t('scheduling.amountHours', { count }))
    .with('days', () => t('scheduling.amountDays', { count }))
    .with('weeks', () => t('scheduling.amountWeeks', { count }))
    .with('bookings', () => t('scheduling.amountBookings', { count }))
    .exhaustive();
}

/** The unit's short name beside an amount of `count`, such as "min". */
export function bookingUnitShort(
  unit: BookingValueUnit,
  count: number
): string {
  return match(unit.id)
    .with('minutes', () => t('scheduling.shortMinutes', { count }))
    .with('hours', () => t('scheduling.shortHours', { count }))
    .with('days', () => t('scheduling.shortDays', { count }))
    .with('weeks', () => t('scheduling.shortWeeks', { count }))
    .with('bookings', () => t('scheduling.shortBookings', { count }))
    .exhaustive();
}

/** Upgrade at thresholds only when the unit can preserve the stored amount. */
export function automaticBookingUnit(
  value: number,
  units: readonly BookingValueUnit[]
): BookingValueUnit {
  if (!units.length)
    throw new Error('Booking value controls require at least one unit');
  return (
    [...units]
      .reverse()
      .find(
        (unit) =>
          Number.isFinite(value) &&
          value >= unit.factor &&
          ((unit.decimalPlaces ?? 0) > 0 ||
            Number.isInteger(value / unit.factor))
      ) ?? units[0]
  );
}

export function displayBookingValue(
  value: number,
  unit: BookingValueUnit
): number | '' {
  return Number.isFinite(value)
    ? Number((value / unit.factor).toFixed(unit.decimalPlaces ?? 0))
    : '';
}

/** Round to unit precision, then store whole minutes or days. */
export function storedBookingValue(
  value: number,
  unit: BookingValueUnit
): number {
  const scale = 10 ** (unit.decimalPlaces ?? 0);
  return Math.round((Math.round(value * scale) / scale) * unit.factor);
}

/** Fractional bounds round outward; whole-unit ranges round inward. */
export function bookingValueBounds(
  min: number,
  max: number,
  unit: BookingValueUnit
): { min: number; max: number } {
  const scale = 10 ** (unit.decimalPlaces ?? 0);
  return (unit.decimalPlaces ?? 0) > 0
    ? {
        min: Math.floor((min / unit.factor) * scale) / scale,
        max: Math.ceil((max / unit.factor) * scale) / scale,
      }
    : {
        min: Math.ceil(min / unit.factor),
        max: Math.floor(max / unit.factor),
      };
}

/** Convert within field limits using the chosen unit's precision. */
export function convertBookingValue(
  value: number,
  unit: BookingValueUnit,
  min: number,
  max: number
): number {
  const bounds = bookingValueBounds(min, max, unit);
  if (bounds.min > bounds.max)
    throw new Error('Booking unit has no value within the field limits');
  const amount = Math.min(
    bounds.max,
    Math.max(bounds.min, value / unit.factor)
  );
  return Math.min(max, Math.max(min, storedBookingValue(amount, unit)));
}

export function describeBookingValue(
  value: number,
  units: readonly BookingValueUnit[]
): string {
  const unit = automaticBookingUnit(value, units);
  const amount = displayBookingValue(value, unit);
  return amount === '' ? '' : bookingUnitAmount(unit, amount);
}
