/**
 * Finds the command a request means, offline and deterministically: keywords
 * and synonyms in German and English, names from the demo world, and dates
 * as people say them. Pure; the catalogue and the world are passed in.
 */
import type {
  AgentCommand,
  Choice,
  CommandParams,
  CommandWorld,
  ParamSpec,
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

const KEYWORD_GROUP_SCORE = 3;
const PARAM_SCORE = 1;
const HINT_SCORE = 1;
const MAX_SUGGESTIONS = 4;

/** Lower case with umlauts written out, other accents and punctuation kept. */
export function foldText(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

/** Folded, with everything but letters and digits turned into single spaces. */
export function normalizeText(text: string): string {
  return foldText(text)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Where `phrase` (`*` matches any word ending) occurs as whole words. */
function findPhrase(words: string, phrase: string): string | undefined {
  const normalized = phrase
    .split('*')
    .map((part) => escapeRegExp(normalizeText(part)))
    .join('[a-z0-9]*');
  if (!normalized) return undefined;

  return new RegExp(`(?:^| )(${normalized})(?= |$)`).exec(words)?.[1];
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

const QUOTED = /["„“”«»']([^"„“”«»']{2,})["„“”«»']/;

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

function findText(
  request: string,
  param: TextParam,
  world: CommandWorld,
  now: Date
): string | undefined {
  const quoted = QUOTED.exec(request);
  if (quoted?.[1]) return quoted[1].trim();

  let rest: string | undefined;
  const colon = request.indexOf(':');
  if (colon !== -1) rest = request.slice(colon + 1);

  if (rest === undefined) {
    for (const cue of param.cues ?? []) {
      const at = new RegExp(`\\b${escapeRegExp(cue)}\\s+`, 'i').exec(request);
      if (at) {
        rest = request.slice(at.index + at[0].length);
        break;
      }
    }
  }
  if (rest === undefined) return undefined;

  const clauses = rest
    .split(/[,;]/)
    .map((clause) => clause.trim())
    .filter(
      (clause) =>
        clause && !isDateClause(clause, now) && !isPersonClause(clause, world)
    );
  const text = clauses
    .map((clause) => withoutTrailingDate(clause, now))
    .join(', ')
    .replace(/[.!\s]+$/, '')
    .trim();
  return text || undefined;
}

function findParam(
  request: string,
  param: ParamSpec,
  world: CommandWorld,
  now: Date
): string | undefined {
  if (param.kind === 'choice') {
    return findChoice(normalizeText(request), world[param.source] ?? [])?.choice
      .id;
  }
  if (param.kind === 'date') {
    const found = findDate(foldText(request), now);
    return found ? isoDay(found.date) : undefined;
  }
  return findText(request, param, world, now);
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
  now: Date
): Scored {
  const words = normalizeText(request);
  const groups = command.keywords.filter((group) =>
    longestPhrase(words, group)
  ).length;

  const params: Record<string, string | undefined> = {};
  const missing: string[] = [];
  let found = 0;
  for (const param of command.params) {
    const value = findParam(request, param, world, now);
    params[param.name] = value;
    if (value !== undefined) found += 1;
    else if (param.required) missing.push(param.name);
  }

  const hints = (command.hints ?? []).some((hint) => findPhrase(words, hint));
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
  now: Date
): MatchResult {
  const scored = commands.map((command) =>
    scoreCommand(request, command, world, now)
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
