/**
 * Noor fills the price table cell by cell: the header, the five positions
 * with their sums as formulas, then subtotal, discount, net, sales tax and
 * gross, and last the number formats, header and total styling and the
 * column widths. The cells land as whole values (`put`) so every written
 * cell flashes in her colour.
 */
import type { SpreadsheetCellStyle } from '@macro-inc/spreadsheet/spreadsheet-document';
import type { PlanStep } from '../../types';
import {
  HEADER_STYLE,
  label,
  paint,
  pause,
  put,
  status,
  TOTAL_STYLE,
  widths,
} from '../sheet/plan';
import {
  DISCOUNT_RATE,
  PRICE_LINES,
  percent,
  text,
  VAT_RATE,
} from './offer-data';

/** The row of the header, the first position and what comes below them. */
export const PRICE_ROWS = {
  header: 1,
  first: 2,
  last: 1 + PRICE_LINES.length,
  subtotal: 2 + PRICE_LINES.length,
  discount: 3 + PRICE_LINES.length,
  net: 4 + PRICE_LINES.length,
  vat: 5 + PRICE_LINES.length,
  gross: 6 + PRICE_LINES.length,
} as const;

const PRICE_STYLE: SpreadsheetCellStyle = {
  format: 'number',
  decimals: 2,
};

/** The formulas of the sums, by cell, for the plan and the test that reads it. */
export function priceFormulas(): Record<string, string> {
  const rows = PRICE_ROWS;
  const formulas: Record<string, string> = {};
  for (let row = rows.first; row <= rows.last; row += 1) {
    formulas[`E${row}`] = `=B${row}*D${row}`;
  }
  formulas[`E${rows.subtotal}`] = `=SUM(E${rows.first}:E${rows.last})`;
  formulas[`E${rows.discount}`] = `=E${rows.subtotal}*${DISCOUNT_RATE}`;
  formulas[`E${rows.net}`] = `=E${rows.subtotal}-E${rows.discount}`;
  formulas[`E${rows.vat}`] = `=E${rows.net}*${VAT_RATE}`;
  formulas[`E${rows.gross}`] = `=E${rows.net}+E${rows.vat}`;
  return formulas;
}

export function pricesSteps(): PlanStep[] {
  const rows = PRICE_ROWS;
  const formulas = priceFormulas();
  const plan: PlanStep[] = [
    status('liest die Leistungspositionen', 'reads the service items'),
    pause(1600),
    status('legt die Spalten an', 'sets up the columns'),
    ...label('A1', text('Position', 'Item')),
    ...label('B1', text('Menge', 'Quantity')),
    ...label('C1', text('Einheit', 'Unit')),
    ...label('D1', text('Einzelpreis (€)', 'Unit price (€)')),
    ...label('E1', text('Summe (€)', 'Total (€)')),
    status('trägt die Positionen ein', 'enters the items'),
  ];
  PRICE_LINES.forEach((line, index) => {
    const row = rows.first + index;
    plan.push(
      ...label(`A${row}`, line.name),
      ...put(`B${row}`, line.quantity),
      ...label(`C${row}`, line.unit),
      ...put(`D${row}`, line.price),
      ...put(`E${row}`, formulas[`E${row}`] ?? '')
    );
  });
  plan.push(
    status('rechnet die Summen', 'works out the sums'),
    ...label(`A${rows.subtotal}`, text('Zwischensumme', 'Subtotal')),
    ...put(`E${rows.subtotal}`, formulas[`E${rows.subtotal}`] ?? ''),
    ...label(
      `A${rows.discount}`,
      text(
        `Rabatt ${percent(DISCOUNT_RATE, 'de')}`,
        `Discount ${percent(DISCOUNT_RATE, 'en')}`
      )
    ),
    ...put(`E${rows.discount}`, formulas[`E${rows.discount}`] ?? ''),
    ...label(`A${rows.net}`, text('Netto', 'Net')),
    ...put(`E${rows.net}`, formulas[`E${rows.net}`] ?? ''),
    ...label(
      `A${rows.vat}`,
      text(
        `Umsatzsteuer ${percent(VAT_RATE, 'de')}`,
        `Sales tax ${percent(VAT_RATE, 'en')}`
      )
    ),
    ...put(`E${rows.vat}`, formulas[`E${rows.vat}`] ?? ''),
    ...label(`A${rows.gross}`, text('Brutto', 'Gross')),
    ...put(`E${rows.gross}`, formulas[`E${rows.gross}`] ?? ''),
    pause(500),
    status('formatiert die Tabelle', 'formats the table'),
    ...paint(`D${rows.first}:E${rows.gross}`, PRICE_STYLE),
    ...paint(`A${rows.header}:E${rows.header}`, HEADER_STYLE),
    ...paint(`A${rows.net}:E${rows.net}`, TOTAL_STYLE),
    ...paint(`A${rows.gross}:E${rows.gross}`, TOTAL_STYLE),
    ...widths({ A: 200, B: 80, C: 80, D: 120, E: 120 }),
    pause(1200),
    status('prüft die Summen', 'checks the sums'),
    pause(2200)
  );
  return plan;
}
