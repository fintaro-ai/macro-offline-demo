/**
 * The figures of the "Angebot Donautal" project, written once. The note, the
 * price table, the cover mail, the dashboard and the task list of the agent
 * team all quote these numbers, so five agents working at the same time still
 * tell one story (a test checks that every file shows the same totals).
 *
 * Donautal is a made-up customer: no real company, person or address.
 */
import type { LiveLocale, LiveText } from '../../types';

/** A text in both languages. */
export function text(de: string, en: string): LiveText {
  return { de, en };
}

export type PriceLine = {
  /** What the position is called in the table. */
  name: LiveText;
  quantity: number;
  unit: LiveText;
  /** Euro per unit, net. */
  price: number;
};

/** The five positions of the offer. */
export const PRICE_LINES: readonly PriceLine[] = [
  {
    name: text('Analyse und Konzept', 'Analysis and concept'),
    quantity: 40,
    unit: text('Std.', 'hrs'),
    price: 120,
  },
  {
    name: text('Portal-Entwicklung', 'Portal development'),
    quantity: 160,
    unit: text('Std.', 'hrs'),
    price: 110,
  },
  {
    name: text('Schnittstellen', 'Interfaces'),
    quantity: 60,
    unit: text('Std.', 'hrs'),
    price: 115,
  },
  {
    name: text('Schulung', 'Training'),
    quantity: 16,
    unit: text('Std.', 'hrs'),
    price: 95,
  },
  {
    name: text('Betrieb und Support', 'Operations and support'),
    quantity: 12,
    unit: text('Monate', 'months'),
    price: 480,
  },
];

/** The discount on the whole offer, and the sales tax. */
export const DISCOUNT_RATE = 0.05;
export const VAT_RATE = 0.19;

/** The weeks from the order to the start of operation. */
export const PROJECT_WEEKS = 13;
/** How long the prices hold, in days. */
export const OFFER_VALID_DAYS = 30;

const cents = (value: number): number => Math.round(value * 100) / 100;

export type OfferTotals = {
  subtotal: number;
  discount: number;
  net: number;
  vat: number;
  gross: number;
};

/** The sums the sheet's formulas work out. */
export function offerTotals(
  lines: readonly PriceLine[] = PRICE_LINES
): OfferTotals {
  const subtotal = cents(
    lines.reduce((sum, line) => sum + line.quantity * line.price, 0)
  );
  const discount = cents(subtotal * DISCOUNT_RATE);
  const net = cents(subtotal - discount);
  const vat = cents(net * VAT_RATE);
  return { subtotal, discount, net, vat, gross: cents(net + vat) };
}

/** What one position costs. */
export function lineTotal(line: PriceLine): number {
  return cents(line.quantity * line.price);
}

const SEPARATORS: Record<LiveLocale, { group: string; decimal: string }> = {
  de: { group: '.', decimal: ',' },
  en: { group: ',', decimal: '.' },
};

/**
 * An amount as a person of that language writes it: `34.751 €` in German,
 * `€34,751` in English. Whole euros have no cents unless `withCents`. Written
 * by hand, so the text never depends on the runtime's number data.
 */
export function euro(
  amount: number,
  locale: LiveLocale,
  withCents = false
): string {
  const { group, decimal } = SEPARATORS[locale];
  const fixed = Math.abs(amount).toFixed(withCents ? 2 : 0);
  const [whole = '0', fraction] = fixed.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  const body = fraction ? `${grouped}${decimal}${fraction}` : grouped;
  const sign = amount < 0 ? '-' : '';
  return locale === 'de' ? `${sign}${body} €` : `${sign}€${body}`;
}

/** An amount in both languages. */
export function euros(amount: number, withCents = false): LiveText {
  return text(euro(amount, 'de', withCents), euro(amount, 'en', withCents));
}

/** The plain number of a figure, with no currency sign. */
export function figure(amount: number, locale: LiveLocale): string {
  return euro(amount, locale, !Number.isInteger(amount))
    .replace('€', '')
    .trim();
}

/** The customer's role mailbox: a reserved `.example` address, the only contact data in the scene. */
export const CUSTOMER_MAIL = 'einkauf@donautal.example';
export const CUSTOMER_NAME = 'Donautal';

/** A percentage written the way the language does: `5 %` and `5%`. */
export function percent(rate: number, locale: LiveLocale): string {
  const value = Math.round(rate * 100);
  return locale === 'de' ? `${value} %` : `${value}%`;
}
