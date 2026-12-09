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

/**
 * Place words and plans of the default company that would be invented for
 * another one: its second office, its home town and its colleagues' towns.
 * Literal phrase, then the neutral wording that replaces it; `capital` marks
 * a replacement that starts with a capital where a sentence begins. Longer
 * phrases come before the shorter ones they contain (single pass, first
 * match wins). External customers, venues and trade fairs are not listed:
 * they stay where they are.
 */
const SITE_PHRASES: readonly {
  from: string;
  to: string;
  capital?: boolean;
}[] = [
  // German
  {
    from: 'IT-Ausstattung Büro München',
    to: 'IT-Ausstattung für den neuen Standort',
  },
  {
    from: 'Gewerbeanmeldung Zweigniederlassung München',
    to: 'Gewerbeanmeldung für den neuen Standort',
  },
  { from: 'für die Niederlassung München', to: 'für den neuen Standort' },
  { from: 'das Büro in München', to: 'einen neuen Standort' },
  { from: 'Das Büro München', to: 'Der neue Standort' },
  { from: 'Büro München', to: 'neuer Standort', capital: true },
  { from: 'büro-münchen', to: 'neuer-standort' },
  { from: 'Mietvertrag Leopoldstraße', to: 'Mietvertrag' },
  { from: 'Account Executive München', to: 'Account Executive' },
  { from: 'Stellen für München', to: 'Stellen für den neuen Standort' },
  { from: 'Aus München: ', to: 'Update: ' },
  { from: 'unterwegs – München', to: 'unterwegs' },
  { from: 'ist Geschäftsführerin der', to: 'arbeitet bei' },
  { from: 'Support Engineer Graz', to: 'Support Engineer' },
  { from: 'die zwei neuen Kolleginnen', to: 'die zwei neuen Teammitglieder' },
  { from: 'Budget, München,', to: 'Budget, neuer Standort,' },
  { from: 'wie steht München', to: 'wie steht der neue Standort' },
  { from: ' München bekommt seine Box Donnerstag per Post.', to: '' },
  { from: ' in Wien an der Rezeption', to: ' an der Rezeption' },
  { from: ' im Vertrieb in Wien', to: ' im Vertrieb' },
  { from: 'eine Woche in Wien, um', to: 'eine Woche vor Ort, um' },
  { from: 'Zweites Büro in Berlin prüfen', to: 'Weiteren Standort prüfen' },
  { from: 'für alle aus Berlin, Brno und Linz', to: 'für alle, die anreisen' },
  { from: 'aus Brno', to: 'aus dem Home-Office' },
  { from: 'in Brno.', to: 'unterwegs.' },
  { from: 'Brno (remote)', to: 'Remote' },
  { from: 'im Prater', to: 'im Park' },
  { from: 'Fortbildung ITIL in Graz', to: 'Fortbildung ITIL' },
  { from: 'dem Support in Graz', to: 'dem Support' },
  { from: 'Kaffeevollautomat in Graz', to: 'Kaffeevollautomat' },
  { from: 'Location in Wien buchen', to: 'Location buchen' },
  { from: ' in Wien-Grinzing', to: '' },
  { from: 'Büro Wien, Raum Kahlenberg', to: 'Büro, Besprechungsraum 1' },
  { from: 'Büro Wien, Raum Leopoldsberg', to: 'Büro, Besprechungsraum 2' },
  {
    from: 'Besprechungsraum Kahlenberg, Mariahilfer Straße 88, 1070 Wien',
    to: 'Besprechungsraum 1',
  },
  { from: 'Büro Wien', to: 'Büro' },
  { from: 'Arbeitszeiten Wien', to: 'Arbeitszeiten' },
  { from: 'Gesprächszeiten Wien', to: 'Gesprächszeiten' },
  { from: 'Interviewzeiten Berlin', to: 'Interviewzeiten' },
  { from: 'Support-Sprechstunde Berlin', to: 'Support-Sprechstunde' },
  { from: 'Sprechstunde aus Berlin, an', to: 'An' },
  { from: 'Build-Server Wien', to: 'Build-Server' },
  // English
  { from: 'Munich branch office', to: 'new site' },
  { from: 'Munich branch', to: 'new site' },
  { from: 'The Munich office', to: 'The new site' },
  { from: 'Munich office', to: 'new site', capital: true },
  { from: 'munich-office', to: 'new-site' },
  { from: 'the Leopoldstraße lease', to: 'the lease' },
  { from: 'Account Executive Munich', to: 'Account Executive' },
  { from: 'Munich roles', to: 'new roles' },
  { from: 'From Munich: ', to: 'Update: ' },
  { from: 'is the CEO of', to: 'works at' },
  { from: 'Support Engineer Graz', to: 'Support Engineer' },
  { from: 'budget, Munich,', to: 'budget, new site,' },
  { from: 'how is Munich going', to: 'how is the new site going' },
  { from: ' Munich gets its box by post on Thursday.', to: '' },
  { from: ' at reception in Vienna', to: ' at reception' },
  { from: 'joins Sales in Vienna', to: 'joins Sales' },
  { from: 'a week in Vienna in January', to: 'a week on site in January' },
  { from: 'Evaluate a second office in Berlin', to: 'Evaluate another site' },
  {
    from: 'everyone from Berlin, Brno and Linz',
    to: 'everyone who travels in',
  },
  { from: 'from Brno', to: 'from the home office' },
  { from: 'be in Brno then', to: 'be away then' },
  { from: 'in the Prater', to: 'in the park' },
  { from: 'ITIL training in Graz', to: 'ITIL training' },
  { from: 'the support team in Graz', to: 'the support team' },
  { from: 'The coffee machine in Graz', to: 'The coffee machine' },
  { from: 'book a venue in Vienna', to: 'book a venue' },
  { from: ' in Vienna-Grinzing', to: '' },
  { from: 'Vienna office, room Kahlenberg', to: 'Office, meeting room 1' },
  { from: 'Vienna office, room Leopoldsberg', to: 'Office, meeting room 2' },
  {
    from: 'Kahlenberg meeting room, Mariahilfer Straße 88, 1070 Vienna',
    to: 'Meeting room 1',
  },
  { from: 'Vienna office', to: 'office', capital: true },
  { from: 'Working hours Vienna', to: 'Working hours' },
  { from: 'Meeting hours Vienna', to: 'Meeting hours' },
  { from: 'Interview hours Berlin', to: 'Interview hours' },
  { from: 'Support desk Berlin', to: 'Support desk' },
  { from: 'Run from Berlin, closed', to: 'Closed' },
  { from: 'Vienna build server', to: 'Build server' },
];

/** Whether a sentence (or the text) starts at `offset`. */
function startsSentence(input: string, offset: number): boolean {
  return (
    offset === 0 ||
    /(?:[.!?]\s+|\n\s*)$/.test(input.slice(Math.max(0, offset - 4), offset))
  );
}

function capitalized(text: string): string {
  return `${text.charAt(0).toLocaleUpperCase()}${text.slice(1)}`;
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

  const byFull = new Map<string, Target>();
  for (const { from, target } of people) {
    byFull.set(from.name, target);
    if (from.firstName === 'Maximilian') {
      byFull.set(`Max ${from.lastName}`, target);
    }
  }
  const fullNames = [...byFull.keys()].sort((a, b) => b.length - a.length);

  const byFirst = new Map<string, Target>();
  for (const { from, target } of people) {
    byFirst.set(from.firstName, target);
    if (from.firstName === 'Maximilian') byFirst.set('Max', target);
  }
  const firsts = [...byFirst.keys()].sort((a, b) => b.length - a.length);

  const surnames = people
    .filter(({ from }) => from.lastName)
    .map(({ from }) => from.lastName)
    .sort((a, b) => b.length - a.length);
  const bySurname = new Map(
    people.map((entry) => [entry.from.lastName, entry.target])
  );
  const surnameOf = (text: string): Target | undefined =>
    bySurname.get(surnames.find((surname) => text.endsWith(surname)) ?? '');

  // 2. Salutations with a title and surname: no gender or surname is carried
  // over, and "Liebe"/"Lieber" (gendered) becomes the neutral "Hallo".
  if (surnames.length) {
    const surname = surnames.map(escapeRegExp).join('|');
    add(`[Ss]ehr geehrte[r]? (?:Frau|Herr) (?:${surname})`, (text) => {
      const target = surnameOf(text);
      if (!target) return text;
      return `${text.startsWith('S') ? 'Guten' : 'guten'} Tag ${target.first}`;
    });
    add(`Liebe[r]? (?:Frau|Herr) (?:${surname})`, (text) => {
      const target = surnameOf(text);
      return target ? `Hallo ${target.first}` : text;
    });
    add(`[Dd]ear (?:Ms|Mr|Mrs|Mx)\\.? (?:${surname})`, (text) => {
      const target = surnameOf(text);
      if (!target) return text;
      return `${text.startsWith('D') ? 'Dear' : 'dear'} ${target.first}`;
    });
  }

  // 2b. A gendered noun, a role or a pronoun that went with a renamed person
  // names no one for the pack: "Meine Kollegin Sophie Wagner, Leiterin
  // Vertrieb DACH, übernimmt" becomes "Jens übernimmt", "Michael aus dem
  // Customer Success" becomes "Michael", "Jonas, er betreut" repeats the
  // name. Deterministic and without a gender field: the pack's people state
  // none.
  if (fullNames.length) {
    const names = [...fullNames, ...firsts].map(escapeRegExp).join('|');
    const titled = surnames.length
      ? `(?:Frau|Herrn?|Ms|Mr) (?:${surnames.map(escapeRegExp).join('|')})|`
      : '';
    const person = `(?:${titled}${names})\\b`;
    const colleague =
      '(?:[Mm]eine Kollegin|[Mm]ein Kollege|[Uu]nsere Kollegin|[Uu]nser Kollege|[Mm]y colleague|[Oo]ur colleague) ';
    const claim =
      ' aus dem Customer Success| aus unserer Buchhaltung| from Customer Success| from our accounts team| \\((?:Vertrieb|Customer Success|sales|customer success)\\)|, (?:Leiterin|Leitung) Vertrieb DACH,?|, Head of Sales DACH,?';
    const bare = new RegExp(`^${colleague}|(?:${claim})$`, 'g');
    add(
      `(?:${colleague})${person}(?:${claim})?|${person}(?:${claim})`,
      (text) => rewriter.text(text.replace(bare, ''))
    );

    // The site lead of a second office is a plan of the default company.
    const lead = '(?: übernimmt die Standortleitung| takes over as site lead)';
    add(`, ${person}${lead}`, () => '');
    add(`${person}${lead}\\. `, () => '');

    // "Bitte mit Jonas abstimmen, er betreut": the pronoun gives way to the
    // renamed person's name.
    add(`${person}(?: [a-zäöüß]+)?, (?:er|sie|he|she) `, (text) => {
      const head = text.replace(/, (?:er|sie|he|she) $/, '');
      const name = head.replace(/ [a-zäöüß]+$/, '');
      return `${rewriter.text(head)} – ${rewriter.text(name)} `;
    });
  }

  // 2c. A title with a surname.
  if (surnames.length) {
    const surname = surnames.map(escapeRegExp).join('|');
    add(
      `(?:Frau|Herrn?|Ms|Mr|Mrs)\\.? (?:${surname})`,
      (text) => surnameOf(text)?.first ?? text
    );
  }

  // 3. Full names, longest first ("Maximilian Gruber" before "Maximilian").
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

  // 4b. Places and plans of the default company that would be invented for
  // another one: neutral wording instead (`SITE_PHRASES`).
  for (const phrase of SITE_PHRASES) {
    add(escapeRegExp(phrase.from), (_text, offset, input) =>
      phrase.capital && startsSentence(input, offset)
        ? capitalized(phrase.to)
        : phrase.to
    );
  }

  // The signed-in user's booking page names the role of the default cast's
  // managing director: the pack's public role stands there.
  const viewerRole = to.people[0]?.role[locale];
  if (viewerRole) {
    add('Geschäftsführerin\\. Buchen', () => `${viewerRole}. Buchen`);
    add('Managing Director\\. Book', () => `${viewerRole}. Book`);
  }

  // 5. The organization and its domain.
  add(
    `(?:${escapeRegExp(source.teamName)}|Alpenblick GmbH)(?: in| ·) (?:Wien|Vienna)`,
    () => teamName
  );
  add(
    `${escapeRegExp(source.teamName)}|Alpenblick GmbH|Alpenblick Software`,
    () => teamName
  );
  add('Alpenblick Cloud', () => platform);
  add(escapeRegExp(source.domain), () => to.domain);
  add('ALPENBLICK|Alpenblick', () => teamName);
  add('alpenblick', () => to.team.key);

  // Task numbers and the branches named after them: "ALP-110", "alp-110".
  const oldPrefix = source.taskPrefix;
  const newPrefix = to.team.taskPrefix;
  add(`\\b${escapeRegExp(oldPrefix)}-\\d+`, (text) =>
    text.replace(oldPrefix, newPrefix)
  );
  add(`\\b${escapeRegExp(oldPrefix.toLowerCase())}-\\d+`, (text) =>
    text.replace(oldPrefix.toLowerCase(), newPrefix.toLowerCase())
  );

  // 6. First names, with a German genitive `s`: "Lena" and "Lenas"; a
  // "Liebe Lena" salutation becomes the neutral "Hallo Gabriel".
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

  // Two old people who share one seat in the pack turn "Tobias oder Jonas"
  // into "Michael oder Michael": say it once.
  const newNames = [
    ...new Set(people.flatMap(({ target }) => [target.name, target.first])),
  ]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join('|');
  const twice = new RegExp(
    `\\b(${newNames})(?: (?:oder|or|und|and) )\\1\\b`,
    'g'
  );

  const rewriter: WorldRewriter = {
    applies: (value) => probe.test(value),
    text: (value) =>
      value
        .replace(combined, (match: string, ...rest: unknown[]) => {
          const offset = rest[rest.length - 2] as number;
          const input = rest[rest.length - 1] as string;
          const rule = rules.find((candidate) => candidate.whole.test(match));
          return rule ? rule.replace(match, offset, input) : match;
        })
        .replace(twice, '$1'),
  };
  return rewriter;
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
