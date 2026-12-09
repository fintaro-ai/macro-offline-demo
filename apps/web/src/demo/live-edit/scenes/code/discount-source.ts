/**
 * The module the code scenes write: a tiered discount calculator and its
 * checks, in parts the agent types one after the other. Pure data, shared by
 * the single and the parallel scene so both write the same program.
 *
 * Code is the same in both languages; a comment or a check name is a
 * `[de, en]` pair. The run output the scenes show is the exact output of this
 * source, which the scene test proves by running it.
 */
import { out, type PanelLineSpec, type SrcLine, src, text } from './plan';

/** The line the first version gets wrong, and its fix. */
export const BUGGY_COMPARE = 'total > entry.from';
export const FIXED_COMPARE = 'total >= entry.from';

export const HEADER: readonly SrcLine[] = [
  [
    '// Rabattrechner: Staffelrabatt auf den Warenwert',
    '// Discount calculator: tiered discount on the order total',
  ],
  'type Tier = { from: number; rate: number };',
  '',
  'const TIERS: Tier[] = [',
  '  { from: 100, rate: 0.05 },',
  '  { from: 250, rate: 0.08 },',
  '  { from: 500, rate: 0.1 },',
  '];',
  '',
];

/** The rate function; `compare` is the comparison it uses (the bug lives here). */
export function rateLines(compare: string): readonly SrcLine[] {
  return [
    [
      '// Der Satz der höchsten Stufe, die der Warenwert erreicht',
      '// The rate of the highest tier the total reaches',
    ],
    'export function discountRate(total: number): number {',
    '  let rate = 0;',
    '  for (const entry of TIERS) {',
    `    if (${compare}) rate = entry.rate;`,
    '  }',
    '  return rate;',
    '}',
    '',
  ];
}

export const PRICE: readonly SrcLine[] = [
  [
    '// Preis nach Rabatt, auf Cent gerundet',
    '// Price after discount, rounded to the cent',
  ],
  'export function priceAfterDiscount(total: number): number {',
  '  const price = total * (1 - discountRate(total));',
  '  return Math.round(price * 100) / 100;',
  '}',
  '',
];

export const TESTS: readonly SrcLine[] = [
  ['// Prüfungen', '// Checks'],
  'function check(name: string, actual: number, expected: number): void {',
  '  if (actual === expected) {',
  `    console.log(\`ok   \${name}\`);`,
  '    return;',
  '  }',
  `  console.log(\`FAIL \${name}\`);`,
  [
    `  console.log(\`     erwartet \${expected}, erhalten \${actual}\`);`,
    `  console.log(\`     expected \${expected}, got \${actual}\`);`,
  ],
  '}',
  '',
  [
    "check('unter 100: kein Rabatt', discountRate(99.99), 0);",
    "check('under 100: no discount', discountRate(99.99), 0);",
  ],
  [
    "check('ab 100: 5 Prozent', discountRate(100), 0.05);",
    "check('from 100: 5 percent', discountRate(100), 0.05);",
  ],
  [
    "check('ab 500: 10 Prozent', discountRate(500), 0.1);",
    "check('from 500: 10 percent', discountRate(500), 0.1);",
  ],
  [
    "check('123,45 nach Rabatt', priceAfterDiscount(123.45), 117.28);",
    "check('123.45 after discount', priceAfterDiscount(123.45), 117.28);",
  ],
  [
    "check('40 bleibt 40', priceAfterDiscount(40), 40);",
    "check('40 stays 40', priceAfterDiscount(40), 40);",
  ],
];

/** The whole module, with the comparison the buggy or the fixed version has. */
export function discountSource(compare: string) {
  return src([...HEADER, ...rateLines(compare), ...PRICE, ...TESTS], false);
}

/** What the run panel shows (the command line and the script's own output). */
export const RUN_TITLE = text('Ausführung · rabatt.ts', 'Run · discount.ts');
export const RUN_COMMAND = out(
  text('$ run rabatt.ts', '$ run discount.ts'),
  'dim'
);

/** The script's output with the bug: three checks pass, two fail. */
export const RUN_FAILED: readonly PanelLineSpec[] = [
  out(text('ok   unter 100: kein Rabatt', 'ok   under 100: no discount'), 'ok'),
  out(text('FAIL ab 100: 5 Prozent', 'FAIL from 100: 5 percent'), 'fail'),
  out(
    text('     erwartet 0.05, erhalten 0', '     expected 0.05, got 0'),
    'fail'
  ),
  out(text('FAIL ab 500: 10 Prozent', 'FAIL from 500: 10 percent'), 'fail'),
  out(
    text('     erwartet 0.1, erhalten 0.08', '     expected 0.1, got 0.08'),
    'fail'
  ),
  out(text('ok   123,45 nach Rabatt', 'ok   123.45 after discount'), 'ok'),
  out(text('ok   40 bleibt 40', 'ok   40 stays 40'), 'ok'),
];

export const RUN_FAILED_SUMMARY = out(
  text('3 bestanden, 2 fehlgeschlagen', '3 passed, 2 failed'),
  'fail'
);

/** The script's output once the comparison is fixed: every check passes. */
export const RUN_PASSED: readonly PanelLineSpec[] = [
  out(text('ok   unter 100: kein Rabatt', 'ok   under 100: no discount'), 'ok'),
  out(text('ok   ab 100: 5 Prozent', 'ok   from 100: 5 percent'), 'ok'),
  out(text('ok   ab 500: 10 Prozent', 'ok   from 500: 10 percent'), 'ok'),
  out(text('ok   123,45 nach Rabatt', 'ok   123.45 after discount'), 'ok'),
  out(text('ok   40 bleibt 40', 'ok   40 stays 40'), 'ok'),
];

export const RUN_PASSED_SUMMARY = out(text('5 bestanden', '5 passed'), 'ok');
