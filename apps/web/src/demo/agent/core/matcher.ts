/**
 * Finds the command a request means, offline and deterministically: keywords
 * and synonyms in the interface language with English and German beside it,
 * names from the demo world, and dates as people say them. Pure; the
 * catalogue, the world and the phrases of translated keywords are passed in.
 */
import type { TranslationKey } from '@app/lib/i18n';
import type {
  AgentCommand,
  Choice,
  CommandParams,
  CommandWorld,
  KeywordGroup,
  ParamSpec,
  Phrases,
  TextParam,
} from './catalogue';
import { findDate, isoDay } from './dates';

export type MatchResult =
  | { kind: 'match'; command: AgentCommand; params: CommandParams }
  /** The command is clear, a required parameter is not. */
  | {
      kind: 'incomplete';
      command: AgentCommand;
      params: CommandParams;
      missing: readonly string[];
    }
  /** Nothing fits: the closest commands, to suggest. */
  | { kind: 'unknown'; suggestions: readonly AgentCommand[] };

/**
 * The phrases a translated keyword stands for: its message in the interface
 * language, in English and in German, each split at `|`
 * (`commands/phrases.ts`). Tests pass their own.
 */
export type PhraseLookup = (key: TranslationKey) => readonly string[];

const NO_PHRASES: PhraseLookup = () => [];

const KEYWORD_GROUP_SCORE = 3;
const PARAM_SCORE = 1;
const HINT_SCORE = 1;
const MAX_SUGGESTIONS = 4;

/** Letters that decompose into no base letter, written as people type them. */
const SPECIAL_LETTERS: Readonly<Record<string, string>> = {
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  ł: 'l',
  đ: 'd',
  ð: 'd',
  þ: 'th',
  ı: 'i',
};

/**
 * Accents come off Latin, Greek and Cyrillic letters only: in Devanagari,
 * Thai or kana the combining marks are part of the word.
 */
const ACCENTED =
  /([\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}])\p{M}+/gu;

/**
 * Scripts written without spaces between words (Chinese, Japanese, Thai,
 * Lao, Khmer, Burmese) and Korean, whose particles stick to the word: a
 * phrase in them is found anywhere in the request, not as a whole word.
 */
const UNSPACED =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

/**
 * Lower case in compatibility form (full-width letters and digits become
 * plain ones), German umlauts written out, accents taken off Latin, Greek
 * and Cyrillic letters; punctuation kept.
 */
export function foldText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/[ßæœøłđðþı]/g, (letter) => SPECIAL_LETTERS[letter] ?? letter)
    .normalize('NFD')
    .replace(ACCENTED, '$1')
    .normalize('NFC');
}

/** Folded, with everything but letters, marks and digits turned into single spaces. */
export function normalizeText(text: string): string {
  return foldText(text)
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A word's letters, for a trailing `*`. */
const WORD_CHARS = '[\\p{L}\\p{M}\\p{N}]*';

/** Where `phrase` (`*` matches any word ending) occurs as whole words. */
function findPhrase(words: string, phrase: string): string | undefined {
  const normalized = phrase
    .split('*')
    .map((part) => escapeRegExp(normalizeText(part)))
    .join(WORD_CHARS);
  if (!normalized) return undefined;

  const pattern = UNSPACED.test(normalized)
    ? `(${normalized})`
    : `(?:^| )(${normalized})(?= |$)`;
  return new RegExp(pattern, 'u').exec(words)?.[1];
}

/** The phrases of a group: listed in place, or a translated keyword's. */
export function resolvePhrases(
  phrases: Phrases | undefined,
  lookup: PhraseLookup
): readonly string[] {
  if (phrases === undefined) return [];
  return typeof phrases === 'string' ? lookup(phrases) : phrases;
}

/** The longest of `phrases` found in `words`. */
function longestPhrase(
  words: string,
  phrases: readonly string[]
): string | undefined {
  let longest: string | undefined;
  for (const phrase of phrases) {
    const found = findPhrase(words, phrase);
    if (found && (!longest || found.length > longest.length)) longest = found;
  }
  return longest;
}

/** The choice whose name is found; the longest name wins. */
export function findChoice(
  words: string,
  choices: readonly Choice[]
): { choice: Choice; matched: string } | undefined {
  let best: { choice: Choice; matched: string } | undefined;
  for (const choice of choices) {
    const matched = longestPhrase(words, choice.names);
    if (matched && (!best || matched.length > best.matched.length)) {
      best = { choice, matched };
    }
  }
  return best;
}

const QUOTED = /["„“”«»‹›'「『]([^"„“”«»‹›'「」『』]{2,})["„“”«»‹›'」』]/u;

/** A colon, also the full-width one of Chinese and Japanese. */
const COLON = /[:：]/u;

const DATE_CUES = [
  'faellig',
  'due',
  'bis',
  'by',
  'until',
  'spaetestens',
  'am',
  'on',
  'zum',
];
const PERSON_CUE = /^(fuer|for|an|to|assigned to|zustaendig) /;

/** Whether the clause says nothing but when: "fällig Freitag", "by 12.12.". */
function isDateClause(clause: string, now: Date): boolean {
  const date = findDate(foldText(clause), now);
  if (!date) return false;

  const said = normalizeText(date.matched).split(' ');
  const rest = normalizeText(clause)
    .split(' ')
    .filter((word) => !said.includes(word) && !DATE_CUES.includes(word));
  return rest.length === 0;
}

/** Whether the clause says nothing but for whom: "für Sophie". */
function isPersonClause(clause: string, world: CommandWorld): boolean {
  const words = normalizeText(clause);
  return (
    PERSON_CUE.test(words) && Boolean(findChoice(words, world.people ?? []))
  );
}

/** Cuts a date said at the end of a clause: "… bis Freitag". */
function withoutTrailingDate(clause: string, now: Date): string {
  const cue =
    /\s+(?:fällig|faellig|due|bis|by|until|spätestens|am|on)\s+\S.*$/i;
  const tail = cue.exec(clause);
  if (tail && isDateClause(tail[0], now)) return clause.slice(0, tail.index);
  return clause;
}

/** Where a cue word stands, with the space after it (none in Chinese, Japanese, Thai). */
function cueAt(request: string, cue: string): RegExpExecArray | null {
  const word = escapeRegExp(cue.replace(/\*$/, ''));
  if (!word) return null;
  const pattern = UNSPACED.test(cue)
    ? `${word}\\s*`
    : `(?<![\\p{L}\\p{N}])${word}\\s+`;
  return new RegExp(pattern, 'iu').exec(request);
}

function findText(
  request: string,
  param: TextParam,
  world: CommandWorld,
  now: Date,
  lookup: PhraseLookup
): string | undefined {
  const quoted = QUOTED.exec(request);
  if (quoted?.[1]) return quoted[1].trim();

  let rest: string | undefined;
  const colon = COLON.exec(request);
  if (colon) rest = request.slice(colon.index + 1);

  if (rest === undefined) {
    for (const cue of resolvePhrases(param.cues, lookup)) {
      const at = cueAt(request, cue);
      if (at) {
        rest = request.slice(at.index + at[0].length);
        break;
      }
    }
  }
  if (rest === undefined) return undefined;

  const clauses = rest
    .split(/[,;，、；]/u)
    .map((clause) => clause.trim())
    .filter(
      (clause) =>
        clause && !isDateClause(clause, now) && !isPersonClause(clause, world)
    );
  const text = clauses
    .map((clause) => withoutTrailingDate(clause, now))
    .join(', ')
    .replace(/[.!。！\s]+$/u, '')
    .trim();
  return text || undefined;
}

function findParam(
  request: string,
  param: ParamSpec,
  world: CommandWorld,
  now: Date,
  lookup: PhraseLookup
): string | undefined {
  if (param.kind === 'choice') {
    return findChoice(normalizeText(request), world[param.source] ?? [])?.choice
      .id;
  }
  if (param.kind === 'date') {
    const found = findDate(foldText(request), now);
    return found ? isoDay(found.date) : undefined;
  }
  return findText(request, param, world, now, lookup);
}

function groupFound(
  words: string,
  group: KeywordGroup,
  world: CommandWorld,
  lookup: PhraseLookup
): boolean {
  if (typeof group === 'object' && 'orChoices' in group) {
    return (
      Boolean(longestPhrase(words, resolvePhrases(group.phrases, lookup))) ||
      Boolean(findChoice(words, world[group.orChoices] ?? []))
    );
  }
  return Boolean(longestPhrase(words, resolvePhrases(group, lookup)));
}

type Scored = {
  command: AgentCommand;
  params: Record<string, string | undefined>;
  missing: string[];
  /** Keyword groups found, of the command's groups. */
  groups: number;
  score: number;
};

function scoreCommand(
  request: string,
  command: AgentCommand,
  world: CommandWorld,
  now: Date,
  lookup: PhraseLookup
): Scored {
  const words = normalizeText(request);
  const groups = command.keywords.filter((group) =>
    groupFound(words, group, world, lookup)
  ).length;

  const params: Record<string, string | undefined> = {};
  const missing: string[] = [];
  let found = 0;
  for (const param of command.params) {
    const value = findParam(request, param, world, now, lookup);
    params[param.name] = value;
    if (value !== undefined) found += 1;
    else if (param.required) missing.push(param.name);
  }

  const hints = resolvePhrases(command.hints, lookup).some((hint) =>
    findPhrase(words, hint)
  );
  const score =
    groups * KEYWORD_GROUP_SCORE +
    found * PARAM_SCORE +
    (hints ? HINT_SCORE : 0);
  return { command, params, missing, groups, score };
}

/** Whether the request selects the command at all. */
function selects(scored: Scored): boolean {
  const { command, groups, missing } = scored;
  if (groups < command.keywords.length) return false;
  // Without keywords the required parameters are the selection.
  if (command.keywords.length === 0) return missing.length === 0;
  return true;
}

export function matchCommand(
  request: string,
  commands: readonly AgentCommand[],
  world: CommandWorld,
  now: Date,
  lookup: PhraseLookup = NO_PHRASES
): MatchResult {
  const scored = commands.map((command) =>
    scoreCommand(request, command, world, now, lookup)
  );

  // The highest score wins; among equals a complete one, then catalogue order.
  let best: Scored | undefined;
  for (const candidate of scored.filter(selects)) {
    const better =
      !best ||
      candidate.score > best.score ||
      (candidate.score === best.score &&
        candidate.missing.length < best.missing.length);
    if (better) best = candidate;
  }

  if (best && best.missing.length === 0) {
    return { kind: 'match', command: best.command, params: best.params };
  }
  if (best) {
    return {
      kind: 'incomplete',
      command: best.command,
      params: best.params,
      missing: best.missing,
    };
  }

  const closest = [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SUGGESTIONS)
    .map((entry) => entry.command);
  return { kind: 'unknown', suggestions: closest };
}
