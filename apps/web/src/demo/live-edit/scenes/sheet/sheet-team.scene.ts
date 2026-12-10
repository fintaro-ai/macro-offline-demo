/**
 * Three agents work in one quarterly plan at the same time, each in its own
 * block of the same sheet, so every cursor is on screen at once: Mara writes
 * the revenue block, Elias the cost block, and Noor, who starts a little
 * later, builds the evaluation from formulas over both blocks and puts a
 * column chart under the evaluation. With two agents only the two blocks are
 * written. The workbook is a new file in Drive; every run starts empty.
 */

import { ids } from '../../../store/ids';
import { registerSheetSeed } from '../../adapters/sheet-seeds';
import { registerLiveScene } from '../../registry';
import type { LiveScene, PlanStep } from '../../types';
import {
  HEADER_STYLE,
  label,
  MONEY_STYLE,
  paint,
  pause,
  put,
  status,
  TOTAL_STYLE,
  text,
  widths,
} from './plan';

const FILE_ID = ids.uuid('live-edit:sheet-team');

type Line = {
  name: ReturnType<typeof text>;
  quarters: readonly [number, number, number, number];
};

/** Revenue and costs per quarter, in thousands of euros. */
export const REVENUE_BLOCK = {
  title: text('Umsatz (T€)', 'Revenue (k€)'),
  headerRow: 1,
  lines: [
    { name: text('Abos', 'Subscriptions'), quarters: [960, 1045, 1138, 1242] },
    { name: text('Lizenzen', 'Licences'), quarters: [520, 548, 601, 655] },
    { name: text('Schulungen', 'Training'), quarters: [64, 71, 58, 83] },
  ] satisfies Line[],
};
export const COST_BLOCK = {
  title: text('Kosten (T€)', 'Costs (k€)'),
  headerRow: 7,
  lines: [
    { name: text('Personal', 'Personnel'), quarters: [700, 720, 735, 760] },
    { name: text('Hosting', 'Hosting'), quarters: [118, 121, 126, 130] },
    { name: text('Marketing', 'Marketing'), quarters: [120, 84, 70, 96] },
  ] satisfies Line[],
};

const QUARTERS = ['B', 'C', 'D', 'E'] as const;
const TOTAL_LABEL = text('Gesamt', 'Total');

/** The rows a block takes: header, its lines, then its total. */
export function blockRows(block: {
  headerRow: number;
  lines: readonly Line[];
}) {
  const first = block.headerRow + 1;
  const last = block.headerRow + block.lines.length;
  return { header: block.headerRow, first, last, total: last + 1 };
}

/** One agent's block: header, lines with row sums, a total row, then its look. */
function blockSteps(
  block: typeof REVENUE_BLOCK,
  doing: { de: string; en: string }
): PlanStep[] {
  const rows = blockRows(block);
  const plan: PlanStep[] = [
    status(doing.de, doing.en),
    ...label(`A${rows.header}`, block.title),
  ];
  QUARTERS.forEach((column, index) => {
    plan.push(
      ...label(
        `${column}${rows.header}`,
        text(`Q${index + 1}`, `Q${index + 1}`)
      )
    );
  });
  plan.push(...label(`F${rows.header}`, text('Summe', 'Total')));
  block.lines.forEach((line, index) => {
    const row = rows.first + index;
    plan.push(...label(`A${row}`, line.name));
    QUARTERS.forEach((column, quarter) => {
      plan.push(...put(`${column}${row}`, line.quarters[quarter] ?? 0));
    });
    plan.push(...put(`F${row}`, `=SUM(B${row}:E${row})`));
  });
  plan.push(...label(`A${rows.total}`, TOTAL_LABEL));
  for (const column of [...QUARTERS, 'F']) {
    plan.push(
      ...put(
        `${column}${rows.total}`,
        `=SUM(${column}${rows.first}:${column}${rows.last})`
      )
    );
  }
  plan.push(
    status('formatiert den Block', 'formats the block'),
    ...paint(`B${rows.first}:F${rows.total}`, MONEY_STYLE),
    ...paint(`A${rows.header}:F${rows.header}`, HEADER_STYLE),
    ...paint(`A${rows.total}:F${rows.total}`, TOTAL_STYLE),
    pause(600)
  );
  return plan;
}

const REVENUE = blockRows(REVENUE_BLOCK);
const COSTS = blockRows(COST_BLOCK);
/** Noor's evaluation block sits below both. */
export const EVALUATION = { header: COSTS.total + 2 } as const;
const EVAL_REVENUE = EVALUATION.header + 1;
const EVAL_COSTS = EVALUATION.header + 2;
const EVAL_RESULT = EVALUATION.header + 3;
/** The chart goes under the evaluation, in the first columns: visible on a phone, too. */
const CHART_AT = `A${EVAL_RESULT + 2}`;

function evaluationSteps(): PlanStep[] {
  const plan: PlanStep[] = [
    status('legt die Auswertung an', 'sets up the evaluation'),
    ...label(
      `A${EVALUATION.header}`,
      text('Auswertung (T€)', 'Evaluation (k€)')
    ),
  ];
  QUARTERS.forEach((column, index) => {
    plan.push(
      ...label(
        `${column}${EVALUATION.header}`,
        text(`Q${index + 1}`, `Q${index + 1}`)
      )
    );
  });
  plan.push(
    ...label(`A${EVAL_REVENUE}`, text('Umsatz', 'Revenue')),
    ...label(`A${EVAL_COSTS}`, text('Kosten', 'Costs')),
    ...label(`A${EVAL_RESULT}`, text('Ergebnis', 'Result')),
    status('verknüpft Umsatz und Kosten', 'links revenue and costs')
  );
  for (const column of QUARTERS) {
    plan.push(
      ...put(`${column}${EVAL_REVENUE}`, `=${column}${REVENUE.total}`),
      ...put(`${column}${EVAL_COSTS}`, `=${column}${COSTS.total}`),
      ...put(
        `${column}${EVAL_RESULT}`,
        `=${column}${EVAL_REVENUE}-${column}${EVAL_COSTS}`
      )
    );
  }
  plan.push(
    status('gestaltet die Auswertung', 'styles the evaluation'),
    ...paint(`B${EVAL_REVENUE}:E${EVAL_RESULT}`, MONEY_STYLE),
    ...paint(`A${EVALUATION.header}:E${EVALUATION.header}`, HEADER_STYLE),
    ...paint(`A${EVAL_RESULT}:E${EVAL_RESULT}`, TOTAL_STYLE),
    status('zeichnet ein Diagramm', 'draws a chart'),
    {
      kind: 'move',
      position: { target: CHART_AT },
    },
    pause(500),
    {
      kind: 'op',
      op: {
        kind: 'chart',
        chart: 'column',
        range: `A${EVALUATION.header}:E${EVAL_COSTS}`,
        orientation: 'rows',
        at: CHART_AT,
        title: text(
          'Umsatz und Kosten je Quartal',
          'Revenue and costs per quarter'
        ),
        width: 360,
        height: 220,
      },
    },
    pause(1200)
  );
  return plan;
}

export const SHEET_TEAM: LiveScene = {
  id: 'sheet-team',
  kind: 'sheet',
  titleKey: 'demoLiveEdit.sceneSheetTeamTitle',
  descriptionKey: 'demoLiveEdit.sceneSheetTeamDescription',
  agents: [
    { id: 'mara', name: 'Mara', color: 'blue', role: 'analyst' },
    { id: 'elias', name: 'Elias', color: 'green', role: 'analyst' },
    { id: 'noor', name: 'Noor', color: 'orange', role: 'designer' },
  ],
  minAgents: 2,
  parallel: true,
  file: {
    id: FILE_ID,
    fileType: 'spreadsheet',
    name: {
      de: 'Quartalsplan – gemeinsam live',
      en: 'Quarterly plan – built together live',
    },
    created: true,
    route: ({ touch }) =>
      touch ? `/spreadsheet/${FILE_ID}` : `/drive/spreadsheet/${FILE_ID}`,
  },
  timelines: [
    {
      agent: 'mara',
      steps: [
        ...widths({ A: 170, B: 84, C: 84, D: 84, E: 84, F: 96 }),
        ...blockSteps(REVENUE_BLOCK, {
          de: 'schreibt den Umsatzblock',
          en: 'writes the revenue block',
        }),
      ],
    },
    {
      agent: 'elias',
      startDelayMs: 1500,
      steps: blockSteps(COST_BLOCK, {
        de: 'schreibt den Kostenblock',
        en: 'writes the cost block',
      }),
    },
    { agent: 'noor', startDelayMs: 14_000, steps: evaluationSteps() },
  ],
};

registerSheetSeed(FILE_ID, {
  sheets: [{ name: text('Quartalsplan', 'Quarterly plan') }],
});
registerLiveScene(SHEET_TEAM);
