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
import type { DemoPerson, DemoText, DemoWorldPack } from './types';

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
  // The default cast's own addresses, plans and private facts that no name
  // rule reaches: a signature block, the register entry, a venue, a birthday.
  // The example customer (`seed/kira-day`) is a coffee roastery in this world,
  // with eight branches that have not started yet.
  { from: 'Bäckerei Steinbauer', to: 'Rösterei Steinbauer' },
  { from: 'baeckerei-steinbauer', to: 'roesterei-steinbauer' },
  { from: 'Bäckerei mit 11 Filialen', to: 'Kaffeerösterei mit 8 Filialen' },
  { from: 'Bakery with 11 stores', to: 'Coffee roastery with 8 stores' },
  { from: '10 Filialen, Wartung', to: '8 Filialen, Wartung' },
  { from: '10 branches, maintenance', to: '8 branches, maintenance' },
  { from: '12 Filialen ab Jänner', to: '8 Filialen ab Jänner' },
  { from: '12 branches from January', to: '8 branches from January' },
  { from: 'alle 12 Filialen', to: 'alle 8 Filialen' },
  { from: 'all 12 branches', to: 'all 8 branches' },
  { from: 'alle zwölf Filialen', to: 'alle acht Filialen' },
  { from: 'all twelve branches', to: 'all eight branches' },
  {
    from: 'Nutzungsstatistik der 4 Pilotfilialen + Angebot für 12 Filialen',
    to: 'Angebot für 8 Filialen',
  },
  {
    from: 'usage stats of the 4 pilot branches + proposal for 12 branches',
    to: 'proposal for 8 branches',
  },
  // A habit of the default company's user: said to a real person it reads as
  // a reproach.
  {
    from: 'Sie haben Donautal und Feldkirch jeweils erst nach über einer Woche nachgefasst.',
    to: 'Erinnert an Angebote, auf die noch eine Antwort aussteht.',
  },
  {
    from: 'You followed up with Donautal and Feldkirch only after more than a week.',
    to: 'Reminds you of offers still waiting for a reply.',
  },
  // The product's name where the page's text swap does not reach: editable
  // text and a dashboard's own frame.
  { from: 'Macro-Arbeitsbereich', to: 'KIRA-Arbeitsbereich' },
  { from: 'Rundgang durch Macro', to: 'Rundgang durch KIRA' },
  { from: 'Macro-Status', to: 'KIRA-Status' },
  { from: 'Projekte in Macro', to: 'Projekte in KIRA' },
  { from: 'Macro workspace', to: 'KIRA workspace' },
  { from: 'Tour of Macro', to: 'Tour of KIRA' },
  { from: 'your Macro status', to: 'your KIRA status' },
  { from: 'projects in Macro', to: 'projects in KIRA' },
  { from: 'Was Macro kann', to: 'Was KIRA kann' },
  { from: 'What Macro can do', to: 'What KIRA can do' },
  { from: 'im Macro Call', to: 'im KIRA Call' },
  { from: 'in a Macro Call', to: 'in a KIRA Call' },
  // Warmthunder's window labels; the brand's name swap takes `Macro` alone.
  { from: 'MACRO LIVE', to: 'KIRA LIVE' },
  { from: 'MACRO-DATEN', to: 'KIRA-DATEN' },
  { from: 'LIVE MACRO', to: 'LIVE KIRA' },
  { from: 'MACRO DATA', to: 'KIRA DATA' },
  // German
  { from: 'Büro München: Leopoldstraße 31, 80802 München\n', to: '' },
  { from: '\n\nSitz Wien · FN 512345 x · HG Wien · UID ATU 12345678', to: '' },
  // The footer of the demo mail's PDFs (`assets/email/documents.ts`).
  {
    from: ' · Mariahilfer Straße 47 · 1060 Wien · FN 512345a · UID ATU12345678 · IBAN AT61 5500 0000 0123 4567',
    to: '',
  },
  { from: ', Mariahilfer Straße 47, 1060 Wien', to: '' },
  { from: 'Mariahilfer Straße 47', to: '' },
  { from: '1060 Wien, Österreich', to: '' },
  { from: '1060 Wien', to: '' },
  { from: ', Mariahilfer Straße 123/4, 1060 Wien', to: '' },
  {
    from: 'Gilt für alle Standorte (Wien, München, Berlin)',
    to: 'Gilt für das ganze Team',
  },
  { from: 'Wien, Besprechungsraum „Schneeberg“', to: 'Besprechungsraum 1' },
  { from: ' · **Entschuldigt:** @lukas (Kundentermin Berlin)', to: '' },
  { from: ' im Heurigen „Zum Weinberg“ in Wien-Grinzing', to: '' },
  { from: ' im Heurigen Mayer am Pfarrplatz', to: '' },
  { from: ' im Heurigen in Grinzing', to: '' },
  { from: ' – Heuriger in Grinzing', to: '' },
  { from: 'Heuriger Zum Weinberg, Cobenzlgasse 15, 1190 Wien', to: '' },
  {
    from: 'Neuer Vietnamese am Naschmarkt',
    to: 'Neuer Vietnamese um die Ecke',
  },
  { from: 'Mit dem Büro in München', to: 'Mit dem neuen Standort' },
  { from: ' für das Team in Wien einstellen', to: ' für das Team einstellen' },
  { from: 'Backend-Entwicklung in Wien ist', to: 'Backend-Entwicklung ist' },
  { from: ' in Wien, München, Berlin und remote', to: '' },
  { from: '(Wien: Rezeption Mariahilfer Straße)', to: '(Rezeption)' },
  { from: 'Donnerstag in Wien, mit', to: 'Donnerstag, mit' },
  { from: 'Modellen in Graz', to: 'Modellen' },
  { from: 'Das Büro in Wien bleibt', to: 'Das Büro bleibt' },
  { from: '(Support Graz)', to: '(Support)' },
  { from: 'mit unserem CTO @max', to: 'mit @max' },
  { from: 'Büro Anna Steiner, 3. OG', to: 'Besprechungsraum, 3. OG' },
  { from: ' – Geburtstag von Anna', to: '' },
  { from: ' 🏃‍♀️', to: ' 🏃' },
  { from: 'Skiurlaub in Saalbach.', to: 'Urlaub.' },
  { from: 'Umzug in die neue Wohnung.', to: 'Nach Absprache.' },
  { from: 'Elternzeit-Übergang, bitte mit', to: 'Übergabe bitte mit' },
  { from: 'Laktoseintoleranz', to: 'Keine Hinweise' },
  { from: 'Nussallergie', to: 'Keine Hinweise' },
  { from: 'Begleitung: Martina', to: 'Mit Begleitung' },
  // Two seed keys, one person: no one covers or thanks oneself.
  {
    from: 'Jonas vertritt mich im Support',
    to: 'das Team vertritt mich im Support',
  },
  {
    from: 'Bereitschaft diese Woche: Jonas.',
    to: 'Bereitschaft diese Woche: ich.',
  },
  {
    from: 'damit Anna die Abrechnung vorbereiten kann',
    to: 'damit die Abrechnung vorbereitet werden kann',
  },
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
  { from: 'Munich office: Leopoldstraße 31, 80802 Munich, Germany\n', to: '' },
  {
    from: '\n\nRegistered office Vienna · FN 512345 x · Commercial Court Vienna · VAT ATU 12345678',
    to: '',
  },
  {
    from: ' · Mariahilfer Straße 47 · 1060 Vienna, Austria · FN 512345a · VAT ATU12345678 · IBAN AT61 5500 0000 0123 4567',
    to: '',
  },
  { from: ', Mariahilfer Straße 47, 1060 Vienna', to: '' },
  { from: ', Mariahilfer Straße 123/4, 1060 Vienna', to: '' },
  {
    from: 'Covers all sites (Vienna, Munich, Berlin)',
    to: 'Covers the whole team',
  },
  { from: 'Vienna, meeting room “Schneeberg”', to: 'Meeting room 1' },
  { from: ' · **Apologies:** @lukas (customer meeting in Berlin)', to: '' },
  {
    from: ' at the “Zum Weinberg” wine tavern in Vienna-Grinzing',
    to: '',
  },
  { from: ' at Heuriger Mayer am Pfarrplatz', to: '' },
  { from: ' at a Heuriger in Grinzing', to: '' },
  { from: ' – wine tavern in Grinzing', to: '' },
  {
    from: 'New Vietnamese place at Naschmarkt',
    to: 'New Vietnamese place around the corner',
  },
  { from: ' for the Vienna team', to: ' for the team' },
  {
    from: 'the Vienna market for backend engineers is tight',
    to: 'the market for backend engineers is tight',
  },
  { from: ' in Vienna, Munich, Berlin and remote', to: '' },
  { from: '(Vienna: reception at Mariahilfer Straße)', to: '(reception)' },
  { from: 'Thursday in Vienna, with', to: 'Thursday, with' },
  { from: 'with 8 models in Graz', to: 'with 8 models' },
  { from: '(support Graz)', to: '(support)' },
  { from: 'with our CTO @max', to: 'with @max' },
  { from: "Anna Steiner's office, 3rd floor", to: 'Meeting room, 3rd floor' },
  { from: ' – it is Anna’s birthday', to: '' },
  { from: 'Skiing holiday in Saalbach.', to: 'Holiday.' },
  { from: 'Moving to the new flat.', to: 'As agreed.' },
  {
    from: 'Parental leave handover, please align with',
    to: 'Handover, please align with',
  },
  { from: 'Lactose intolerance', to: 'No notes' },
  { from: 'Nut allergy', to: 'No notes' },
  { from: 'Plus-one: Martina', to: 'With a plus-one' },
  {
    from: 'Jonas covers support for me',
    to: 'the team covers support for me',
  },
  { from: 'On call this week: Jonas.', to: 'On call this week: me.' },
  { from: 'so Anna can prepare payroll', to: 'so payroll can be prepared' },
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

type Target = {
  first: string;
  name: string;
  email: string;
  phone: string;
  role: DemoText;
};

function targetOf(to: DemoWorldPack, from: DemoPerson): Target | undefined {
  const key = to.aliases[from.key] ?? from.key;
  const person = [...to.people, to.newHire].find((each) => each.key === key);
  return person
    ? {
        first: person.firstName,
        name: person.name,
        email: person.email,
        phone: person.phone,
        role: person.role,
      }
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

  // 1b. The default cast's phone numbers become the stand-in's.
  for (const { from, target } of people) {
    add(`${escapeRegExp(from.phone)}(?!\\d)`, () => target.phone);
  }

  // The signed-in user's phone line (the dial pad's) is the default
  // cast's first line.
  const viewerPhone = to.people[0]?.phone;
  if (viewerPhone) add('\\+43 1 555 0142(?!\\d)', () => viewerPhone);

  // 1c. A signature block ("**Name**" and the role on the next line) takes
  // the stand-in's public role, never the default person's title.
  for (const { from, target } of people) {
    add(
      `\\*\\*${escapeRegExp(from.name)}\\*\\*\\n${escapeRegExp(from.role[locale])}`,
      () => `**${target.name}**\n${target.role[locale]}`
    );
  }

  // The same on one line, as the offers' PDFs are signed.
  const viewer = people[0];
  if (viewer) {
    add(
      `${escapeRegExp(viewer.from.name)}, (?:Geschäftsführerin|Managing Director)`,
      () => `${viewer.target.name}, ${viewer.target.role[locale]}`
    );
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

/** The id of a person a list names, for a string or a `{ entityId }` reference. */
function listedPerson(
  entry: unknown,
  people: ReadonlySet<string>
): string | undefined {
  if (typeof entry === 'string') return people.has(entry) ? entry : undefined;
  const id = (entry as { entityId?: unknown } | null)?.entityId;
  return typeof id === 'string' && people.has(id) ? id : undefined;
}

function dedupeValue(value: unknown, people: ReadonlySet<string>): void {
  if (Array.isArray(value)) {
    // Two seed keys that one person stands in for list that person twice
    // (members, invitees, the users of a reaction): keep the first.
    const seen = new Set<string>();
    for (let index = 0; index < value.length; index += 1) {
      const id = listedPerson(value[index], people);
      if (id === undefined) continue;
      if (seen.has(id)) {
        value.splice(index, 1);
        index -= 1;
      } else seen.add(id);
    }
    for (const entry of value) dedupeValue(entry, people);
  } else if (value && typeof value === 'object') {
    for (const entry of Object.values(value)) dedupeValue(entry, people);
  }
}

/**
 * After a rewrite onto a pack with fewer people than the seeds' keys, lists
 * of people (members, invitees, reaction users, references) name each person
 * once. `people` holds the pack's user ids and mailboxes.
 */
export function dedupeStandIns(
  data: { tables: Record<string, unknown>; kv: Record<string, unknown> },
  people: ReadonlySet<string>
): void {
  dedupeValue(data.tables, people);
  dedupeValue(data.kv, people);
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

/** `data` with that done to every string in it, in place. */
export function runtimeWorldData<T>(data: T): T {
  return runtimeRewriter ? (rewriteValue(runtimeRewriter, data) as T) : data;
}
