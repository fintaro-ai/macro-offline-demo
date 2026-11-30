/**
 * Retrieval and the prompt for the local model: which workspace excerpts a
 * free-form question gets, how they are put in front of a small model, and
 * how its `[n]` citations become chips that open the cited item.
 *
 * The model is small (1.5B), so the prompt is strict: answer only from the
 * excerpts, say so when they do not cover it, invent no numbers, names or
 * dates. Budget for a 4096-token context: system ≈ 200 tokens, excerpts
 * ≤ 1800, history ≤ 500, answer ≤ 700.
 */
import type { DemoLocale } from '../../store/types';

export type RagSource = {
  id: string;
  /** `document`, `email`, `task`, `company`, … */
  kind: string;
  name: string;
  text: string;
  snippets: readonly string[];
  updatedAt?: string;
  /** The chip that opens the item (`<m-document-mention>…`). */
  chip: string;
};

export type RagTurn = { role: 'user' | 'assistant'; text: string };

export type RagMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

/** Characters per excerpt and in total (~4 characters a token). */
const EXCERPT_CHARS = 1100;
const CONTEXT_CHARS = 6400;
const HISTORY_TURNS = 2;
const HISTORY_CHARS = 900;
export const MAX_SOURCES = 5;

const STOP_WORDS = new Set(
  `aber alle allem allen aller alles als also am an ander andere anderen auch auf aus bei bin bis bist da damit dann das dass dein deine dem den der des dessen dich die dies diese diesem diesen dieser dir doch dort du durch ein eine einem einen einer eines er es etwas euch euer für gegen gibt hab habe haben hat hatte hier hin hinter ich ihm ihn ihnen ihr ihre im in ist ja jede jedem jeden jeder jetzt kann kannst kein keine können könnte mach mache machen man mein meine mich mir mit muss müssen nach nicht nichts noch nun nur ob oder ohne sehr sein seine sich sie sind so soll sollte sonst über um und uns unser unter vom von vor wann war waren was weil welche welcher wenn wer werde werden wie wieder will wir wird wo wurde zu zum zur zwischen bitte gerne mal kurz fasse zusammen erkläre sag sage zeig zeige schreib schreibe welche welches wieviel wieviele viele
a about all also am an and any are as at be been but by can could did do does for from had has have how i if in into is it its me my no not of on or our please show tell than that the their them then there these they this to us was we were what when where which who why will with would you your summarize summary explain give list`.split(
    /\s+/
  )
);

function fold(value: string): string {
  return value
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '');
}

/**
 * The words of a question worth searching for, most specific first: names
 * and numbers before long words before the rest; no stop words.
 */
export function keywordsOf(question: string, limit = 4): string[] {
  const words = question
    .replace(/<[^>]+>/g, ' ')
    .match(/[\p{L}\p{N}][\p{L}\p{N}.\-/]*[\p{L}\p{N}]|[\p{L}\p{N}]{2,}/gu);
  if (!words) return [];
  const seen = new Set<string>();
  const scored: { word: string; score: number; index: number }[] = [];
  for (const [index, word] of words.entries()) {
    const key = fold(word);
    if (key.length < 3 || STOP_WORDS.has(key) || seen.has(key)) continue;
    seen.add(key);
    const capitalized = /^\p{Lu}/u.test(word) && index > 0;
    const numeric = /\d/.test(word);
    scored.push({
      word,
      score:
        (capitalized ? 3 : 0) +
        (numeric ? 2 : 0) +
        Math.min(word.length, 12) / 6,
      index,
    });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.word);
}

/**
 * Asks `search` for the whole question and then for its keywords, merging
 * the results by id in first-seen order (the search engine ANDs terms, so a
 * long question alone finds little).
 */
export function gatherSources<T extends { id: string }>(
  question: string,
  search: (query: string, limit: number) => readonly T[],
  limit = MAX_SOURCES
): T[] {
  const found = new Map<string, { item: T; hits: number; first: number }>();
  const queries = [question, ...keywordsOf(question)];
  let order = 0;
  for (const query of queries) {
    let results: readonly T[] = [];
    try {
      results = search(query, limit * 2);
    } catch (error) {
      console.warn('[demo] local AI retrieval failed', error);
    }
    for (const item of results) {
      const known = found.get(item.id);
      if (known) known.hits += 1;
      else found.set(item.id, { item, hits: 1, first: order++ });
    }
  }
  return [...found.values()]
    .sort((a, b) => b.hits - a.hits || a.first - b.first)
    .slice(0, limit)
    .map((entry) => entry.item);
}

function plain(value: string): string {
  return value
    .replace(/<\/?macro_em>/g, '')
    .replace(/<m-[a-z-]+>(.*?)<\/m-[a-z-]+>/gs, (_match, body: string) => {
      try {
        const data = JSON.parse(body) as Record<string, unknown>;
        return String(data.documentName ?? data.displayName ?? data.name ?? '');
      } catch {
        return '';
      }
    })
    .replace(/[#*_`>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const KIND_LABELS: Record<string, { de: string; en: string }> = {
  document: { de: 'Dokument', en: 'Document' },
  task: { de: 'Aufgabe', en: 'Task' },
  email: { de: 'E-Mail', en: 'Email' },
  channel: { de: 'Kanal', en: 'Channel' },
  channelMessage: { de: 'Nachricht', en: 'Message' },
  project: { de: 'Projekt', en: 'Project' },
  initiative: { de: 'Projekt', en: 'Project' },
  call: { de: 'Anruf', en: 'Call' },
  company: { de: 'Firma (CRM)', en: 'Company (CRM)' },
  contact: { de: 'Kontakt (CRM)', en: 'Contact (CRM)' },
  calendarEvent: { de: 'Termin', en: 'Event' },
  agentSession: { de: 'KI-Unterhaltung', en: 'AI conversation' },
  chat: { de: 'Chat', en: 'Chat' },
};

function dateOf(locale: DemoLocale, iso: string | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale === 'de' ? 'de-AT' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/** One excerpt: the snippets that matched first, then the item's text. */
export function excerptOf(source: RagSource, chars = EXCERPT_CHARS): string {
  const parts = [...source.snippets.map(plain), plain(source.text)].filter(
    Boolean
  );
  let excerpt = '';
  for (const part of parts) {
    if (excerpt.includes(part)) continue;
    excerpt = excerpt ? `${excerpt} … ${part}` : part;
    if (excerpt.length >= chars) break;
  }
  return excerpt.length > chars ? `${excerpt.slice(0, chars - 1)}…` : excerpt;
}

export type PromptContext = {
  locale: DemoLocale;
  now: Date;
  viewer: { name: string; role: string };
  company: string;
  question: string;
  history: readonly RagTurn[];
  sources: readonly RagSource[];
};

function systemPrompt(context: PromptContext): string {
  const day = new Intl.DateTimeFormat(
    context.locale === 'de' ? 'de-AT' : 'en-GB',
    {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }
  ).format(context.now);
  if (context.locale === 'de') {
    return [
      `Du bist Macro, der KI-Assistent von ${context.company} (Wien). Heute ist ${day}.`,
      `Du sprichst mit ${context.viewer.name} (${context.viewer.role}). Antworte auf Deutsch, in der Sie-Form, knapp und sachlich, in Markdown.`,
      'Nutze nur die AUSZÜGE. Steht die Antwort nicht darin, sage das offen. Erfinde keine Zahlen, Namen, Beträge oder Termine.',
      'Belege Aussagen mit der Nummer des Auszugs in eckigen Klammern, z. B. [1] oder [2].',
    ].join('\n');
  }
  return [
    `You are Macro, the AI assistant of ${context.company} (Vienna). Today is ${day}.`,
    `You are talking to ${context.viewer.name} (${context.viewer.role}). Answer in English, concisely and factually, in Markdown.`,
    'Use only the EXCERPTS. If they do not contain the answer, say so plainly. Never invent numbers, names, amounts or dates.',
    'Cite statements with the excerpt number in square brackets, e.g. [1] or [2].',
  ].join('\n');
}

function excerptsBlock(context: PromptContext): string {
  let remaining = CONTEXT_CHARS;
  const lines: string[] = [];
  for (const [index, source] of context.sources.entries()) {
    if (remaining <= 200) break;
    const label = KIND_LABELS[source.kind]?.[context.locale] ?? source.kind;
    const date = dateOf(context.locale, source.updatedAt);
    const head = `[${index + 1}] ${label} „${source.name}“${date ? ` (${date})` : ''}:`;
    const body = excerptOf(
      source,
      Math.min(EXCERPT_CHARS, remaining - head.length)
    );
    remaining -= head.length + body.length;
    lines.push(`${head} ${body}`);
  }
  if (lines.length) return lines.join('\n');
  return context.locale === 'de'
    ? '(keine passenden Auszüge)'
    : '(no matching excerpts)';
}

/** The chat messages for one local turn. */
export function buildMessages(context: PromptContext): RagMessage[] {
  const history = context.history.slice(-HISTORY_TURNS * 2).map((turn) => ({
    role: turn.role,
    content:
      turn.text.length > HISTORY_CHARS / 2
        ? `${plain(turn.text).slice(0, HISTORY_CHARS / 2)}…`
        : plain(turn.text),
  }));
  const label =
    context.locale === 'de'
      ? { excerpts: 'AUSZÜGE', question: 'FRAGE' }
      : { excerpts: 'EXCERPTS', question: 'QUESTION' };
  return [
    { role: 'system', content: systemPrompt(context) },
    ...history,
    {
      role: 'user',
      content: `${label.excerpts}:\n${excerptsBlock(context)}\n\n${label.question}: ${plain(context.question)}`,
    },
  ];
}

/**
 * Turns streamed model text into agent Markdown: `[n]` becomes the chip of
 * source n (a citation split across chunks waits for its `]`), unknown
 * numbers are dropped. Records which sources were cited.
 */
export class CitationStream {
  readonly cited = new Set<number>();
  private pending = '';

  constructor(private readonly sources: readonly RagSource[]) {}

  push(delta: string): string {
    this.pending += delta;
    const open = this.pending.lastIndexOf('[');
    const close = this.pending.lastIndexOf(']');
    let ready = this.pending;
    // Hold back an unfinished `[12` (but never more than a few characters).
    if (open > close && this.pending.length - open <= 4) {
      ready = this.pending.slice(0, open);
      this.pending = this.pending.slice(open);
    } else {
      this.pending = '';
    }
    return this.replace(ready);
  }

  flush(): string {
    const rest = this.replace(this.pending);
    this.pending = '';
    return rest;
  }

  /** The last character emitted, to space a chip that starts a chunk. */
  private last = '';

  private replace(text: string): string {
    const out = text.replace(
      /(\s?)\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\]/g,
      (_match, space: string, list: string, offset: number) => {
        const before = space || (offset > 0 ? text[offset - 1] : this.last);
        const chips = list
          .split(',')
          .map((value) => Number(value.trim()))
          .filter((n) => n >= 1 && n <= this.sources.length)
          .filter((n) => {
            const fresh = !this.cited.has(n);
            this.cited.add(n);
            return fresh;
          })
          .map((n) => this.sources[n - 1]?.chip ?? '');
        // An unknown or repeated citation goes, with the space before it.
        if (!chips.length) return '';
        return `${space || (before && !/\s/.test(before) ? ' ' : '')}${chips.join(' ')}`;
      }
    );
    if (out) this.last = out.at(-1) ?? this.last;
    return out;
  }
}

/** The closing "Sources" line: cited sources, else every source given. */
export function sourcesLine(
  locale: DemoLocale,
  sources: readonly RagSource[],
  cited: ReadonlySet<number>
): string {
  const used = cited.size
    ? sources.filter((_source, index) => cited.has(index + 1))
    : sources;
  if (!used.length) return '';
  const label = locale === 'de' ? 'Quellen' : 'Sources';
  return `\n\n**${label}:** ${used.map((source) => source.chip).join(' ')}`;
}
