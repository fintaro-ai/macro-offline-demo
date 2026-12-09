/**
 * One agent builds a revenue table cell by cell in the real spreadsheet: a
 * header it types, four product lines with a number per quarter, row and
 * column totals as formulas, each product's share of the whole, then the
 * number formats, the header style and the column widths. The workbook is a
 * new file in Drive; every run starts from its empty sheet.
 */

import { ids } from '../../../store/ids';
import { registerSheetSeed } from '../../adapters/sheet-seeds';
import { registerLiveScene } from '../../registry';
import type { LiveScene, PlanStep } from '../../types';
import {
  HEADER_STYLE,
  label,
  MONEY_STYLE,
  PERCENT_STYLE,
  paint,
  pause,
  put,
  status,
  TOTAL_STYLE,
  text,
  widths,
} from './plan';

const FILE_ID = ids.uuid('live-edit:sheet-revenue');

/** Revenue per product and quarter, in thousands of euros. */
export const REVENUE_LINES = [
  { name: text('Starter-Abo', 'Starter plan'), quarters: [118, 126, 139, 151] },
  {
    name: text('Business-Abo', 'Business plan'),
    quarters: [342, 371, 398, 436],
  },
  {
    name: text('Enterprise-Lizenz', 'Enterprise licence'),
    quarters: [520, 548, 601, 655],
  },
  { name: text('Schulungen', 'Training'), quarters: [64, 71, 58, 83] },
] as const;

const QUARTER_COLUMNS = ['B', 'C', 'D', 'E'] as const;
/** The first row of a product line (row 1 is the header). */
const FIRST_LINE = 2;
const LAST_LINE = FIRST_LINE + REVENUE_LINES.length - 1;
const TOTAL_ROW = LAST_LINE + 1;

function steps(): PlanStep[] {
  const plan: PlanStep[] = [
    status('legt die Kopfzeile an', 'sets up the header row'),
    pause(900),
    ...label('A1', text('Umsatz (T€)', 'Revenue (k€)')),
  ];
  QUARTER_COLUMNS.forEach((column, index) => {
    plan.push(...label(`${column}1`, text(`Q${index + 1}`, `Q${index + 1}`)));
  });
  plan.push(
    ...label('F1', text('Summe', 'Total')),
    ...label('G1', text('Anteil', 'Share'))
  );

  plan.push(
    status('trägt die Quartalswerte ein', 'enters the quarterly figures')
  );
  REVENUE_LINES.forEach((line, index) => {
    const row = FIRST_LINE + index;
    plan.push(...label(`A${row}`, line.name));
    QUARTER_COLUMNS.forEach((column, quarter) => {
      plan.push(...put(`${column}${row}`, line.quarters[quarter] ?? 0));
    });
    plan.push(...put(`F${row}`, `=SUM(B${row}:E${row})`));
  });

  plan.push(status('rechnet die Summen', 'adds up the totals'));
  plan.push(...label(`A${TOTAL_ROW}`, text('Gesamt', 'Total')));
  for (const column of [...QUARTER_COLUMNS, 'F']) {
    plan.push(
      ...put(
        `${column}${TOTAL_ROW}`,
        `=SUM(${column}${FIRST_LINE}:${column}${LAST_LINE})`
      )
    );
  }

  plan.push(status('berechnet die Anteile', 'works out each share'));
  for (let row = FIRST_LINE; row <= LAST_LINE; row += 1) {
    plan.push(...put(`G${row}`, `=F${row}/$F$${TOTAL_ROW}`));
  }
  plan.push(...put(`G${TOTAL_ROW}`, `=SUM(G${FIRST_LINE}:G${LAST_LINE})`));

  plan.push(status('formatiert die Tabelle', 'formats the table'));
  plan.push(
    ...paint(`B${FIRST_LINE}:F${TOTAL_ROW}`, MONEY_STYLE),
    ...paint(`G${FIRST_LINE}:G${TOTAL_ROW}`, PERCENT_STYLE),
    ...paint('A1:G1', HEADER_STYLE),
    ...paint(`A${TOTAL_ROW}:G${TOTAL_ROW}`, TOTAL_STYLE),
    ...widths({ A: 190, B: 84, C: 84, D: 84, E: 84, F: 96, G: 84 }),
    pause(900)
  );
  return plan;
}

export const SHEET_REVENUE: LiveScene = {
  id: 'sheet-revenue',
  kind: 'sheet',
  titleKey: 'demoLiveEdit.sceneSheetRevenueTitle',
  descriptionKey: 'demoLiveEdit.sceneSheetRevenueDescription',
  agents: [{ id: 'mara', name: 'Mara', color: 'teal', role: 'analyst' }],
  parallel: false,
  file: {
    id: FILE_ID,
    fileType: 'spreadsheet',
    name: {
      de: 'Umsatztabelle – live aufgebaut',
      en: 'Revenue table – built live',
    },
    created: true,
    route: ({ touch }) =>
      touch ? `/spreadsheet/${FILE_ID}` : `/drive/spreadsheet/${FILE_ID}`,
  },
  timelines: [{ agent: 'mara', steps: steps() }],
};

registerSheetSeed(FILE_ID, {
  sheets: [{ name: text('Umsatz', 'Revenue') }],
});
registerLiveScene(SHEET_REVENUE);
