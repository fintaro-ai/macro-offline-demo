/**
 * Pavel updates the task list: while the others write he adds follow-up
 * tasks under the heading the list ends with, and as each of them finishes
 * his file he ticks the matching task (proofread the text, check the prices,
 * approve the mail, review the page). The ticks are lined up with the other
 * agents' plans (`timing.ts`), a few seconds after each is done.
 */
import type { PlanStep } from '../../types';
import { list, pause, status, tick } from '../markdown/plan';
import { text } from './offer-data';
import { TASK_BLOCKS, type TeamPartId } from './team-parts';
import { scheduled, type Timed } from './timing';

/** The checklist items in the order of `TASK_SEEDS`, and the file each one waits for. */
const TICKS: readonly { item: number; waitsFor: TeamPartId }[] = [
  { item: 0, waitsFor: 'offer' },
  { item: 1, waitsFor: 'prices' },
  { item: 2, waitsFor: 'mail' },
  { item: 3, waitsFor: 'dashboard' },
];

/** Seconds after a file is done that its task is ticked (script ms). */
const TICK_AFTER_MS = 3200;

/**
 * `doneAt`: when each of the other agents' files is nominally done, in script
 * milliseconds after the scene starts.
 */
export function tasksSteps(
  doneAt: Partial<Record<TeamPartId, number>>,
  startDelayMs: number
): PlanStep[] {
  const groups: Timed[] = [
    {
      at: 0,
      steps: [
        status('verschafft sich einen Überblick', 'gets an overview'),
        pause(4500),
        status('ergänzt neue Aufgaben', 'adds new tasks'),
        ...list(
          'added',
          '- [ ] ',
          [
            text(
              'Referenzprojekte heraussuchen',
              'Pick out reference projects'
            ),
            text('Vertrag vorbereiten', 'Prepare the contract'),
            text(
              'Nachfasstermin nach sieben Tagen setzen',
              'Set a follow-up call for day seven'
            ),
          ],
          TASK_BLOCKS.added,
          900
        ),
        pause(1200),
      ],
    },
    {
      at: 34_000,
      steps: [
        status('prüft den Stand', 'checks progress'),
        pause(3500),
        status('ergänzt eine weitere Aufgabe', 'adds one more task'),
        ...list(
          'added-more',
          '- [ ] ',
          [
            text(
              'Rechtsprüfung der Vertragsbedingungen anfragen',
              'Ask legal to review the terms'
            ),
          ],
          'added',
          900
        ),
      ],
    },
    ...TICKS.flatMap(({ item, waitsFor }): Timed[] => {
      const finished = doneAt[waitsFor];
      if (finished === undefined) return [];
      return [
        {
          at: finished + TICK_AFTER_MS,
          steps: [
            status('hakt Erledigtes ab', 'ticks off what is done'),
            tick(TASK_BLOCKS.open, item),
            pause(900),
          ],
        },
      ];
    }).sort((a, b) => a.at - b.at),
    {
      at: 0,
      steps: [
        status('meldet: Liste ist aktuell', 'reports: the list is up to date'),
        pause(2200),
      ],
    },
  ];
  return scheduled(groups, startDelayMs);
}
