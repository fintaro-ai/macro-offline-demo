/**
 * What every show and its tutorial keep to, whoever writes them: lines one
 * hears and reads in one go, tasks one can do, and nothing promised. Pure:
 * `../quality.test.ts` asks it about every registered show;
 * `scripts/play-tutorial.ts` then plays the tutorial in a browser.
 */
import type { Target } from '../../core/target';
import type {
  buildShow,
  Localized,
  ScriptedLine,
  Show,
  ShowCard,
} from '../define';
import type { Lesson } from '../practice/lesson';
import type { TurnTask } from '../practice/turn';
import { plainLine, speechMs } from './speech';

type QualityRule =
  | 'text-missing'
  | 'text-not-translated'
  | 'text-too-long'
  | 'text-with-forbidden-words'
  | 'id-twice'
  | 'id-with-two-texts'
  | 'number-of-tasks'
  | 'task-without-hint'
  | 'task-without-end'
  | 'task-without-steps'
  | 'overview-too-long'
  | 'shown-too-short'
  | 'shown-too-long';

export type Finding = { where: string; rule: QualityRule; detail: string };

type Language = keyof Localized;

/** What a show says and does in one language, live and as a tutorial. */
type Built = {
  played: ReturnType<typeof buildShow>;
  lesson: Lesson | undefined;
};

export type BuiltShow = Record<Language, Built> & { show: Show };

/** What there is to read or hear at one place of the show. */
type Text = {
  place: string;
  /** Said, a task's goal, where to look, or on a card. */
  kind: 'line' | 'ask' | 'hint' | 'label';
  text: string;
};

/** Two rows in the bubble; three of large type and three of small beside a task. */
const LONGEST: Partial<
  Record<Text['kind'], { characters: number; words?: number }>
> = {
  line: { characters: 74, words: 15 },
  ask: { characters: 62, words: 15 },
  // It may quote what there is to write.
  hint: { characters: 68 },
};
const MOST_TASKS = 3;
export const LONGEST_OVERVIEW_MS = 60_000;
const SHORTEST_SHOWN_MS = 8000;
const LONGEST_SHOWN_MS = 50_000;
/** After a line: a breath, a card that changes, the cursor on its way. */
const BETWEEN_LINES_MS = 500;

/** Whole words: "kommt sicher an" is a fact, "ist sicher" a promise. */
const FORBIDDEN: readonly { words: RegExp; why: string }[] = [
  {
    words: /\b(falsch\w*|fehler\w*|wrong|errors?|mistakes?)\b/i,
    why: 'another way than the one shown is no mistake',
  },
  {
    words: /\b(sofort\w*|automatisch\w*|instant(ly)?|automatic(ally)?)\b/i,
    why: 'the viewer decides, and an answer takes a moment',
  },
  {
    words:
      /\b(garantiert\w*|guaranteed?|(ist|sind|bleibt|bleiben) sicher|(is|are|stays?) (safe|secure))\b/i,
    why: 'a demo cannot promise it',
  },
];

/** What a button that sends something is called. */
const SEND_LABELS = ['Senden', 'E-Mail senden', 'Send', 'Send email'];

/** Fewer words may well be the same in both languages ("Tablets"). */
const FEWEST_WORDS_TO_TRANSLATE = 3;

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function linesOf({ played, lesson }: Built): readonly ScriptedLine[] {
  return [...played.lines, ...(lesson?.lines ?? [])];
}

function tasksOf({ lesson }: Built): readonly TurnTask[] {
  return (lesson?.cases ?? []).flatMap(({ tasks }) => tasks ?? []);
}

function cardTexts(card: ShowCard, language: Language): Text[] {
  const { id, title, cardTitle, benefit, clock, points = [] } = card;
  const named = Object.entries({ title, cardTitle, benefit, clock }).concat(
    points.map(({ text }, at) => [`point ${at + 1}`, text])
  );
  return named.flatMap(([name, text]): Text[] =>
    text
      ? [{ place: `${id} ${name}`, kind: 'label', text: text[language] }]
      : []
  );
}

function taskTexts({ id, name, ask, hints }: TurnTask): Text[] {
  return [
    { place: ask.id, kind: 'ask', text: ask.text },
    { place: `${id} name`, kind: 'label', text: name },
    ...hints.map(
      ({ where }, at): Text => ({
        place: `${id} hint ${at + 1}`,
        kind: 'hint',
        text: where,
      })
    ),
  ];
}

/** Every text in one language, by its place and without its marks. */
function textsIn(
  built: BuiltShow,
  language: Language
): ReadonlyMap<string, Text> {
  const { goals = [], goodbye, acts, lesson } = built.show;
  const labels = goals.map(({ id, label }) => ({ place: `goal ${id}`, label }));
  if (lesson) labels.push({ place: 'heading', label: lesson.heading });
  const texts: Text[] = [
    ...linesOf(built[language]).map(
      ({ id, text }): Text => ({ place: id, kind: 'line', text })
    ),
    ...(goodbye ? [...acts, goodbye] : acts).flatMap((card) =>
      cardTexts(card, language)
    ),
    ...labels.map(
      ({ place, label }): Text => ({
        place,
        kind: 'label',
        text: label[language],
      })
    ),
    ...tasksOf(built[language]).flatMap(taskTexts),
  ];
  return new Map(
    texts.map((entry) => [
      entry.place,
      { ...entry, text: plainLine(entry.text).trim() },
    ])
  );
}

function checkText({ place, kind, text }: Text, language: Language): Finding[] {
  const where = `${language} ${place}`;
  if (!text) return [{ where, rule: 'text-missing', detail: 'empty' }];

  const findings: Finding[] = [];
  const words = wordCount(text);
  const longest = LONGEST[kind];
  const tooLong =
    longest &&
    (text.length > longest.characters ||
      words > (longest.words ?? Number.POSITIVE_INFINITY));
  if (tooLong) {
    const most = Object.values(longest).join(' and ');
    findings.push({
      where,
      rule: 'text-too-long',
      detail: `${text.length} characters, ${words} words (most: ${most}): ${text}`,
    });
  }
  for (const { words: forbidden, why } of FORBIDDEN) {
    const [found] = forbidden.exec(text) ?? [];
    if (!found) continue;
    findings.push({
      where,
      rule: 'text-with-forbidden-words',
      detail: `"${found}": ${why}`,
    });
  }
  return findings;
}

/** Every text is there in both languages, and was translated. */
function checkTranslation(built: BuiltShow): Finding[] {
  const german = textsIn(built, 'de');
  const english = textsIn(built, 'en');
  const places = new Set([...german.keys(), ...english.keys()]);
  return [...places].flatMap((where): Finding[] => {
    const de = german.get(where)?.text;
    const en = english.get(where)?.text;
    if (de === undefined || en === undefined) {
      const only = de === undefined ? 'English' : 'German';
      return [{ where, rule: 'text-missing', detail: `only in ${only}` }];
    }
    const copied = de === en && wordCount(de) >= FEWEST_WORDS_TO_TRANSLATE;
    return copied ? [{ where, rule: 'text-not-translated', detail: de }] : [];
  });
}

function sends(at: Target): boolean {
  if (typeof at === 'function' || at.by !== 'role') return false;
  const { role, name } = at;
  if (role !== 'button' || name === undefined) return false;
  return SEND_LABELS.some((label) =>
    typeof name === 'string' ? name === label : name.test(label)
  );
}

function checkTask({ id: where, hints, ends, steps }: TurnTask): Finding[] {
  const findings: Finding[] = [];
  if (hints.length === 0) {
    findings.push({ where, rule: 'task-without-hint', detail: 'no help' });
  }
  if (ends.length === 0) {
    findings.push({ where, rule: 'task-without-end', detail: 'never done' });
  }
  // Nobody decides for the viewer, or sends something in their name.
  const onlyTheViewer = ends.length > 1 || hints.some(({ at }) => sends(at));
  if (!steps?.length && !onlyTheViewer) {
    const detail = 'the figure can do it: no decision, and nothing is sent';
    findings.push({ where, rule: 'task-without-steps', detail });
  }
  return findings;
}

function checkTasks({ lesson }: Built): Finding[] {
  return (lesson?.cases ?? []).flatMap(({ id, tasks }): Finding[] => {
    if (!tasks) return [];
    const { length } = tasks;
    const findings = tasks.flatMap(checkTask);
    if (length >= 1 && length <= MOST_TASKS) return findings;
    const detail = `${length}, not 1 to ${MOST_TASKS}`;
    return [{ where: id, rule: 'number-of-tasks', detail }, ...findings];
  });
}

function twice(among: string, ids: readonly string[]): Finding[] {
  const again = new Set(ids.filter((id, at) => ids.indexOf(id) !== at));
  return [...again].map((where) => ({
    where,
    rule: 'id-twice',
    detail: `among the ${among}`,
  }));
}

/** The recorded voice goes by a line's id: there is one text for each. */
function checkLineIds(built: Built): Finding[] {
  const known = new Map<string, string>();
  return linesOf(built).flatMap(({ id, text }): Finding[] => {
    const before = known.get(id) ?? text;
    known.set(id, before);
    if (before === text) return [];
    const detail = `${before} | ${text}`;
    return [{ where: id, rule: 'id-with-two-texts', detail }];
  });
}

function checkIds({ show, de }: BuiltShow): Finding[] {
  const idsOf = (entries: readonly { id: string }[] = []) =>
    entries.map(({ id }) => id);
  return [
    ...twice('scenes', idsOf(de.played.scenes)),
    ...twice('scenes of the tutorial', idsOf(de.lesson?.scenes)),
    ...twice('tasks', idsOf(tasksOf(de))),
    ...twice('goals', idsOf(show.goals)),
    ...checkLineIds(de),
  ];
}

/** Estimated from what is said; the browser's check measures it. */
function checkTimes({ lesson }: Built, language: Language): Finding[] {
  if (!lesson) return [];
  const seconds = (...starts: string[]) => {
    const said = lesson.lines.filter(({ id }) =>
      starts.some((start) => id.startsWith(start))
    );
    const ms = said.map(({ text }) => speechMs(text) + BETWEEN_LINES_MS);
    return ms.reduce((sum, one) => sum + one, 0) / 1000;
  };
  const finding = (id: string, rule: QualityRule, lasts: number): Finding => ({
    where: `${language} ${id}`,
    rule,
    detail: `about ${lasts.toFixed(0)} s`,
  });

  const [overview] = lesson.scenes;
  const findings: Finding[] = [];
  if (overview) {
    const lasts = seconds(`${overview.id}.`);
    if (lasts * 1000 >= LONGEST_OVERVIEW_MS) {
      findings.push(finding(overview.id, 'overview-too-long', lasts));
    }
  }
  for (const { id } of lesson.cases) {
    const lasts = seconds(`${id}.`, `${id}~kontext`);
    if (lasts * 1000 < SHORTEST_SHOWN_MS) {
      findings.push(finding(id, 'shown-too-short', lasts));
    }
    if (lasts * 1000 > LONGEST_SHOWN_MS) {
      findings.push(finding(id, 'shown-too-long', lasts));
    }
  }
  return findings;
}

export function checkShow(built: BuiltShow): Finding[] {
  const languages: readonly Language[] = ['de', 'en'];
  return [
    ...checkIds(built),
    ...checkTasks(built.de),
    ...checkTranslation(built),
    ...languages.flatMap((language) => [
      ...[...textsIn(built, language).values()].flatMap((entry) =>
        checkText(entry, language)
      ),
      ...checkTimes(built[language], language),
    ]),
  ];
}
