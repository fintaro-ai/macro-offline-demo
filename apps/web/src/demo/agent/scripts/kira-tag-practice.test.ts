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
import { isDone } from '../show/practice/done';
import type { TurnTask } from '../show/practice/turn';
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

describe('the question to the colleague', () => {
  const screen = { find: findTarget } as unknown as CallContext;

  function show(sent: readonly string[], typed: string): void {
    const messages = sent.map((text) => `<div><p>${text}</p></div>`).join('');
    document.body.innerHTML = `<main>${messages}<div contenteditable="true" role="textbox"><p>@Betreuung ${typed}</p></div></main>`;
  }

  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      () => new DOMRect(10, 10, 100, 20)
    );
    document.elementsFromPoint = () => [];
  });
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, 'elementsFromPoint');
    document.body.innerHTML = '';
  });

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
