/**
 * Two agents work side by side in two split panes: Mara writes the discount
 * calculator in a code file, Jonas writes its documentation in a note beside
 * it, reading what Mara has written so far. Two cursors with two name flags
 * move in two editors at the same time. On a phone only one pane fits; Mara's
 * chip takes the visitor to the note while Jonas writes and back to the code
 * for the run.
 *
 * The documentation note is the second file of the scene: the code adapter
 * prepares and plays it (`adapters/code-docs.ts`).
 */
import { registerLiveScene } from '../../registry';
import type { LiveScene } from '../../types';
import { heading, list, paragraph, table } from '../markdown/plan';
import {
  FIXED_COMPARE,
  HEADER,
  PRICE,
  RUN_COMMAND,
  RUN_PASSED,
  RUN_PASSED_SUMMARY,
  RUN_TITLE,
  rateLines,
  TESTS,
} from './discount-source';
import { CODE_PARALLEL_DOCS_ID, CODE_PARALLEL_FILE_ID } from './ids';
import {
  panelAdd,
  panelShow,
  pause,
  showFile,
  src,
  status,
  text,
  write,
} from './plan';

export const CODE_PARALLEL: LiveScene = {
  id: 'code-parallel',
  kind: 'code',
  titleKey: 'demoLiveEdit.sceneCodeParallelTitle',
  descriptionKey: 'demoLiveEdit.sceneCodeParallelDescription',
  agents: [
    { id: 'mara', name: 'Mara', color: 'blue', role: 'coder' },
    { id: 'jonas', name: 'Jonas', color: 'teal', role: 'writer' },
  ],
  parallel: true,
  minAgents: 2,
  file: {
    id: CODE_PARALLEL_FILE_ID,
    fileType: 'ts',
    name: { de: 'rabatt', en: 'discount' },
    created: true,
    // Two panes on a desktop (code, then the note); a phone has one.
    route: ({ touch }) =>
      touch
        ? `/code/${CODE_PARALLEL_FILE_ID}`
        : `/code/${CODE_PARALLEL_FILE_ID}/~/md/${CODE_PARALLEL_DOCS_ID}`,
  },
  timelines: [
    {
      agent: 'mara',
      steps: [
        status('liest die Aufgabe', 'reads the task'),
        pause(1200),
        status('schreibt die Rabattstufen', 'writes the discount tiers'),
        write(src(HEADER), 'stream'),
        pause(400),
        status('schreibt die Rabattfunktion', 'writes the discount function'),
        write(src(rateLines(FIXED_COMPARE)), 'brisk', false),
        pause(400),
        status('schreibt die Preisfunktion', 'writes the price function'),
        write(src(PRICE), 'stream'),
        pause(400),
        // A phone's visitor goes where the other agent writes.
        showFile('docs'),
        pause(5200),
        showFile('code'),
        status('schreibt die Prüfungen', 'writes the checks'),
        write(src(TESTS, false), 'stream'),
        pause(800),
        status('führt die Datei aus', 'runs the file'),
        panelShow(RUN_TITLE, 'running', [RUN_COMMAND]),
        pause(1200),
        panelAdd([...RUN_PASSED, RUN_PASSED_SUMMARY], 'passed'),
        pause(1800),
        status('fertig', 'done'),
      ],
    },
    {
      agent: 'jonas',
      startDelayMs: 2600,
      steps: [
        status('liest den Code mit', 'reads the code along'),
        pause(1800),
        status('schreibt den Zweck', 'writes the purpose'),
        ...paragraph(
          'purpose',
          text(
            'Der Rabattrechner gibt Kundinnen und Kunden einen Staffelrabatt auf den Warenwert: Je höher die Bestellung, desto höher der Satz.',
            'The discount calculator gives customers a tiered discount on the order total: the higher the order, the higher the rate.'
          )
        ),
        pause(600),
        status('trägt die Stufen ein', 'adds the tiers'),
        ...heading('tiers-h', text('Rabattstufen', 'Discount tiers')),
        ...table('tiers', [
          [
            text('Ab Warenwert', 'From order total'),
            text('Rabatt', 'Discount'),
          ],
          [text('100 €', '€100'), text('5 %', '5%')],
          [text('250 €', '€250'), text('8 %', '8%')],
          [text('500 €', '€500'), text('10 %', '10%')],
        ]),
        pause(500),
        status('beschreibt die Funktionen', 'describes the functions'),
        ...heading('api-h', text('Funktionen', 'Functions')),
        ...list('api', '- ', [
          text(
            'discountRate: liefert den Satz der höchsten erreichten Stufe',
            'discountRate: returns the rate of the highest tier reached'
          ),
          text(
            'priceAfterDiscount: liefert den Preis nach Rabatt, auf Cent gerundet',
            'priceAfterDiscount: returns the price after discount, rounded to the cent'
          ),
        ]),
        pause(500),
        status('ergänzt einen Hinweis', 'adds a note'),
        ...heading('note-h', text('Hinweis', 'Note')),
        ...paragraph(
          'note',
          text(
            'Die Stufengrenze gehört zur höheren Stufe: Ab genau 100 € gelten schon 5 %.',
            'The tier boundary belongs to the higher tier: from exactly €100 the 5% already applies.'
          )
        ),
        pause(1500),
        status('fertig', 'done'),
      ],
    },
  ],
};

registerLiveScene(CODE_PARALLEL);
