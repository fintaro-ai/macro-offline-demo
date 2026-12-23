import { describe, expect, it } from 'vitest';
import { click } from '../core/script';
import { byRole } from '../core/target';
import { AGENT_CHAPTERS } from '../scripts';
import { builtShow } from './built-show';
import { isShowChapter } from './chapter';
import { checkShow } from './core/quality';
import type { Localized, Show, Task } from './define';

const SHOWS = AGENT_CHAPTERS.filter(isShowChapter).map(({ show }) => show);

const BUTTON = byRole('button', 'Speichern');

const TASK: Task = {
  id: 'speichern',
  name: { de: 'Speichern', en: 'Save' },
  ask: { de: '*Speichere* die Notiz.', en: '*Save* the note.' },
  hints: [
    {
      where: { de: 'Der Knopf unten rechts.', en: 'The button at the bottom.' },
      at: BUTTON,
    },
  ],
  steps: [click(BUTTON)],
  ends: [
    { when: { shows: BUTTON }, say: { de: 'Sie ist da.', en: 'It is there.' } },
  ],
};

type Changes = {
  /** What the act says. */
  line?: Localized;
  /** What the act says beside it, for its length. */
  more?: number;
  tasks?: readonly Partial<Task>[];
  can?: Localized;
  hello?: readonly Localized[];
};

/** A show with one act that keeps every rule, but for the changes. */
function showWith(changes: Changes = {}): Show {
  const line = changes.line ?? {
    de: 'Hier steht deine Notiz von heute.',
    en: 'This is your note from today.',
  };
  const { more = 2, tasks = [{}] } = changes;
  return {
    id: 'probe',
    lesson: {
      heading: { de: 'Ein Beispiel', en: 'An example' },
      hello: changes.hello ?? [{ de: 'Servus!', en: 'Hi!' }],
      choose: { de: 'Such dir eines aus.', en: 'Choose one of them.' },
      chooseAgain: { de: 'Noch eines?', en: 'Another one?' },
      home: '/home',
    },
    acts: [
      {
        id: 'notiz',
        title: { de: 'Eine Notiz', en: 'A note' },
        enter: 'fly',
        lesson: {
          can: changes.can ?? {
            de: 'Schreib eine Notiz.',
            en: 'Write a note.',
          },
          context: { de: 'Du hast telefoniert.', en: 'You were on the phone.' },
          given: () => undefined,
          practice: {
            handOver: { de: 'Jetzt du.', en: 'Your turn.' },
            prepare: () => [],
            tasks: () => tasks.map((task) => ({ ...TASK, ...task })),
          },
        },
        prepare: () => [],
        play: ({ say }) =>
          Array.from({ length: more + 1 }, () => say(line, 'talk')),
      },
    ],
  };
}

const LONG_WORD = 'Notiz'.repeat(15);
const SEND = byRole('button', /^(Send|Senden)$/);

describe('checkShow', () => {
  it('has nothing to say about a show that keeps every rule', () => {
    expect(checkShow(builtShow(showWith()))).toEqual([]);
  });

  it('lets the viewer alone decide, and send', () => {
    const [end] = TASK.ends;
    const decision = { id: 'a', steps: undefined, ends: [end!, end!] };
    const [hint] = TASK.hints;
    const sending = {
      id: 'b',
      steps: undefined,
      hints: [{ ...hint!, at: SEND }],
    };
    const show = showWith({ tasks: [decision, sending] });
    expect(checkShow(builtShow(show))).toEqual([]);
  });

  it.each<[string, Changes, string]>([
    ['text-too-long', { line: { de: LONG_WORD, en: 'A note.' } }, 'de notiz.1'],
    [
      'text-too-long',
      { line: { de: 'Eine Notiz.', en: 'a '.repeat(16) } },
      'en notiz.1',
    ],
    [
      'text-too-long',
      { tasks: [{ ask: { de: 'x'.repeat(63), en: 'Save it.' } }] },
      'de notiz~du.speichern.auftrag',
    ],
    [
      'text-too-long',
      {
        tasks: [
          { hints: [{ where: { de: 'Da.', en: 'x'.repeat(69) }, at: BUTTON }] },
        ],
      },
      'en notiz~du.speichern hint 1',
    ],
    [
      'text-missing',
      { can: { de: 'Schreib eine Notiz.', en: ' ' } },
      'en ueberblick.notiz',
    ],
    [
      'text-not-translated',
      { can: { de: 'Schreib eine Notiz.', en: 'Schreib eine Notiz.' } },
      'ueberblick.notiz',
    ],
    [
      'text-with-forbidden-words',
      { can: { de: 'Das geht *automatisch*.', en: 'Write a note.' } },
      'de ueberblick.notiz',
    ],
    ['number-of-tasks', { tasks: [] }, 'notiz'],
    [
      'number-of-tasks',
      { tasks: ['a', 'b', 'c', 'd'].map((id) => ({ id })) },
      'notiz',
    ],
    ['id-twice', { tasks: [{}, {}] }, 'notiz~du.speichern'],
    ['task-without-hint', { tasks: [{ hints: [] }] }, 'notiz~du.speichern'],
    ['task-without-end', { tasks: [{ ends: [] }] }, 'notiz~du.speichern'],
    [
      'task-without-steps',
      { tasks: [{ steps: undefined }] },
      'notiz~du.speichern',
    ],
    ['shown-too-short', { more: 0 }, 'de notiz'],
    ['shown-too-long', { more: 20 }, 'de notiz'],
    [
      'overview-too-long',
      {
        hello: Array.from({ length: 25 }, () => ({
          de: 'Hier steht deine Notiz von heute.',
          en: 'This is your note from today.',
        })),
      },
      'de ueberblick',
    ],
  ])('finds %s', (rule, changes, where) => {
    const findings = checkShow(builtShow(showWith(changes)));
    expect(findings).toContainEqual(expect.objectContaining({ rule, where }));
  });

  it('finds a line the tutorial says otherwise under the same id', () => {
    const show = showWith();
    const [act] = show.acts;
    const play = act!.play;
    act!.play = (tools) => {
      const first = tools.inLesson
        ? { de: 'Schau her.', en: 'Look here.' }
        : { de: 'Die Notiz.', en: 'The note.' };
      return [tools.say(first), ...play(tools)];
    };
    expect(checkShow(builtShow(show))).toEqual([
      {
        where: 'notiz.1',
        rule: 'id-with-two-texts',
        detail: 'Die Notiz. | Schau her.',
      },
    ]);
  });
});

describe('the registered shows', () => {
  it('are found', () => {
    expect(SHOWS.length).toBeGreaterThan(0);
  });

  it.each(SHOWS)('$id keeps every rule in German and English', (show) => {
    expect(checkShow(builtShow(show))).toEqual([]);
  });
});
