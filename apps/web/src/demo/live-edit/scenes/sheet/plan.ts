/**
 * Small builders the sheet scenes share, so a scene reads as what the agents
 * do (type a label, write a number, style a row) and not as step plumbing.
 * Pure data: nothing here touches a page.
 *
 * Pacing, in script milliseconds at speed 1: the cursor arrives at a cell
 * (`ARRIVE_MS`), the value lands, and the agent rests a moment (`REST_MS`)
 * before the next cell, which is what makes each cell read as its own act.
 */
import type { SpreadsheetCellStyle } from '@macro-inc/spreadsheet/spreadsheet-document';
import type { SheetText } from '../../adapters/sheet-seeds';
import type { LiveText, PlanStep } from '../../types';

/** The cursor arrives at a cell before it is written. */
export const ARRIVE_MS = 240;
/** A rest after a value, before the next cell. */
export const REST_MS = 220;

/** A text in both languages. */
export function text(de: string, en: string): LiveText {
  return { de, en };
}

/** What the chip says the agent is doing. */
export function status(de: string, en: string): PlanStep {
  return { kind: 'status', text: text(de, en) };
}

export function pause(ms: number): PlanStep {
  return { kind: 'wait', ms };
}

/** The cursor goes to a cell or range, and rests there for a moment. */
export function goTo(target: string, ms = ARRIVE_MS): PlanStep[] {
  return [{ kind: 'move', position: { target } }, pause(ms)];
}

/** Writes a whole value (a number, a formula, a text) into a cell, as the agent's own act. */
export function put(
  ref: string,
  value: SheetText | number,
  style?: SpreadsheetCellStyle
): PlanStep[] {
  return [
    ...goTo(ref),
    {
      kind: 'op',
      op: {
        kind: 'cell',
        ref,
        value: typeof value === 'number' ? String(value) : value,
        ...(style ? { style } : {}),
      },
    },
    pause(REST_MS),
  ];
}

/** Types a label into a cell, key by key. */
export function label(ref: string, words: LiveText): PlanStep[] {
  return [
    ...goTo(ref, 160),
    { kind: 'type', target: ref, text: words, pace: 'brisk' },
    pause(REST_MS),
  ];
}

/** Gives a range a style (bold, fill, number format) in one stroke. */
export function paint(range: string, style: SpreadsheetCellStyle): PlanStep[] {
  return [
    ...goTo(range, 200),
    { kind: 'op', op: { kind: 'style', range, style } },
    pause(REST_MS + 160),
  ];
}

/** Sizes columns by letter. */
export function widths(sizes: Record<string, number>): PlanStep[] {
  const first = Object.keys(sizes)[0] ?? 'A';
  return [
    ...goTo(`${first}1`, 160),
    { kind: 'op', op: { kind: 'widths', widths: sizes } },
    pause(REST_MS),
  ];
}

/** The header row look every table of the scenes shares. */
export const HEADER_STYLE: SpreadsheetCellStyle = {
  bold: true,
  fillColor: '#1F4E79',
  textColor: '#FFFFFF',
};

/** Money in thousands of euros, no decimals. */
export const MONEY_STYLE: SpreadsheetCellStyle = {
  format: 'number',
  decimals: 0,
};

/** A share of a whole, one decimal. */
export const PERCENT_STYLE: SpreadsheetCellStyle = {
  format: 'percent',
  decimals: 1,
};

/** The total row look. */
export const TOTAL_STYLE: SpreadsheetCellStyle = {
  bold: true,
  borderTop: true,
};
