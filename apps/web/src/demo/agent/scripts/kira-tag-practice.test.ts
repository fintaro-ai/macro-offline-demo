/**
 * What ends a task of the example day's tutorial comes from the app, never
 * from what the viewer writes on the way there.
 *
 *   bunx vitest run --project demo src/demo/agent/scripts/kira-tag-practice.test.ts
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ASK_COLLEAGUE } from '../../seed/kira-day/own-try';
import type { CallContext } from '../core/script';
import { findTarget, resolveLazy } from '../runtime/targets';
import { builtShow } from '../show/built-show';
import { plainLine } from '../show/core/speech';
import { isDone, isEarly } from '../show/practice/done';
import type { TurnEnd, TurnTask } from '../show/practice/turn';
import { KIRA_DAY } from './kira-tag';

vi.mock('../persona/current', async () => {
  const { housePersonaForKit } = await import('../persona/persona');
  return { bootHousePersona: () => housePersonaForKit('kira') };
});

const BUILT = builtShow(KIRA_DAY);
const LANGUAGES = ['de', 'en'] as const;
type Language = (typeof LANGUAGES)[number];

const tasksOf = (language: Language, caseId?: string): readonly TurnTask[] =>
  (BUILT[language].lesson?.cases ?? [])
    .filter(({ id }) => caseId === undefined || id === caseId)
    .flatMap(({ tasks }) => tasks ?? []);

/** The words on screen that end the task. */
const endingWords = ({ ends }: TurnTask): string[] =>
  ends.flatMap(({ when }) => {
    if (!('shows' in when)) return [];
    const spec = resolveLazy(when.shows);
    return spec.by === 'text' && typeof spec.text === 'string'
      ? [spec.text]
      : [];
  });

/** What the viewer reads before it is done, and what the figure would write. */
const wordsBefore = ({ ask, hints, steps = [] }: TurnTask): string =>
  [
    plainLine(ask.text),
    ...hints.map(({ where }) => where),
    ...steps.flatMap((step) =>
      step.kind === 'type' && typeof step.text === 'string' ? [step.text] : []
    ),
  ]
    .join('\n')
    .toLowerCase();

describe.each(LANGUAGES)('the tasks in %s', (language) => {
  it('end on words that the task itself does not hold', () => {
    const tasks = tasksOf(language);
    const found = tasks.flatMap((task) =>
      endingWords(task)
        .filter((words) => wordsBefore(task).includes(words.toLowerCase()))
        .map((words) => `${task.id}: ${words}`)
    );

    expect(tasks.flatMap(endingWords).length).toBeGreaterThan(3);
    expect(found).toEqual([]);
  });
});

/** All that a task reads of the running demo here: what is on the page. */
const screen = { find: findTarget } as unknown as CallContext;

function drawnPage(): void {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(10, 10, 100, 20)
  );
  document.elementsFromPoint = () => [];
}

function cleanPage(): void {
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'elementsFromPoint');
  document.body.innerHTML = '';
}

describe('the question to the colleague', () => {
  function show(sent: readonly string[], typed: string): void {
    const messages = sent.map((text) => `<div><p>${text}</p></div>`).join('');
    document.body.innerHTML = `<main>${messages}<div contenteditable="true" role="textbox"><p>@Betreuung ${typed}</p></div></main>`;
  }

  beforeEach(drawnPage);
  afterEach(cleanPage);

  it.each([
    ['de', 'weißt du, ob die Schulung steht?'],
    ['en', 'can you tell me whether the training is ready?'],
  ] as const)('is done with the answer, in %s', (language, question) => {
    const [asking, task] = tasksOf(language, 'weitergeben');
    const isOver = () => asking!.ends.some(({ when }) => isDone(when, screen));
    const pointedAt = () => findTarget(resolveLazy(task!.hints.at(-1)!.at));

    show([], question);
    expect(isOver()).toBe(false);

    show([`@Betreuung ${question}`], '');
    expect(isOver()).toBe(false);
    expect(pointedAt()).toBeUndefined();

    const answer = ASK_COLLEAGUE.answer[language];
    show([`@Betreuung ${question}`, answer], '');
    expect(isOver()).toBe(true);
    expect(pointedAt()?.textContent).toBe(answer);
  });
});

describe('the list to tick off', () => {
  const ITEMS = [
    'Was Kira darf und was nicht',
    'Anleitung für die Kaffeemühle',
    'Filialliste',
    'Drei älteste Tablets prüfen',
    'Ansprechperson je Filiale',
  ];

  function show(ticks: readonly boolean[]): void {
    const items = ITEMS.map(
      (item, at) =>
        `<li role="checkbox" aria-checked="${ticks[at]}" tabindex="-1">${item}</li>`
    );
    document.body.innerHTML = `<main><ul>${items.join('')}</ul></main>`;
  }

  beforeEach(drawnPage);
  afterEach(cleanPage);

  it.each([
    ['as it begins', [true, true, true, false, false], false, undefined],
    ['the right four', [true, true, true, true, false], true, undefined],
    [
      'the contacts instead',
      [true, true, true, false, true],
      false,
      'Die Ansprechpersonen fehlen noch.',
    ],
    [
      'all of them',
      [true, true, true, true, true],
      false,
      'Die Ansprechpersonen fehlen noch.',
    ],
    [
      'one that was done, taken away',
      [true, false, true, true, false],
      false,
      'Das war schon fertig.',
    ],
  ])('with %s', (_, ticks, isOver, why) => {
    const [{ ends, hints }] = tasksOf('de', 'was-fehlt') as [TurnTask];
    show(ticks);

    expect(ends.some(({ when }) => isDone(when, screen))).toBe(isOver);
    const answer = hints.find(({ when }) => when && isDone(when, screen));
    if (why) expect(answer?.where).toContain(why);
    else expect(answer).toBeUndefined();
  });
});

describe('a task left out', () => {
  const early = ({ ends }: TurnTask): TurnEnd[] =>
    ends.filter(({ when }) => isEarly(when));

  it.each([
    ['punkt-fuer-punkt', 'ohne den Satz'],
    ['dein-ja', 'auf der Karte'],
  ])('is said so at the end, in %s', (caseId, words) => {
    const said = tasksOf('de', caseId).flatMap(early);
    expect(said.map(({ say }) => plainLine(say.text))).toEqual([
      expect.stringContaining(words),
    ]);
  });
});

it('names the button that makes the task as the app does', () => {
  const [, task] = tasksOf('de', 'weitergeben');
  expect(task!.hints[0]!.where).toContain('„Aufgabe erstellen“');
});
