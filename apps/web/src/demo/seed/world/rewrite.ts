/**
 * Turns the default cast's words into another pack's: the names, mail
 * addresses and the organization that the seeds and a few texts wrote
 * literally. One ordered, single-pass table (longest and most specific
 * first, so a replaced word is never matched again), used twice: once over
 * a freshly seeded world (`rewriteWorld`, idempotent because the result
 * holds none of the old words) and once for strings the app builds while it
 * runs (`runtimeWorldText`, called from the i18n `t()` mount).
 *
 * Pure and free of the demo's runtime, so the startup bundle can import it.
 */
import type { DemoLocale } from '../../store/types';
import type { DemoPerson, DemoWorldPack } from './types';

export type WorldRewriter = {
  /** The text with the old cast's words replaced. */
  text(value: string): string;
  /** A cheap test: whether the text holds a word to replace. */
  applies(value: string): boolean;
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The word after which a German genitive takes an apostrophe instead of an `s`. */
function germanGenitive(name: string): string {
  return /[sxzß]$/i.test(name) ? `${name}'` : `${name}s`;
}

/** "Max" is also a plan name: leave it where a plan, tier or seat is meant. */
function isPlanContext(text: string, offset: number, length: number): boolean {
  const before = text.slice(Math.max(0, offset - 14), offset);
  const after = text.slice(offset + length, offset + length + 12);
  return (
    /(?:Claude|Plan|Tarif|Stufe|Tier|Seat|Sitz|Paket|auf|zu|to)\s+$/i.test(
      before
    ) || /^[\s-]*(?:Plan|Tarif|Stufe|Tier|Seat|Sitz|Paket|-Lizenz)/i.test(after)
  );
}

type Target = { first: string; name: string; email: string };

function targetOf(to: DemoWorldPack, from: DemoPerson): Target | undefined {
  const key = to.aliases[from.key] ?? from.key;
  const person = [...to.people, to.newHire].find((each) => each.key === key);
  return person
    ? { first: person.firstName, name: person.name, email: person.email }
    : undefined;
}

/**
 * The rewriter that turns `to.rewrite.from`'s words into `to`'s. `locale`
 * picks the wording of a replaced product name.
 */
export function createRewriter(
  to: DemoWorldPack,
  locale: DemoLocale
): WorldRewriter | undefined {
  const source = to.rewrite?.from;
  if (!source) return undefined;

  const teamName = to.team.name;
  const platform =
    locale === 'de' ? `${teamName}-Plattform` : `${teamName} platform`;

  type Rule = {
    pattern: string;
    whole: RegExp;
    replace: (text: string, offset: number, input: string) => string;
  };
  const rules: Rule[] = [];
  const add = (
    pattern: string,
    replace: (text: string, offset: number, input: string) => string
  ): void => {
    rules.push({ pattern, whole: new RegExp(`^(?:${pattern})$`), replace });
  };

  const people = source.people
    .map((from) => ({ from, target: targetOf(to, from) }))
    .filter(
      (entry): entry is { from: DemoPerson; target: Target } =>
        entry.target !== undefined
    );

  // 1. Mail addresses: the old person's mailbox becomes the stand-in's.
  for (const { from, target } of people) {
    add(escapeRegExp(from.email), () => target.email);
  }

  // 2. Salutations with a title and surname: no gender or surname is carried over.
  const surnames = people
    .filter(({ from }) => from.lastName)
    .map(({ from }) => from.lastName)
    .sort((a, b) => b.length - a.length);
  const bySurname = new Map(
    people.map((entry) => [entry.from.lastName, entry.target])
  );
  const surnameOf = (text: string): Target | undefined =>
    bySurname.get(surnames.find((surname) => text.endsWith(surname)) ?? '');
  if (surnames.length) {
    const surname = surnames.map(escapeRegExp).join('|');
    add(`Sehr geehrte[r]? (?:Frau|Herr) (?:${surname})`, (text) => {
      const target = surnameOf(text);
      return target ? `Guten Tag ${target.first}` : text;
    });
    add(`Dear (?:Ms|Mr|Mrs|Mx)\\.? (?:${surname})`, (text) => {
      const target = surnameOf(text);
      return target ? `Dear ${target.first}` : text;
    });
    add(
      `(?:Frau|Herr|Ms|Mr|Mrs)\\.? (?:${surname})`,
      (text) => surnameOf(text)?.first ?? text
    );
  }

  // 3. Full names, longest first ("Maximilian Gruber" before "Maximilian").
  const byFull = new Map<string, Target>();
  for (const { from, target } of people) {
    byFull.set(from.name, target);
    if (from.firstName === 'Maximilian') {
      byFull.set(`Max ${from.lastName}`, target);
    }
  }
  const fullNames = [...byFull.keys()].sort((a, b) => b.length - a.length);
  if (fullNames.length) {
    add(
      fullNames.map(escapeRegExp).join('|'),
      (text) => byFull.get(text)?.name ?? text
    );
  }

  // 4. Claims about the default company that would be invented for another:
  // its headcount, its offices and its home town.
  add(
    '(?:alle )?38 Kolleginnen und Kollegen in Wien, München und Berlin',
    () => 'das ganze Team'
  );
  add(
    '(?:all )?38 colleagues in Vienna, Munich and Berlin',
    () => 'the whole team'
  );
  add(
    'Wiener Unternehmen, Hosting in Deutschland, 38 Mitarbeitende',
    () => 'Unternehmen, Hosting in Deutschland'
  );
  add(
    'Viennese company, hosting in Germany, 38 people',
    () => 'Company, hosting in Germany'
  );

  // 5. The organization and its domain.
  add(`${escapeRegExp(source.teamName)}|Alpenblick GmbH`, () => teamName);
  add('Alpenblick Cloud', () => platform);
  add(escapeRegExp(source.domain), () => to.domain);
  add('ALPENBLICK|Alpenblick', () => teamName);
  add('alpenblick', () => to.team.key);

  // 6. First names, with a German genitive `s`: "Lena" and "Lenas"; a
  // "Liebe Lena" salutation becomes the neutral "Hallo Gabriel".
  const byFirst = new Map<string, Target>();
  for (const { from, target } of people) {
    byFirst.set(from.firstName, target);
    if (from.firstName === 'Maximilian') byFirst.set('Max', target);
  }
  const firsts = [...byFirst.keys()].sort((a, b) => b.length - a.length);
  if (firsts.length) {
    add(
      `(?:Liebe[r]? )?(?:${firsts.join('|')})s?\\b`,
      (text, offset, input) => {
        const greeting = /^Liebe[r]? /.exec(text);
        const rest = greeting ? text.slice(greeting[0].length) : text;
        const base = firsts.find((first) => rest.startsWith(first));
        const target = base ? byFirst.get(base) : undefined;
        if (!base || !target) return text;
        if (base === 'Max' && isPlanContext(input, offset, text.length)) {
          return text;
        }
        const name =
          rest.length > base.length
            ? germanGenitive(target.first)
            : target.first;
        return greeting ? `Hallo ${name}` : name;
      }
    );
  }

  // 6b. A first name in lowercase inside a booking slug ("lena-und-jonas") or
  // a branch prefix ("david/portal"): the keys and handles that stay as they are
  // never have a second name or a slash after them.
  if (firsts.length) {
    const lower = new Map<string, string>();
    for (const first of firsts) {
      const target = byFirst.get(first);
      if (target) lower.set(first.toLowerCase(), target.first.toLowerCase());
    }
    const names = [...lower.keys()].join('|');
    const branchNames = [...lower.keys()].filter((name) => name !== 'max');
    const swap = (text: string): string =>
      text.replace(/\p{Ll}+/gu, (word) => lower.get(word) ?? word);
    add(`(?:${names})-(?:und|and)-(?:${names})\\b`, swap);
    add(`(?<![A-Za-z0-9.@/_-])(?:${branchNames.join('|')})/`, swap);
  }

  // 7. A surname left on its own, unless a capitalized word stands before it:
  // "Sandra Gruber", "Elektro Huber OG" and "Heurigen Mayer" are external
  // people and businesses that only share the name.
  if (surnames.length) {
    add(
      `\\b(?:${surnames.map(escapeRegExp).join('|')})\\b`,
      (text, offset, input) =>
        /\p{Lu}\p{L}+ $/u.test(input.slice(Math.max(0, offset - 24), offset))
          ? text
          : (bySurname.get(text)?.first ?? text)
    );
  }

  const pattern = rules.map((rule) => `(?:${rule.pattern})`).join('|');
  const combined = new RegExp(pattern, 'g');
  const probe = new RegExp(pattern);

  return {
    applies: (value) => probe.test(value),
    text: (value) =>
      value.replace(combined, (match: string, ...rest: unknown[]) => {
        const offset = rest[rest.length - 2] as number;
        const input = rest[rest.length - 1] as string;
        const rule = rules.find((candidate) => candidate.whole.test(match));
        return rule ? rule.replace(match, offset, input) : match;
      }),
  };
}

function rewriteKeys(
  rewriter: WorldRewriter,
  object: Record<string, unknown>
): void {
  for (const key of Object.keys(object)) {
    if (!rewriter.applies(key)) continue;
    const renamed = rewriter.text(key);
    if (renamed === key) continue;
    const value = object[key];
    delete object[key];
    if (!(renamed in object)) object[renamed] = value;
  }
}

function rewriteValue(rewriter: WorldRewriter, value: unknown): unknown {
  if (typeof value === 'string') {
    // Pictures embedded as data URLs hold no names worth rewriting.
    if (value.startsWith('data:') || !rewriter.applies(value)) return value;
    return rewriter.text(value);
  }
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      value[index] = rewriteValue(rewriter, value[index]);
    }
    return value;
  }
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    for (const key of Object.keys(object)) {
      object[key] = rewriteValue(rewriter, object[key]);
    }
    rewriteKeys(rewriter, object);
    return object;
  }
  return value;
}

/** Rewrites every string (and key) of a seeded world's tables and kv in place. */
export function rewriteWorldData(
  rewriter: WorldRewriter,
  data: { tables: Record<string, unknown>; kv: Record<string, unknown> }
): void {
  rewriteValue(rewriter, data.tables);
  rewriteValue(rewriter, data.kv);
}

let runtimeRewriter: WorldRewriter | undefined;

/** Sets the rewriter for strings built while the app runs; `undefined` for none. */
export function setRuntimeWorldRewriter(
  rewriter: WorldRewriter | undefined
): void {
  runtimeRewriter = rewriter;
}

/** `text` with the default cast's words replaced, when a pack with its own cast is active. */
export function runtimeWorldText(text: string): string {
  const rewriter = runtimeRewriter;
  return rewriter?.applies(text) ? rewriter.text(text) : text;
}
