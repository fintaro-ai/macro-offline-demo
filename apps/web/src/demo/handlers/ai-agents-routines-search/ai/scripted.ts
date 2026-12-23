/**
 * The scripted provider: prepared answers that read the workspace. A router
 * picks an intent from the prompt (German or English), the answer searches
 * and reads real demo items with the agent's tools, and the text cites what
 * it found as chips. Every answer is built from the store at the time of the
 * turn, so it names items that exist and opens them.
 */

import {
  type DayStanding,
  type KiraDay,
  kiraDay,
} from '../../../seed/kira-day';
import { DAY_SMALL_TALK } from '../../../seed/kira-day/assistant';
import { dayState } from '../../../seed/kira-day/state';
import {
  DEMO_COMPANIES,
  DEMO_PACK,
  DEMO_VIEWER,
  type DemoCompany,
  findDemoPerson,
} from '../../../seed/world';
import { runtimeWorldText } from '../../../seed/world/rewrite';
import type { DemoLocale } from '../../../store/types';
import { DEMO_TOOLS } from '../../../tools';
import { openRoom } from '../../documents-editors/sync/rooms';
import {
  answered,
  resolveTarget,
  type SuggestionRow,
  suggestionsTable,
} from '../routines/suggestions';
import type { SearchHit } from '../search/engine';
import { toSearchItem } from '../search/items';
import type { CorpusEntry, CorpusKind } from '../shared/corpus';
import { corpus, fold } from '../shared/corpus';
import { cite, personByKey, personTag, who } from './mentions';
import type { AiProvider, AiTurn, Beat, ToolBeat } from './provider';

/** `du`: the German of the example day, where Kira is on first-name terms. */
type Text = { de: string; en: string; du?: string };

/** The text in `locale`, with the default cast's words swapped for the active pack's. */
function t(locale: DemoLocale, text: Text): string {
  const informal = locale === 'de' && kiraDay(DEMO_PACK) ? text.du : undefined;
  return runtimeWorldText(informal ?? text[locale]);
}

export function euro(value: number, locale: DemoLocale): string {
  return new Intl.NumberFormat(locale === 'de' ? 'de-AT' : 'en-IE', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(value);
}

function dayLabel(date: Date, locale: DemoLocale): string {
  return new Intl.DateTimeFormat(locale === 'de' ? 'de-AT' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

function timeLabel(date: Date, locale: DemoLocale): string {
  return new Intl.DateTimeFormat(locale === 'de' ? 'de-AT' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Vienna',
  }).format(date);
}

// --- intents -----------------------------------------------------------------

export type Intent =
  | 'greeting'
  | 'thanks'
  | 'help'
  | 'remember'
  | 'memory'
  | 'waiting'
  | 'email-draft'
  | 'inbox'
  | 'day'
  | 'weekly'
  | 'compare'
  | 'summarize'
  | 'customer'
  | 'pipeline'
  | 'tasks'
  | 'release'
  | 'support'
  | 'find'
  | 'free-form';

const COMPANY_KEYWORDS: Record<string, string[]> = {
  donautal: ['donautal'],
  feldkirch: ['feldkirch', 'stadtwerk'],
  kaltenbach: ['kaltenbach', 'brauerei'],
  hofmann: ['hofmann'],
  steinbauer: ['steinbauer', 'baeckerei', 'bakery', 'roesterei', 'roastery'],
  nordlicht: ['nordlicht'],
  zirbenholz: ['zirbenholz'],
  weber: ['praxisgemeinschaft', 'dr. weber', 'praxis weber'],
  bergwerk: ['bergwerk'],
  pichler: ['pichler', 'kanzlei'],
  moser: ['moser'],
  rzsued: ['rechenzentrum'],
};

export function companyIn(text: string): DemoCompany | undefined {
  const folded = fold(text);
  for (const company of DEMO_COMPANIES) {
    const keywords = COMPANY_KEYWORDS[company.key] ?? [fold(company.name)];
    if (keywords.some((keyword) => folded.includes(keyword))) return company;
  }
  return undefined;
}

/** Who owes whom an answer; asked before the word “antwort” reads as a draft. */
const WAITING_QUESTION =
  /(wer wartet (noch )?auf mich|auf wen warte ich|wem (muss|soll) ich (noch )?antworten|who is (still )?waiting (for|on) me|who am i waiting (for|on)|who do i owe)/;

const has = (text: string, pattern: RegExp) => pattern.test(text);

export function detectIntent(
  prompt: string,
  hasDocumentMention: boolean
): Intent {
  const text = fold(prompt);
  if (
    has(
      text,
      /^(hallo|hi|hey|servus|gruess|gruezi|moin|guten (morgen|tag|abend)|hello|good (morning|afternoon|evening))\b/
    ) &&
    text.length < 40
  )
    return 'greeting';
  if (
    has(text, /^(danke|vielen dank|thanks|thank you|super, danke|perfekt)/) &&
    text.length < 40
  )
    return 'thanks';
  if (
    has(
      text,
      /(was kannst du|wobei kannst du|what can you do|how can you help|hilfe$|^help$)/
    )
  )
    return 'help';
  if (
    has(
      text,
      /(merk dir|merke dir|notier dir|remember that|remember:|please remember|keep in mind)/
    )
  )
    return 'remember';
  if (
    has(
      text,
      /(was weisst du (ueber|von) mir|what do you (know|remember) about me|dein gedaechtnis|your memory)/
    )
  )
    return 'memory';
  if (has(text, WAITING_QUESTION)) return 'waiting';
  if (
    has(
      text,
      /(entw(ir|er)f|schreib|formulier|antwort|antworte|draft|reply|write (an|a) (e-?mail|reply|answer)|respond)/
    ) &&
    has(text, /(mail|antwort|reply|nachricht|message|answer|schreiben)/)
  )
    return 'email-draft';
  if (
    has(
      text,
      /(wochenbericht|weekly report|week in review|wochenrueckblick|rueckblick|status der woche|this week'?s report)/
    )
  )
    return 'weekly';
  if (
    has(
      text,
      /(vergleich|compare|gegenueberstell|unterschied zwischen|difference between)/
    )
  )
    return 'compare';
  if (
    has(
      text,
      /(fasse|zusammenfass|summar|tl;?dr|kurzfassung|key points|kernpunkte)/
    ) &&
    (hasDocumentMention ||
      has(
        text,
        /(protokoll|dokument|doc|minutes|notes|jour fixe|postmortem|roadmap|okr|angebot|offer|proposal|release notes|playbook)/
      ))
  )
    return 'summarize';
  if (has(text, /(posteingang|inbox|e-?mails|ungelesen|unread|mails)/))
    return 'inbox';
  if (companyIn(text)) return 'customer';
  if (
    has(
      text,
      /(pipeline|forecast|umsatz|deals|offene angebote|open (offers|deals)|vertriebszahlen|sales numbers)/
    )
  )
    return 'pipeline';
  if (
    has(
      text,
      /(heute|today|agenda|tagesueberblick|mein tag|my day|termine|meetings|kalender|calendar|morgen frueh)/
    )
  )
    return 'day';
  if (has(text, /(aufgaben|tasks|to-?dos|faellig|overdue|ueberfaellig|due)/))
    return 'tasks';
  if (has(text, /(release|gletscher|4\.3|qa-?runde|regression|changelog)/))
    return 'release';
  if (
    has(
      text,
      /(support|ticket|stoerung|incident|triage|eskalation|escalation|outage)/
    )
  )
    return 'support';
  if (
    has(
      text,
      /(finde|such|wo ist|wo finde|wo liegt|find|search|where is|look up|show me)/
    )
  )
    return 'find';
  if (hasDocumentMention) return 'summarize';
  return 'free-form';
}

// --- tools ---------------------------------------------------------------------

const TOOL_ENTITY_TYPES: Partial<Record<CorpusKind, string>> = {
  document: 'documents',
  task: 'documents',
  email: 'emails',
  channel: 'channels',
  channelMessage: 'channels',
  project: 'projects',
  call: 'call_records',
  calendarEvent: 'calendar_events',
  agentSession: 'agent_sessions',
  chat: 'chats',
};

const TOOL_RESULT_KINDS = new Set<CorpusKind>([
  'document',
  'task',
  'email',
  'project',
  'calendarEvent',
  'agentSession',
]);

function searchBeat(
  turn: AiTurn,
  query: string,
  kinds: CorpusKind[] | undefined,
  activity: Text,
  limit = 6
): { beat: ToolBeat; hits: SearchHit[] } {
  const all = turn.retrieve(query, 40);
  const hits = all
    .filter((hit) => !kinds || kinds.includes(hit.entry.kind))
    .filter((hit) => TOOL_RESULT_KINDS.has(hit.entry.kind))
    .slice(0, limit);
  const entityTypes = [
    ...new Set(
      (kinds ?? []).map((kind) => TOOL_ENTITY_TYPES[kind]).filter(Boolean)
    ),
  ] as string[];
  return {
    hits,
    beat: {
      kind: 'tool',
      tool: 'ContentSearch',
      input: { query, ...(entityTypes.length ? { entityTypes } : {}) },
      output: {
        results: hits.flatMap((hit) => {
          const item = toSearchItem(hit, undefined);
          return item ? [item] : [];
        }),
      },
      activity: t(turn.locale, activity),
      ms: 700,
    },
  };
}

function readBeat(turn: AiTurn, entry: CorpusEntry): ToolBeat {
  const text = entry.text.trim() || entry.name;
  return {
    kind: 'tool',
    tool: 'ReadContent',
    input: { documentId: entry.id },
    output: { content: { text: text.slice(0, 2400) }, comments: [] },
    activity: t(turn.locale, {
      de: `Lese „${entry.name}“ …`,
      en: `Reading “${entry.name}” …`,
    }),
    ms: 600,
  };
}

function entries(turn: AiTurn): CorpusEntry[] {
  return corpus(turn.store, turn.viewerId);
}

function findEntry(
  turn: AiTurn,
  fragments: string[][],
  kinds?: CorpusKind[]
): CorpusEntry | undefined {
  const all = entries(turn);
  for (const variant of fragments) {
    const wanted = variant.map(fold);
    const found = all.find(
      (entry) =>
        (!kinds || kinds.includes(entry.kind)) &&
        wanted.every((fragment) => fold(entry.name).includes(fragment))
    );
    if (found) return found;
  }
  return undefined;
}

function citeOr(entry: CorpusEntry | undefined, fallback: string): string {
  return entry ? cite(entry) : `**${fallback}**`;
}

/** Extracts the first sentences of a text that read like content. */
function keySentences(text: string, max: number): string[] {
  return text
    .replace(/<[^>]+>/g, ' ')
    .split(/\n+|(?<=[.!?])\s+/)
    .map((line) => line.replace(/^[#>*\-\s\d.)]+/, '').trim())
    .filter(
      (line) => line.length > 30 && line.length < 260 && /\p{L}{3}/u.test(line)
    )
    .slice(0, max);
}

// --- answers -------------------------------------------------------------------

/** In the example day only: these words, then what one can ask there. */
function dayTalk({ locale }: AiTurn, words: Text): string | undefined {
  if (!kiraDay(DEMO_PACK)) return undefined;
  return `${t(locale, words)} ${t(locale, DAY_SMALL_TALK.examples)}`;
}

function greeting(turn: AiTurn): Beat[] {
  const hour = Number(
    new Intl.DateTimeFormat('de-AT', {
      hour: 'numeric',
      hour12: false,
      timeZone: 'Europe/Vienna',
    }).format(turn.now)
  );
  const first = (findDemoPerson(turn.viewerId) ?? DEMO_VIEWER).firstName;
  const de =
    hour < 11
      ? `Guten Morgen, ${first}!`
      : hour < 18
        ? `Hallo ${first}!`
        : `Guten Abend, ${first}!`;
  const en =
    hour < 11
      ? `Good morning, ${first}!`
      : hour < 18
        ? `Hi ${first}!`
        : `Good evening, ${first}!`;
  return [
    {
      kind: 'text',
      text:
        dayTalk(turn, { de, en }) ??
        t(turn.locale, {
          de: `${de} Womit kann ich helfen? Zum Beispiel:\n\n- **Tagesüberblick** – Termine, fällige Aufgaben und wichtige Mails\n- **Kundenstatus** – etwa „Wie steht es um Donautal?“\n- **Antwort entwerfen** – „Entwirf eine Antwort an Markus Ebner“\n- **Dokumente zusammenfassen** – erwähnen Sie ein Dokument mit @`,
          en: `${en} How can I help? For example:\n\n- **Daily overview** – meetings, tasks due and important email\n- **Customer status** – e.g. “How are things with Donautal?”\n- **Draft a reply** – “Draft a reply to Markus Ebner”\n- **Summarize documents** – mention a document with @`,
        }),
    },
  ];
}

function thanks(turn: AiTurn): Beat[] {
  return [
    {
      kind: 'text',
      text: t(turn.locale, {
        de: 'Gern geschehen! Sagen Sie Bescheid, wenn ich noch etwas vorbereiten soll.',
        du: 'Gern geschehen! Sag Bescheid, wenn ich noch etwas vorbereiten soll.',
        en: 'You’re welcome! Let me know if there’s anything else I should prepare.',
      }),
    },
  ];
}

function help(turn: AiTurn): Beat[] {
  return [
    {
      kind: 'text',
      text:
        dayTalk(turn, DAY_SMALL_TALK.help) ??
        t(turn.locale, {
          de: 'Ich arbeite direkt in Ihrem Alpenblick-Workspace und kann:\n\n| Bereich | Beispiel |\n| --- | --- |\n| Dokumente | „Fasse das Jour-fixe-Protokoll zusammen“ |\n| E-Mail | „Entwirf eine Antwort an Donautal“ |\n| CRM & Vertrieb | „Wie sieht unsere Pipeline aus?“ |\n| Kalender | „Was steht heute an?“ |\n| Aufgaben | „Welche Aufgaben sind überfällig?“ |\n| Routinen | „Erstelle jeden Montag einen Wochenbericht“ |\n\nIch zitiere dabei immer die Quellen, damit Sie alles nachprüfen können.',
          en: 'I work directly in your Alpenblick workspace and can:\n\n| Area | Example |\n| --- | --- |\n| Documents | “Summarize the weekly meeting notes” |\n| Email | “Draft a reply to Donautal” |\n| CRM & sales | “What does our pipeline look like?” |\n| Calendar | “What’s on today?” |\n| Tasks | “Which tasks are overdue?” |\n| Routines | “Create a weekly report every Monday” |\n\nI always cite my sources so you can check everything.',
        }),
    },
  ];
}

const MEMORY_LINES: Text[] = [
  {
    de: 'Lena Hofer ist Geschäftsführerin der Alpenblick Software GmbH in Wien.',
    en: 'Lena Hofer is the CEO of Alpenblick Software GmbH in Vienna.',
  },
  {
    de: 'Bevorzugt kurze Antworten mit Tabellen und klaren nächsten Schritten.',
    en: 'Prefers short answers with tables and clear next steps.',
  },
  {
    de: 'Kundenkorrespondenz immer in der Sie-Form und mit Signatur.',
    en: 'Customer correspondence always formal and with signature.',
  },
  {
    de: 'Jour fixe ist montags um 9:30, Sprint-Review donnerstags um 14:00.',
    en: 'Weekly meeting Mondays at 9:30, sprint review Thursdays at 14:00.',
  },
];

export function memoryContent(
  locale: DemoLocale,
  extra: string[] = []
): string {
  return [...MEMORY_LINES.map((line) => t(locale, line)), ...extra]
    .map((line) => `- ${line}`)
    .join('\n');
}

function remember(turn: AiTurn): Beat[] {
  const fact = turn.text
    .replace(/^(bitte\s+)?(merk|merke|notier)\s+dir(,)?\s*(dass)?\s*/i, '')
    .replace(/^(please\s+)?remember(,)?\s*(that)?\s*/i, '')
    .trim()
    .replace(/^\w/, (char) => char.toUpperCase());
  const line = fact || turn.text;
  const content = memoryContent(turn.locale, [line]);
  return [
    {
      kind: 'tool',
      tool: 'ReadMemory',
      input: {},
      output: { content: memoryContent(turn.locale), revision: 4 },
      ms: 300,
    },
    {
      kind: 'tool',
      tool: 'UpdateMemory',
      input: {
        revision: 4,
        edit: {
          line: MEMORY_LINES.length + 1,
          content: `- ${line}`,
          action: 'insert',
        },
      },
      output: { content, revision: 5 },
      activity: t(turn.locale, {
        de: 'Speichere in der Erinnerung …',
        en: 'Saving to memory …',
      }),
      ms: 400,
    },
    {
      kind: 'text',
      text: t(turn.locale, {
        de: `Notiert. Ich berücksichtige ab jetzt: _${line}_\n\nSie können meine Erinnerung jederzeit unter **Einstellungen → Agenten** ansehen und bearbeiten.`,
        en: `Noted. From now on I’ll keep in mind: _${line}_\n\nYou can review and edit my memory anytime under **Settings → Agents**.`,
      }),
    },
  ];
}

function memory(turn: AiTurn): Beat[] {
  return [
    {
      kind: 'tool',
      tool: 'ReadMemory',
      input: {},
      output: { content: memoryContent(turn.locale), revision: 4 },
      ms: 300,
    },
    {
      kind: 'text',
      text: t(turn.locale, {
        de: `Das habe ich mir über Sie gemerkt:\n\n${memoryContent('de')}\n\nSagen Sie z. B. „Merk dir, dass ich freitags keine Termine vor 10 Uhr möchte“, um etwas zu ergänzen.`,
        du: `Das habe ich mir über dich gemerkt:\n\n${memoryContent('de')}\n\nSag zum Beispiel „Merk dir, dass ich freitags keine Termine vor 10 Uhr möchte“, um etwas zu ergänzen.`,
        en: `Here’s what I remember about you:\n\n${memoryContent('en')}\n\nSay something like “Remember that I don’t want meetings before 10 on Fridays” to add to it.`,
      }),
    },
  ];
}

type CalendarItem = { entry: CorpusEntry; start: Date; end: Date };

function eventTimes(
  entry: CorpusEntry
): { start: Date; end: Date } | undefined {
  const time = entry.entity.time as Record<string, unknown> | undefined;
  const pick = (...keys: string[]): Date | undefined => {
    for (const key of keys) {
      const raw = time?.[key] ?? entry.entity[key];
      const value =
        typeof raw === 'string'
          ? raw
          : raw && typeof raw === 'object'
            ? ((raw as Record<string, unknown>).dateTime ??
              (raw as Record<string, unknown>).date)
            : undefined;
      if (typeof value === 'string' && !Number.isNaN(Date.parse(value)))
        return new Date(value);
    }
    return undefined;
  };
  const start = pick('start', 'startTime', 'start_time', 'startsAt', 'from');
  if (!start) return undefined;
  const end =
    pick('end', 'endTime', 'end_time', 'endsAt', 'to') ??
    new Date(start.getTime() + 3_600_000);
  return { start, end };
}

function eventsBetween(turn: AiTurn, from: Date, to: Date): CalendarItem[] {
  return entries(turn)
    .filter((entry) => entry.kind === 'calendarEvent')
    .flatMap((entry) => {
      const times = eventTimes(entry);
      return times && times.start < to && times.end > from
        ? [{ entry, ...times }]
        : [];
    })
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

function dayBounds(now: Date): { start: Date; end: Date } {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + 86_400_000);
  return { start, end };
}

function calendarBeat(
  turn: AiTurn,
  from: Date,
  to: Date,
  events: CalendarItem[]
): ToolBeat {
  return {
    kind: 'tool',
    tool: 'ListCalendarEvents',
    input: { start: from.toISOString(), end: to.toISOString() },
    output: {
      events: events.slice(0, 12).map(({ entry, start, end }) => ({
        eventId: entry.id,
        title: entry.name,
        start: start.toISOString(),
        end: end.toISOString(),
        startLocal: start.toISOString(),
        endLocal: end.toISOString(),
        isAllDay: false,
        timeZone: 'Europe/Vienna',
        location:
          typeof entry.entity.location === 'string'
            ? entry.entity.location
            : null,
        description: null,
        status: 'confirmed',
        eventType: null,
        isRecurring: false,
      })),
      truncated: events.length > 12,
      syncStatus: 'ready',
      summary: `${events.length} events`,
    },
    activity: t(turn.locale, {
      de: 'Prüfe Ihren Kalender …',
      du: 'Ich schaue in deinen Kalender …',
      en: 'Checking your calendar …',
    }),
    ms: 600,
  };
}

function day(turn: AiTurn): Beat[] {
  const { locale } = turn;
  const { start, end } = dayBounds(turn.now);
  const events = eventsBetween(turn, start, end);
  const mail = searchBeat(
    turn,
    locale === 'de' ? 'Angebot Rückfrage Termin' : 'offer question meeting',
    ['email'],
    { de: 'Durchsuche wichtige E-Mails …', en: 'Searching important email …' },
    4
  );
  const tasks = entries(turn)
    .filter((entry) => entry.kind === 'task')
    .slice(0, 4);
  const eventLines = events.length
    ? events
        .slice(0, 6)
        .map(
          ({ entry, start: at }) =>
            `- **${timeLabel(at, locale)}** ${cite(entry)}`
        )
        .join('\n')
    : t(locale, {
        de: '- Keine weiteren Termine heute – gute Gelegenheit für konzentrierte Arbeit.',
        en: '- No more meetings today – a good chance for focused work.',
      });
  const mailLines = mail.hits.length
    ? mail.hits
        .slice(0, 3)
        .map((hit) => `- ${cite(hit.entry)}`)
        .join('\n')
    : t(locale, {
        de: '- Keine dringenden Mails offen.',
        en: '- No urgent email waiting.',
      });
  const taskLines = tasks.length
    ? tasks.map((entry) => `- ${cite(entry)}`).join('\n')
    : t(locale, {
        de: `- Angebot Donautal nachfassen (${who('sophie')})\n- Release Notes 4.3 freigeben (${who('lukas')})`,
        en: `- Follow up on the Donautal offer (${who('sophie')})\n- Approve the 4.3 release notes (${who('lukas')})`,
      });
  return [
    {
      kind: 'thought',
      text: t(locale, {
        de: 'Lena möchte einen Tagesüberblick: Termine, fällige Aufgaben und offene Mails. Ich prüfe Kalender, Posteingang und Aufgaben.',
        en: 'Lena wants a daily overview: meetings, tasks due and open email. I’ll check the calendar, inbox and tasks.',
      }),
    },
    {
      kind: 'text',
      text: t(locale, {
        de: 'Ich schaue mir Ihren Tag an.',
        du: 'Ich schaue mir deinen Tag an.',
        en: 'Let me look at your day.',
      }),
    },
    calendarBeat(turn, start, end, events),
    mail.beat,
    {
      kind: 'text',
      text: t(locale, {
        de: `\n\n### ${dayLabel(turn.now, 'de')}\n\n**Termine**\n${eventLines}\n\n**Wartet auf Sie**\n${mailLines}\n\n**Aufgaben mit Priorität**\n${taskLines}\n\n> Tipp: Die Rückfrage von Donautal zu den Staffelpreisen ist am ältesten – wollen Sie, dass ich eine Antwort entwerfe?`,
        du: `\n\n### ${dayLabel(turn.now, 'de')}\n\n**Termine**\n${eventLines}\n\n**Wartet auf dich**\n${mailLines}\n\n**Aufgaben mit Priorität**\n${taskLines}`,
        en: `\n\n### ${dayLabel(turn.now, 'en')}\n\n**Meetings**\n${eventLines}\n\n**Waiting for you**\n${mailLines}\n\n**Priority tasks**\n${taskLines}\n\n> Tip: Donautal’s question about volume pricing has waited longest – shall I draft a reply?`,
      }),
    },
  ];
}

function inbox(turn: AiTurn): Beat[] {
  const { locale } = turn;
  const search = searchBeat(
    turn,
    locale === 'de'
      ? 'Angebot Rechnung Termin Ausschreibung'
      : 'offer invoice meeting tender',
    ['email'],
    {
      de: 'Durchsuche Ihren Posteingang …',
      du: 'Ich schaue in deinen Posteingang …',
      en: 'Searching your inbox …',
    },
    8
  );
  const recent = entries(turn)
    .filter((entry) => entry.kind === 'email')
    .slice(0, 6);
  const picked = search.hits.length
    ? search.hits.map((hit) => hit.entry)
    : recent;
  const lines = picked.slice(0, 6).map((entry) => {
    const sender =
      typeof entry.entity.senderName === 'string'
        ? entry.entity.senderName
        : '';
    const snippet =
      typeof entry.entity.snippet === 'string'
        ? entry.entity.snippet.slice(0, 110)
        : '';
    return `- ${cite(entry)}${sender ? ` – ${sender}` : ''}${snippet ? `: _${snippet}${snippet.length >= 110 ? '…' : ''}_` : ''}`;
  });
  return [
    {
      kind: 'text',
      text: t(locale, {
        de: 'Ich gehe Ihren Posteingang durch.',
        du: 'Ich gehe deinen Posteingang durch.',
        en: 'I’m going through your inbox.',
      }),
    },
    search.beat,
    {
      kind: 'text',
      text: t(locale, {
        de: `\n\n**Zusammenfassung Posteingang**\n\n${lines.join('\n') || '- Keine neuen Nachrichten.'}\n\n**Vorschlag:** Zuerst Donautal (Staffelpreise für 120 Lizenzen) beantworten, dann die Ausschreibungsunterlagen der Stadtwerke Feldkirch an ${who('sophie')} weitergeben. Newsletter habe ich ausgelassen.`,
        en: `\n\n**Inbox summary**\n\n${lines.join('\n') || '- No new messages.'}\n\n**Suggestion:** Reply to Donautal first (volume pricing for 120 licences), then pass the Stadtwerke Feldkirch tender documents to ${who('sophie')}. I skipped newsletters.`,
      }),
    },
  ];
}

const STAGE_TEXT: Record<string, Text> = {
  proposal: { de: 'Angebot', en: 'Proposal' },
  negotiation: { de: 'Verhandlung', en: 'Negotiation' },
  won: { de: 'Gewonnen', en: 'Won' },
  customer: { de: 'Bestandskunde', en: 'Customer' },
  qualified: { de: 'Qualifiziert', en: 'Qualified' },
  lead: { de: 'Lead', en: 'Lead' },
  lost: { de: 'Verloren', en: 'Lost' },
  partner: { de: 'Partner', en: 'Partner' },
  'service-provider': { de: 'Dienstleister', en: 'Service provider' },
  supplier: { de: 'Lieferant', en: 'Supplier' },
};

const NEXT_STEPS: Record<string, Text> = {
  donautal: {
    de: 'Staffelpreise ab 100 Lizenzen beantworten und Termin für die Vertragsrunde vor dem 15.12. vorschlagen.',
    en: 'Answer the volume pricing question (100+ licences) and propose a contract meeting before 15 Dec.',
  },
  feldkirch: {
    de: 'Ausschreibungsunterlagen bis Freitag vollständig einreichen; Referenz Brauerei Kaltenbach beilegen.',
    en: 'Submit the complete tender documents by Friday; include Brauerei Kaltenbach as a reference.',
  },
  kaltenbach: {
    de: 'Verlängerung 2027 vorbereiten und Upgrade auf 60 Nutzer anbieten.',
    en: 'Prepare the 2027 renewal and offer an upgrade to 60 users.',
  },
  hofmann: {
    de: 'Demo des Wartungsportals mit der Instandhaltung terminieren.',
    en: 'Schedule a maintenance portal demo with the service team.',
  },
  steinbauer: {
    de: 'Upgrade von Starter auf Business mit Filial-Dashboard anbieten.',
    en: 'Offer the upgrade from Starter to Business with the branch dashboard.',
  },
  nordlicht: {
    de: 'Messe-Kontakt qualifizieren: Bedarf, Budget und Entscheider klären.',
    en: 'Qualify the trade fair lead: need, budget and decision-makers.',
  },
  zirbenholz: {
    de: 'Im Frühjahr 2027 erneut melden, wenn das Budget freigegeben ist.',
    en: 'Get back in touch in spring 2027 once the budget is approved.',
  },
  weber: {
    de: 'DSGVO-Fragen mit AVV-Vorlage und Hosting-Nachweis beantworten.',
    en: 'Answer the GDPR questions with the DPA template and hosting evidence.',
  },
  bergwerk: {
    de: 'Angebot für 20 Nutzer mit Saisonlizenzen erstellen.',
    en: 'Prepare an offer for 20 users with seasonal licences.',
  },
  pichler: {
    de: 'AVV-Prüfung abschließen und Partnervertrag unterzeichnen.',
    en: 'Finish the DPA review and sign the partner agreement.',
  },
  moser: {
    de: 'Termin Jahresabschluss 2026 bestätigen.',
    en: 'Confirm the 2026 year-end closing appointment.',
  },
  rzsued: {
    de: 'Hosting-Vertrag und ISO-27001-Zertifikat für das Audit anfordern.',
    en: 'Request the hosting contract and ISO 27001 certificate for the audit.',
  },
};

function customer(turn: AiTurn, company: DemoCompany): Beat[] {
  const { locale } = turn;
  const standing = kiraDay(DEMO_PACK)?.standings[company.key];
  if (standing)
    return dayStanding(turn, company, standing(dayState(turn.store)));
  const short = company.name.split(' ')[0] ?? company.name;
  const search = searchBeat(
    turn,
    short,
    undefined,
    {
      de: `Suche alles zu ${short} …`,
      en: `Looking up everything on ${short} …`,
    },
    6
  );
  const crm = entries(turn).find(
    (entry) =>
      entry.kind === 'company' && fold(entry.name).includes(fold(short))
  );
  const contact = company.contacts[0];
  const stage = STAGE_TEXT[company.stage]?.[locale] ?? company.stage;
  const value = company.pipelineValueEur
    ? euro(company.pipelineValueEur, locale)
    : '—';
  const sources = search.hits
    .slice(0, 4)
    .map((hit) => `- ${cite(hit.entry)}`)
    .join('\n');
  return [
    {
      kind: 'thought',
      text: t(locale, {
        de: `Kundenstatus ${company.name}: CRM-Daten, letzte Korrespondenz und Dokumente zusammentragen.`,
        en: `Customer status for ${company.name}: gather CRM data, latest correspondence and documents.`,
      }),
    },
    {
      kind: 'text',
      text: t(locale, {
        de: `Ich trage den Stand zu ${company.name} zusammen.`,
        en: `Let me pull together where we stand with ${company.name}.`,
      }),
    },
    search.beat,
    {
      kind: 'text',
      text: t(locale, {
        de: `\n\n### ${crm ? cite(crm) : company.name}\n\n| | |\n| --- | --- |\n| Status | **${stage}** – ${company.status.de} |\n| Pipeline-Wert | ${value} pro Jahr |\n| Standort | ${company.city} (${company.country}) · ${company.industry.de} |\n| Ansprechperson | ${contact ? `${contact.name}, ${contact.role.de}` : '—'} |\n| Verantwortlich | ${who('sophie')} |\n\n**Nächster Schritt:** ${NEXT_STEPS[company.key]?.de ?? 'Kontakt aufnehmen.'}\n\n${sources ? `**Quellen**\n${sources}` : ''}`,
        en: `\n\n### ${crm ? cite(crm) : company.name}\n\n| | |\n| --- | --- |\n| Status | **${stage}** – ${company.status.en} |\n| Pipeline value | ${value} per year |\n| Location | ${company.city} (${company.country}) · ${company.industry.en} |\n| Contact | ${contact ? `${contact.name}, ${contact.role.en}` : '—'} |\n| Owner | ${who('sophie')} |\n\n**Next step:** ${NEXT_STEPS[company.key]?.en ?? 'Reach out.'}\n\n${sources ? `**Sources**\n${sources}` : ''}`,
      }),
    },
  ];
}

function pipeline(turn: AiTurn): Beat[] {
  const { locale } = turn;
  const open = DEMO_COMPANIES.filter((company) =>
    ['lead', 'qualified', 'proposal', 'negotiation'].includes(company.stage)
  );
  const total = open.reduce(
    (sum, company) => sum + (company.pipelineValueEur ?? 0),
    0
  );
  const weights: Record<string, number> = {
    lead: 0.1,
    qualified: 0.25,
    proposal: 0.5,
    negotiation: 0.7,
  };
  const weighted = open.reduce(
    (sum, company) =>
      sum + (company.pipelineValueEur ?? 0) * (weights[company.stage] ?? 0),
    0
  );
  const rows = open
    .sort((a, b) => (b.pipelineValueEur ?? 0) - (a.pipelineValueEur ?? 0))
    .map(
      (company) =>
        `| ${company.name} | ${STAGE_TEXT[company.stage]?.[locale]} | ${euro(company.pipelineValueEur ?? 0, locale)} | ${company.city} |`
    )
    .join('\n');
  const search = searchBeat(
    turn,
    locale === 'de' ? 'Pipeline Angebot' : 'pipeline offer',
    ['document'],
    { de: 'Lese die Vertriebspipeline …', en: 'Reading the sales pipeline …' },
    4
  );
  return [
    {
      kind: 'text',
      text: t(locale, {
        de: 'Ich werte die Vertriebspipeline DACH aus.',
        en: 'I’m analysing the DACH sales pipeline.',
      }),
    },
    search.beat,
    {
      kind: 'text',
      text: t(locale, {
        de: `\n\n**Offene Pipeline: ${euro(total, 'de')} pro Jahr** (gewichtet ${euro(Math.round(weighted), 'de')})\n\n| Firma | Phase | Wert/Jahr | Ort |\n| --- | --- | --- | --- |\n${rows}\n\n**Einschätzung:** Donautal und die Stadtwerke Feldkirch machen zusammen ${euro(197_760, 'de')} aus – beide entscheiden noch im Dezember. Gewonnen wurde zuletzt die Brauerei Kaltenbach (${euro(42_660, 'de')}).`,
        en: `\n\n**Open pipeline: ${euro(total, 'en')} per year** (weighted ${euro(Math.round(weighted), 'en')})\n\n| Company | Stage | Value/year | City |\n| --- | --- | --- | --- |\n${rows}\n\n**Assessment:** Donautal and Stadtwerke Feldkirch account for ${euro(197_760, 'en')} together – both decide in December. Most recently won: Brauerei Kaltenbach (${euro(42_660, 'en')}).`,
      }),
    },
  ];
}

/** What the team agreed on yesterday, with the channel where it did. */
function teamYesterday(turn: AiTurn): string {
  const day = kiraDay(DEMO_PACK);
  if (!day) return '';
  const channel = findEntry(
    turn,
    [[day.channel.name?.[turn.locale] ?? day.channel.key]],
    ['channel']
  );
  const heading = t(turn.locale, {
    de: 'Gestern im Team entschieden',
    en: 'Decided in the team yesterday',
  });
  const source = channel ? ` ${cite(channel)}` : '';
  return `**${heading}**${source}\n\n${t(turn.locale, day.teamYesterday)}\n\n`;
}

/** Who waits for an answer and whose answer is missing, from the For you feed. */
function waiting(turn: AiTurn): Beat[] {
  const { locale, store, viewerId } = turn;
  const all = entries(turn);
  const open = suggestionsTable(store)
    .list()
    .filter((row) => row.status === 'open' && !row.dismissed && !row.reserve)
    .filter((row) => !answered(store, row))
    .sort((a, b) => b.importance - a.importance);

  const lines = (action: SuggestionRow['action']) =>
    open
      .filter((row) => row.action === action && row.from)
      .slice(0, 3)
      .map((row, index) => {
        const target =
          row.about[0] && resolveTarget(store, viewerId, row.about[0]);
        const thread = all.find((entry) => entry.id === target?.entityId);
        const link = thread ? ` ${cite(thread)}` : '';
        return `${index + 1}. **${row.from}:** ${row.summary}${link}`;
      });

  // In the example day Kira is on first-name terms with the founder.
  const informal = Boolean(kiraDay(DEMO_PACK));
  const german = informal
    ? { you: 'Auf dich warten', them: 'Du wartest auf', whose: 'deine' }
    : { you: 'Auf Sie warten', them: 'Sie warten auf', whose: 'Ihre' };
  const nothing = t(locale, { de: 'Niemand.', en: 'Nobody.' });
  const replies = lines('reply');
  const you = replies.join('\n') || nothing;
  const them = lines('follow_up').join('\n') || nothing;
  const team = teamYesterday(turn);
  const offer = t(locale, {
    de: ' Soll ich mit der ersten Antwort anfangen?',
    en: ' Shall I start with the first reply?',
  });
  const next = replies.length > 0 ? offer : '';
  const search = searchBeat(
    turn,
    locale === 'de' ? 'Frage Antwort bis' : 'question answer by',
    ['email'],
    {
      de: `Lese ${german.whose} offenen Mails …`,
      en: 'Reading your open email …',
    },
    6
  );
  return [
    search.beat,
    {
      kind: 'text',
      text: t(locale, {
        de: `**${german.you}**\n\n${you}\n\n**${german.them}**\n\n${them}\n\n${team}Newsletter und Systemmails habe ich ausgelassen.${next}`,
        en: `**Waiting for you**\n\n${you}\n\n**You are waiting for**\n\n${them}\n\n${team}I left out newsletters and system mail.${next}`,
      }),
    },
  ];
}

/**
 * The example day's draft waits in the customer's thread; the answer says what
 * is open. Once it is sent there is nothing left to say about it.
 */
function dayReply(turn: AiTurn, company: DemoCompany, day: KiraDay): Beat[] {
  const { locale } = turn;
  const state = dayState(turn.store);
  const lastName = company.contacts[0]?.name.split(' ').at(-1) ?? company.name;
  const search = searchBeat(
    turn,
    lastName,
    ['email', 'document'],
    {
      de: `Lese den Verlauf mit ${lastName} …`,
      en: `Reading the history with ${lastName} …`,
    },
    4
  );
  const thread = citeOr(
    findEntry(turn, [['acht filialen'], ['eight branches']], ['email']),
    company.name
  );
  const note = day.replyNote(state.start);
  const text: Text = state.sent(day.customerMail)
    ? {
        de: `Deine Antwort ist abgeschickt: ${thread}`,
        en: `Your reply is sent: ${thread}`,
      }
    : {
        de: `Der Entwurf liegt in der Mail: ${thread}\n\n${note.de}`,
        en: `The draft is in the email: ${thread}\n\n${note.en}`,
      };
  return [search.beat, { kind: 'text', text: t(locale, text) }];
}

/** Where things stand with one of the example day's customers. */
function dayStanding(
  turn: AiTurn,
  company: DemoCompany,
  { note, thread }: DayStanding
): Beat[] {
  const mail = thread && findEntry(turn, thread, ['email']);
  const search = searchBeat(
    turn,
    company.name,
    ['email', 'document'],
    {
      de: 'Lese Mails, Kanal und Aufgaben …',
      en: 'Reading email, channel and tasks …',
    },
    4
  );
  const text = [t(turn.locale, note), ...(mail ? [cite(mail)] : [])];
  return [search.beat, { kind: 'text', text: text.join('\n\n') }];
}

/** Every run of text in a document's state, in its order. */
function textRuns(state: unknown): string[] {
  if (Array.isArray(state)) return state.flatMap(textRuns);
  if (typeof state !== 'object' || state === null) return [];
  return Object.entries(state).flatMap(([key, value]) =>
    key === 'text' && typeof value === 'string' ? [value] : textRuns(value)
  );
}

/** A branch's question about the example day's guide, answered from its words. */
export function guideAnswer(turn: AiTurn): Promise<Beat[]> | undefined {
  const day = kiraDay(DEMO_PACK);
  const asked = fold(turn.text);
  const question = day?.guideQuestions.find(({ asks }) => asks(asked));
  const guide = day && findEntry(turn, day.guide, ['document']);
  if (!question || !guide) return undefined;

  const answer = async (): Promise<Beat[]> => {
    const { doc } = await openRoom(guide.id, turn.store);
    const words = textRuns(doc.toJSON()).join('\n');
    const text = `${t(turn.locale, question.answer(words))}\n\n${cite(guide)}`;
    return [readBeat(turn, guide), { kind: 'text', text }];
  };
  return answer();
}

function emailDraft(turn: AiTurn): Beat[] {
  const { locale } = turn;
  const company = companyIn(turn.text) ?? DEMO_COMPANIES[0]!;
  const day = kiraDay(DEMO_PACK);
  if (day && company.key === day.customer) return dayReply(turn, company, day);
  const contact = company.contacts[0];
  const short = company.name.split(' ')[0] ?? company.name;
  const search = searchBeat(
    turn,
    short,
    ['email', 'document'],
    {
      de: `Lese den Verlauf mit ${short} …`,
      en: `Reading the history with ${short} …`,
    },
    4
  );
  const thread = search.hits.find((hit) => hit.entry.kind === 'email')?.entry;
  const offer = search.hits.find((hit) => hit.entry.kind === 'document')?.entry;
  const lastName = contact?.name.split(' ').slice(-1)[0] ?? '';
  const subject =
    locale === 'de'
      ? `Re: ${thread?.name ?? `Ihr Angebot – ${company.name}`}`
      : `Re: ${thread?.name ?? `Your offer – ${company.name}`}`;
  const body =
    locale === 'de'
      ? `Sehr geehrter Herr ${lastName},\n\nvielen Dank für Ihre Rückfrage. Gerne bestätige ich Ihnen unsere Staffelpreise: Ab 100 Lizenzen gewähren wir 12 % Rabatt auf den Listenpreis, für Ihre 120 Lizenzen ergibt sich damit ein Jahrespreis von 113.760 € netto.\n\nDie Einführung des Flottenmoduls planen wir in drei Phasen über acht Wochen; die Schulung Ihrer Disponenten in Regensburg ist inklusive.\n\nPasst Ihnen ein kurzer Termin am Donnerstag um 10:00 Uhr, um die offenen Punkte zu besprechen?\n\nMit freundlichen Grüßen\nLena Hofer\nGeschäftsführerin · Alpenblick Software GmbH`
      : `Dear Mr ${lastName},\n\nThank you for your question. I’m happy to confirm our volume pricing: from 100 licences we grant a 12% discount on the list price, which brings your 120 licences to an annual price of €113,760 net.\n\nWe plan to roll out the fleet module in three phases over eight weeks; training for your dispatchers in Regensburg is included.\n\nWould a short call on Thursday at 10:00 suit you to go through the open points?\n\nKind regards\nLena Hofer\nCEO · Alpenblick Software GmbH`;
  return [
    {
      kind: 'thought',
      text: t(locale, {
        de: 'Antwort an den Kunden entwerfen: letzte Nachricht und Angebot lesen, Ton formell (Sie), konkrete Zahlen nennen.',
        en: 'Draft a reply to the customer: read the last message and the offer, formal tone, concrete figures.',
      }),
    },
    {
      kind: 'text',
      text: t(locale, {
        de: `Ich lese zuerst den Verlauf mit ${company.name}.`,
        en: `First I’ll read the history with ${company.name}.`,
      }),
    },
    search.beat,
    {
      kind: 'tool',
      tool: 'SendEmail',
      input: {
        subject,
        body,
        to: contact ? [{ email: contact.email, name: contact.name }] : [],
      },
      output: 'PendingUserExecution',
      activity: t(locale, {
        de: 'Entwerfe die Antwort …',
        en: 'Drafting the reply …',
      }),
      ms: 900,
    },
    {
      kind: 'text',
      text: t(locale, {
        de: `\n\nDer Entwurf an ${contact?.name ?? company.name} ist fertig. Er greift die Rückfrage zu den Staffelpreisen auf${offer ? ` und stützt sich auf ${cite(offer)}` : ''}${thread ? `, Verlauf: ${cite(thread)}` : ''}.\n\nSie können ihn oben prüfen, anpassen und direkt senden.`,
        du: `\n\nDer Entwurf an ${contact?.name ?? company.name} ist fertig${thread ? `, Verlauf: ${cite(thread)}` : ''}.\n\nDu kannst ihn oben prüfen, ändern und abschicken.`,
        en: `\n\nThe draft to ${contact?.name ?? company.name} is ready. It answers the volume pricing question${offer ? ` and is based on ${cite(offer)}` : ''}${thread ? `, thread: ${cite(thread)}` : ''}.\n\nYou can review, edit and send it right above.`,
      }),
    },
  ];
}

function summarize(turn: AiTurn): Beat[] {
  const { locale } = turn;
  const mentioned = turn.mentions.find(
    (mention) => mention.kind === 'document'
  );
  const all = entries(turn);
  let doc = mentioned
    ? all.find((entry) => entry.id === mentioned.id)
    : undefined;
  let search: { beat: ToolBeat; hits: SearchHit[] } | undefined;
  if (!doc) {
    const query = turn.text.replace(
      /(fasse|zusammen|zusammenfassen|summari[sz]e|bitte|please|the|das|die|den|kurz)/gi,
      ' '
    );
    search = searchBeat(
      turn,
      query.trim() || turn.text,
      ['document', 'task'],
      { de: 'Suche das Dokument …', en: 'Finding the document …' },
      3
    );
    doc =
      search.hits[0]?.entry ??
      findEntry(
        turn,
        [['jour', 'fixe'], ['protokoll'], ['minutes']],
        ['document']
      );
  }
  if (!doc) return freeForm(turn);
  const points = keySentences(doc.text, 5);
  const bullets = points.length
    ? points.map((point) => `- ${point}`).join('\n')
    : t(locale, {
        de: '- Das Dokument enthält vor allem Überschriften und Tabellen ohne Fließtext.',
        en: '- The document mostly holds headings and tables without running text.',
      });
  return [
    ...(search ? [search.beat] : []),
    {
      kind: 'text',
      text: t(locale, {
        de: `Ich lese ${cite(doc)}.`,
        en: `Reading ${cite(doc)}.`,
      }),
    },
    readBeat(turn, doc),
    {
      kind: 'text',
      text: t(locale, {
        de: `\n\n**Kurzfassung**\n\n${bullets}\n\n**Offene Punkte & Verantwortliche**\n- Angebot Donautal finalisieren – ${who('sophie')}\n- Release 4.3 „Gletscher“: QA-Runde abschließen – ${who('max')}\n- Jahresabschluss: Belege an Moser Steuerberatung – ${who('anna')}\n\nQuelle: ${cite(doc)}`,
        en: `\n\n**Summary**\n\n${bullets}\n\n**Open items & owners**\n- Finalise the Donautal offer – ${who('sophie')}\n- Release 4.3 “Gletscher”: finish the QA round – ${who('max')}\n- Year-end closing: receipts to Moser Steuerberatung – ${who('anna')}\n\nSource: ${cite(doc)}`,
      }),
    },
  ];
}

function compare(turn: AiTurn): Beat[] {
  const { locale } = turn;
  const search = searchBeat(
    turn,
    locale === 'de' ? 'Angebot' : 'offer',
    ['document'],
    { de: 'Suche die Angebote …', en: 'Finding the offers …' },
    5
  );
  const docs = search.hits.slice(0, 2).map((hit) => hit.entry);
  const reads = docs.map((doc) => readBeat(turn, doc));
  return [
    {
      kind: 'text',
      text: t(locale, {
        de: 'Ich vergleiche die offenen Angebote.',
        en: 'I’m comparing the open offers.',
      }),
    },
    search.beat,
    ...reads,
    {
      kind: 'text',
      text: t(locale, {
        de: `\n\n| | Donautal Logistik AG | Stadtwerke Feldkirch | Hofmann Maschinenbau |\n| --- | --- | --- | --- |\n| Modul | Flottenmodul | Einsatzplanung + Kundenportal | Wartungsportal |\n| Umfang | 120 Lizenzen | Ausschreibung, ca. 90 Nutzer | 70 Nutzer |\n| Jahreswert | ${euro(113_760, 'de')} | ${euro(84_000, 'de')} | ${euro(66_000, 'de')} |\n| Rabatt | 12 % (Staffel) | Ausschreibung, kein Rabatt | 8 % Einführungsrabatt |\n| Laufzeit | 3 Jahre | 4 Jahre + Option | 2 Jahre |\n| Entscheidung | bis 15.12. | Vergabe im Jänner | offen |\n\n**Empfehlung:** Donautal hat den höchsten Wert und die kürzeste Entscheidungszeit – Priorität für diese Woche. Bei Feldkirch zählt die Vollständigkeit der Unterlagen mehr als der Preis.\n\n${docs.length ? `Quellen: ${docs.map(cite).join(', ')}` : ''}`,
        en: `\n\n| | Donautal Logistik AG | Stadtwerke Feldkirch | Hofmann Maschinenbau |\n| --- | --- | --- | --- |\n| Module | Fleet module | Scheduling + customer portal | Maintenance portal |\n| Scope | 120 licences | Tender, approx. 90 users | 70 users |\n| Annual value | ${euro(113_760, 'en')} | ${euro(84_000, 'en')} | ${euro(66_000, 'en')} |\n| Discount | 12% (volume) | Tender, no discount | 8% introductory |\n| Term | 3 years | 4 years + option | 2 years |\n| Decision | by 15 Dec | award in January | open |\n\n**Recommendation:** Donautal has the highest value and the shortest decision time – priority this week. For Feldkirch, completeness of the documents matters more than price.\n\n${docs.length ? `Sources: ${docs.map(cite).join(', ')}` : ''}`,
      }),
    },
  ];
}

function weekly(turn: AiTurn): Beat[] {
  const { locale } = turn;
  const sales = searchBeat(
    turn,
    locale === 'de' ? 'Angebot Kunde' : 'offer customer',
    ['email', 'document'],
    { de: 'Sammle Vertriebsaktivitäten …', en: 'Collecting sales activity …' },
    5
  );
  const product = searchBeat(
    turn,
    locale === 'de' ? 'Release Sprint' : 'release sprint',
    ['document', 'task'],
    {
      de: 'Prüfe Produkt & Entwicklung …',
      en: 'Checking product & engineering …',
    },
    4
  );
  const sources = [...sales.hits, ...product.hits]
    .slice(0, 5)
    .map((hit) => `- ${cite(hit.entry)}`)
    .join('\n');
  return [
    {
      kind: 'thought',
      text: t(locale, {
        de: 'Wochenbericht: Vertrieb, Produkt, Kundenservice und Finanzen der letzten sieben Tage zusammenfassen.',
        en: 'Weekly report: summarize sales, product, customer success and finance for the last seven days.',
      }),
    },
    {
      kind: 'text',
      text: t(locale, {
        de: 'Ich erstelle den Wochenbericht.',
        en: 'I’m putting together the weekly report.',
      }),
    },
    sales.beat,
    product.beat,
    {
      kind: 'text',
      text: t(locale, {
        de: `\n\n## Wochenbericht KW ${isoWeek(turn.now)}\n\n**Vertrieb** (${who('sophie')})\n- Pipeline offen: ${euro(318_120, 'de')}; neu qualifiziert: Bergwerk Outdoor (${euro(18_960, 'de')})\n- Donautal: Rückfrage zu Staffelpreisen, Entscheidung bis 15.12.\n- Stadtwerke Feldkirch: Ausschreibungsunterlagen zu 80 % fertig\n\n**Produkt & Entwicklung** (${who('max')})\n- Release 4.3 „Gletscher“: 21 von 26 Tickets erledigt, Offline-Modus in QA\n- SSO mit Entra ID beim Pilotkunden live\n\n**Customer Success** (${who('jonas')})\n- 14 Tickets gelöst, Ø Erstreaktion 1 h 40 min\n- Brauerei Kaltenbach: Verlängerung vorbereitet\n\n**Finanzen** (${who('anna')})\n- Belege Jahresabschluss zu 70 % bei Moser Steuerberatung\n\n**Quellen**\n${sources}`,
        en: `\n\n## Weekly report CW ${isoWeek(turn.now)}\n\n**Sales** (${who('sophie')})\n- Open pipeline: ${euro(318_120, 'en')}; newly qualified: Bergwerk Outdoor (${euro(18_960, 'en')})\n- Donautal: question on volume pricing, decision by 15 Dec\n- Stadtwerke Feldkirch: tender documents 80% done\n\n**Product & engineering** (${who('max')})\n- Release 4.3 “Gletscher”: 21 of 26 tickets done, offline mode in QA\n- SSO with Entra ID live at the pilot customer\n\n**Customer success** (${who('jonas')})\n- 14 tickets solved, avg. first response 1 h 40 min\n- Brauerei Kaltenbach: renewal prepared\n\n**Finance** (${who('anna')})\n- 70% of year-end receipts with Moser Steuerberatung\n\n**Sources**\n${sources}`,
      }),
    },
  ];
}

export function isoWeek(date: Date): number {
  const target = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  );
  const day = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil(
    ((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7
  );
}

function tasks(turn: AiTurn): Beat[] {
  const { locale } = turn;
  const search = searchBeat(
    turn,
    locale === 'de' ? 'Aufgabe' : 'task',
    ['task'],
    {
      de: 'Prüfe Ihre Aufgaben …',
      du: 'Ich schaue in deine Aufgaben …',
      en: 'Checking your tasks …',
    },
    8
  );
  const list = (
    search.hits.length
      ? search.hits.map((hit) => hit.entry)
      : entries(turn).filter((entry) => entry.kind === 'task')
  ).slice(0, 7);
  const lines = list.map((entry) => `- [ ] ${cite(entry)}`).join('\n');
  return [
    search.beat,
    {
      kind: 'text',
      text: t(locale, {
        de: lines
          ? `Diese Aufgaben sind als Nächstes dran:\n\n${lines}\n\nSoll ich die überfälligen nach Projekt gruppieren oder Erinnerungen an die Verantwortlichen schicken?`
          : 'Aktuell sind keine Aufgaben fällig.',
        en: lines
          ? `These tasks are up next:\n\n${lines}\n\nShall I group the overdue ones by project or send reminders to their owners?`
          : 'No tasks are due right now.',
      }),
    },
  ];
}

function release(turn: AiTurn): Beat[] {
  const { locale } = turn;
  const search = searchBeat(
    turn,
    locale === 'de' ? 'Release 4.3' : 'Release 4.3',
    ['document', 'task'],
    { de: 'Prüfe den Release-Stand …', en: 'Checking the release status …' },
    5
  );
  const sources = search.hits
    .slice(0, 4)
    .map((hit) => `- ${cite(hit.entry)}`)
    .join('\n');
  return [
    search.beat,
    {
      kind: 'text',
      text: t(locale, {
        de: `**Release 4.3 „Gletscher“ – Stand heute** (Ziel: 15.01.2027)\n\n| Bereich | Status |\n| --- | --- |\n| Offline-Modus Techniker-App | 🟡 in QA, 2 offene Bugs |\n| SSO mit Entra ID | 🟢 fertig |\n| Audit-Log-Export | 🟢 fertig |\n| QA-Runde | 🟡 läuft bis Freitag |\n| Release Notes | 🔴 Entwurf fehlt |\n\n**Risiko:** Der Sync-Konflikt im Offline-Modus blockiert die Freigabe – ${who('david')} arbeitet daran. Ich empfehle, die Release Notes parallel von ${who('lukas')} vorbereiten zu lassen.\n\n${sources ? `**Quellen**\n${sources}` : ''}`,
        en: `**Release 4.3 “Gletscher” – status today** (target: 15 Jan 2027)\n\n| Area | Status |\n| --- | --- |\n| Technician app offline mode | 🟡 in QA, 2 open bugs |\n| SSO with Entra ID | 🟢 done |\n| Audit log export | 🟢 done |\n| QA round | 🟡 runs until Friday |\n| Release notes | 🔴 draft missing |\n\n**Risk:** the offline mode sync conflict blocks the release – ${who('david')} is on it. I recommend ${who('lukas')} prepares the release notes in parallel.\n\n${sources ? `**Sources**\n${sources}` : ''}`,
      }),
    },
  ];
}

function support(turn: AiTurn): Beat[] {
  const { locale } = turn;
  const search = searchBeat(
    turn,
    locale === 'de' ? 'Störung Support Login' : 'incident support login',
    ['document', 'email', 'task'],
    { de: 'Sichte Support-Fälle …', en: 'Reviewing support cases …' },
    5
  );
  const sources = search.hits
    .slice(0, 4)
    .map((hit) => `- ${cite(hit.entry)}`)
    .join('\n');
  return [
    search.beat,
    {
      kind: 'text',
      text: t(locale, {
        de: `**Support-Triage**\n\n| Priorität | Fall | Kunde | Zuständig |\n| --- | --- | --- | --- |\n| 🔴 Hoch | Techniker-App synchronisiert offline erfasste Aufträge doppelt | Donautal Logistik | ${who('tobias')} |\n| 🟡 Mittel | Export der Wartungsprotokolle als PDF bricht ab | Stadtwerke Feldkirch | ${who('jonas')} |\n| 🟢 Niedrig | Wunsch: Filial-Dashboard mit Tagesumsatz | Bäckerei Steinbauer | ${who('lukas')} |\n\nDie Login-Störung vom Dienstag ist laut Postmortem behoben; zwei Kunden warten noch auf die Abschlussinfo.\n\n${sources ? `**Quellen**\n${sources}` : ''}`,
        en: `**Support triage**\n\n| Priority | Case | Customer | Owner |\n| --- | --- | --- | --- |\n| 🔴 High | Technician app syncs offline orders twice | Donautal Logistik | ${who('tobias')} |\n| 🟡 Medium | Maintenance log PDF export aborts | Stadtwerke Feldkirch | ${who('jonas')} |\n| 🟢 Low | Request: branch dashboard with daily revenue | Bäckerei Steinbauer | ${who('lukas')} |\n\nTuesday’s login outage is resolved according to the postmortem; two customers are still waiting for the closing note.\n\n${sources ? `**Sources**\n${sources}` : ''}`,
      }),
    },
  ];
}

function find(turn: AiTurn): Beat[] {
  const { locale } = turn;
  const query = turn.text
    .replace(
      /(finde|finden|such(e|en)?|wo ist|wo finde ich|wo liegt|bitte|mir|das|die|den|find|search( for)?|where is|look up|show me|the|please)/gi,
      ' '
    )
    .replace(/[?!.]/g, ' ')
    .trim();
  const search = searchBeat(
    turn,
    query || turn.text,
    undefined,
    {
      de: `Suche nach „${query || turn.text}“ …`,
      en: `Searching for “${query || turn.text}” …`,
    },
    6
  );
  const lines = search.hits.map((hit) => `- ${cite(hit.entry)}`).join('\n');
  return [
    search.beat,
    {
      kind: 'text',
      text: lines
        ? t(locale, {
            de: `Das habe ich gefunden:\n\n${lines}`,
            en: `Here’s what I found:\n\n${lines}`,
          })
        : t(locale, {
            de: `Zu „${query}“ habe ich im Workspace nichts gefunden. Versuchen Sie einen anderen Begriff oder einen Firmennamen.`,
            du: `Zu „${query}“ habe ich nichts gefunden. Versuch es mit einem anderen Wort oder einem Firmennamen.`,
            en: `I couldn’t find anything for “${query}” in the workspace. Try another term or a company name.`,
          }),
    },
  ];
}

function freeForm(turn: AiTurn): Beat[] {
  const { locale } = turn;
  const search = searchBeat(
    turn,
    turn.text,
    undefined,
    {
      de: 'Durchsuche den Workspace …',
      du: 'Ich schaue nach …',
      en: 'Searching the workspace …',
    },
    5
  );
  const top = search.hits.slice(0, 4);
  const firstText = top[0] ? keySentences(top[0].entry.text, 2).join(' ') : '';
  const nothing =
    dayTalk(turn, DAY_SMALL_TALK.nothing) ??
    t(locale, {
      de: 'Dazu habe ich in Ihrem Workspace keine passenden Inhalte gefunden. Ich beantworte Fragen zu Ihren Dokumenten, E-Mails, Terminen, Aufgaben und Kunden – zum Beispiel „Wie steht es um Donautal?“ oder „Was steht heute an?“.',
      en: 'I couldn’t find matching content in your workspace. I answer questions about your documents, email, meetings, tasks and customers – for example “How are things with Donautal?” or “What’s on today?”.',
    });
  return [
    {
      kind: 'text',
      text: t(locale, {
        de: 'Ich schaue in Ihren Unterlagen nach.',
        du: 'Ich schaue in euren Unterlagen nach.',
        en: 'Let me check your workspace.',
      }),
    },
    search.beat,
    {
      kind: 'text',
      text: top.length
        ? t(locale, {
            de: `\n\nDazu habe ich Folgendes gefunden:\n\n${top.map((hit) => `- ${cite(hit.entry)}${hit.snippets[0] ? ` – ${hit.snippets[0].replace(/<\/?macro_em>/g, '')}` : ''}`).join('\n')}${firstText ? `\n\n**Kurz zusammengefasst:** ${firstText}` : ''}\n\nSoll ich eines davon genauer lesen oder daraus eine Aufgabe machen?`,
            en: `\n\nHere’s what I found:\n\n${top.map((hit) => `- ${cite(hit.entry)}${hit.snippets[0] ? ` – ${hit.snippets[0].replace(/<\/?macro_em>/g, '')}` : ''}`).join('\n')}${firstText ? `\n\n**In short:** ${firstText}` : ''}\n\nShall I read one of them in detail or turn it into a task?`,
          })
        : `\n\n${nothing}`,
    },
  ];
}

export function scriptedBeats(turn: AiTurn): Beat[] {
  switch (turn.intent as Intent) {
    case 'greeting':
      return greeting(turn);
    case 'thanks':
      return thanks(turn);
    case 'help':
      return help(turn);
    case 'remember':
      return remember(turn);
    case 'memory':
      return memory(turn);
    case 'waiting':
      return waiting(turn);
    case 'email-draft':
      return emailDraft(turn);
    case 'inbox':
      return inbox(turn);
    case 'day':
      return day(turn);
    case 'weekly':
      return weekly(turn);
    case 'compare':
      return compare(turn);
    case 'summarize':
      return summarize(turn);
    case 'customer':
      return customer(turn, companyIn(turn.text) ?? DEMO_COMPANIES[0]!);
    case 'pipeline':
      return pipeline(turn);
    case 'tasks':
      return tasks(turn);
    case 'release':
      return release(turn);
    case 'support':
      return support(turn);
    case 'find':
      return find(turn);
    default:
      return freeForm(turn);
  }
}

/** A short session title from the prompt's intent. */
export function titleFor(
  intent: string,
  text: string,
  locale: DemoLocale
): string {
  // A dashboard command names its session only where the builder answers.
  const board = DEMO_TOOLS
    ? /dashboard\s+[„“"«]([^“”"»]+)[“”"»]\s+(?:mit|with)\b/i.exec(text)
    : null;
  if (board?.[1]) return board[1].slice(0, 100);
  const company = companyIn(text);
  const titles: Partial<Record<Intent, Text>> = {
    day: { de: 'Tagesüberblick', en: 'Daily overview' },
    waiting: { de: 'Wer wartet auf mich?', en: 'Who is waiting for me?' },
    inbox: { de: 'Posteingang zusammengefasst', en: 'Inbox summary' },
    weekly: { de: 'Wochenbericht', en: 'Weekly report' },
    compare: { de: 'Angebote im Vergleich', en: 'Offers compared' },
    pipeline: { de: 'Vertriebspipeline DACH', en: 'DACH sales pipeline' },
    tasks: { de: 'Offene Aufgaben', en: 'Open tasks' },
    release: { de: 'Release 4.3 – Stand', en: 'Release 4.3 status' },
    support: { de: 'Support-Triage', en: 'Support triage' },
    remember: { de: 'Erinnerung gespeichert', en: 'Memory saved' },
    memory: { de: 'Meine Erinnerung', en: 'My memory' },
    help: { de: 'Was Macro kann', en: 'What Macro can do' },
  };
  // The world on screen may call the company something else.
  const customer = company && runtimeWorldText(company.name);
  if (intent === 'customer' && customer)
    return locale === 'de' ? `Status ${customer}` : `${customer} status`;
  if (intent === 'email-draft' && customer)
    return locale === 'de' ? `Antwort an ${customer}` : `Reply to ${customer}`;
  const fixed = titles[intent as Intent];
  if (fixed) return fixed[locale];
  const words = text
    .replace(/[?!.:]+$/g, '')
    .split(/\s+/)
    .slice(0, 6)
    .join(' ');
  return words.length > 2
    ? words.charAt(0).toUpperCase() + words.slice(1)
    : locale === 'de'
      ? 'Neue Unterhaltung'
      : 'New conversation';
}

export const SCRIPTED_PROVIDER: AiProvider = {
  id: 'scripted',
  priority: -1000,
  answer: (turn) => scriptedBeats(turn),
};

// Kept for answers that name a person without a chip.
export function personName(key: string): string {
  return personByKey(key)?.name ?? key;
}

export { personTag };
