/**
 * Small builders the Markdown scenes share, so a scene reads as what the
 * agents do (write a heading, a paragraph, a table row, suggest a better
 * phrase) and not as step plumbing. Pure data: nothing here touches a page.
 *
 * Every text is a `LiveText`, content in the world's language. Names are
 * given names and never translated. The vocabulary of the ops is documented in
 * `adapters/markdown.ts`.
 */
import type { LiveText, PlanStep } from '../../types';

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

/** A block of a kind, added at the end or right behind the block `after`. */
export function block(
  target: string,
  prefix: string,
  after?: string
): PlanStep {
  return {
    kind: 'op',
    op: { kind: 'block', target, prefix, ...(after ? { after } : {}) },
  };
}

/** Types into a block, a cell or a list item, at human cadence. */
export function type(
  target: string,
  words: LiveText,
  options: { brisk?: boolean; exact?: boolean } = {}
): PlanStep {
  return {
    kind: 'type',
    target,
    text: words,
    ...(options.brisk ? { pace: 'brisk' as const } : {}),
    // Data (a table cell) is typed without slips.
    ...(options.exact ? { slips: false } : {}),
  };
}

/** A heading: the block, then its words. */
export function heading(
  target: string,
  words: LiveText,
  after?: string,
  prefix = '## '
): PlanStep[] {
  return [block(target, prefix, after), type(target, words), pause(380)];
}

/** A paragraph: the block, then its words. */
export function paragraph(
  target: string,
  words: LiveText,
  after?: string
): PlanStep[] {
  return [block(target, '', after), type(target, words), pause(520)];
}

/** A list with one typed item per entry. `prefix` makes its kind (`- `, `- [ ] `, `1. `). */
export function list(
  target: string,
  prefix: string,
  items: readonly LiveText[],
  after?: string,
  restMs = 420
): PlanStep[] {
  return [
    {
      kind: 'op',
      op: {
        kind: 'list',
        target,
        prefix,
        items: items.length,
        ...(after ? { after } : {}),
      },
    },
    ...items.flatMap((item, index) => [
      type(`${target}#${index}`, item, { brisk: true }),
      pause(restMs),
    ]),
  ];
}

/** A table, typed cell by cell, row by row (the first row is the header). */
export function table(
  target: string,
  rows: readonly (readonly LiveText[])[],
  after?: string,
  restMs = 260
): PlanStep[] {
  const cols = rows[0]?.length ?? 0;
  return [
    {
      kind: 'op',
      op: {
        kind: 'table',
        target,
        rows: rows.length,
        cols,
        ...(after ? { after } : {}),
      },
    },
    ...rows.flatMap((row, r) =>
      row.flatMap((cell, c) => [
        type(`${target}#${r},${c}`, cell, { brisk: true, exact: true }),
        pause(restMs),
      ])
    ),
  ];
}

/** Ticks a checklist item. */
export function tick(target: string, item: number): PlanStep {
  return { kind: 'op', op: { kind: 'check', target: `${target}#${item}` } };
}

/**
 * A suggested edit: the agent selects the phrase, thinks, strikes it through
 * and types its replacement right behind it, as a tracked change reads.
 */
export function suggest(
  target: string,
  find: LiveText,
  replacement: LiveText
): PlanStep[] {
  return [
    { kind: 'op', op: { kind: 'select', target, find } },
    pause(1100),
    { kind: 'op', op: { kind: 'strike', target, find } },
    pause(420),
    // A space first: the struck phrase and its replacement must not run together.
    type(target, text(` ${replacement.de}`, ` ${replacement.en}`)),
    pause(900),
  ];
}

/** Takes the suggestions of a block over: the struck text goes. */
export function accept(target: string): PlanStep {
  return { kind: 'op', op: { kind: 'accept', target } };
}
