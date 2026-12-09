/**
 * Zweiklang's conversation, as pure functions: the small rule table that
 * answers a message, the demo-scripted chats a fresh browser starts with,
 * the chat list's search, and the checks a saved chat passes. Nothing here
 * calls a model or the network and nothing is translated: an answer names
 * a text (`ReplyId`) and the counts it speaks of, and the interface words it
 * where it renders, so a saved chat follows the interface language.
 */
import type { TranslationKey } from '@app/lib/i18n';
import { ACTIVITY_VIEW, NOTES_VIEW, TODAY_VIEW } from './catalog';

/** What the assistant can say; each has its text in `REPLY_KEYS`. */
export const REPLY_IDS = [
  'welcome',
  'hello',
  'today',
  'tasks',
  'mail',
  'calendar',
  'notes',
  'activity',
  'contracts',
  'customers',
  'agents',
  'channels',
  'documents',
  'help',
  'fallback',
] as const;
export type ReplyId = (typeof REPLY_IDS)[number];

export const REPLY_KEYS: Record<ReplyId, TranslationKey> = {
  welcome: 'demoVariants.zweiklangReplyWelcome',
  hello: 'demoVariants.zweiklangReplyHello',
  today: 'demoVariants.zweiklangReplyToday',
  tasks: 'demoVariants.zweiklangReplyTasks',
  mail: 'demoVariants.zweiklangReplyMail',
  calendar: 'demoVariants.zweiklangReplyCalendar',
  notes: 'demoVariants.zweiklangReplyNotes',
  activity: 'demoVariants.zweiklangReplyActivity',
  contracts: 'demoVariants.zweiklangReplyContracts',
  customers: 'demoVariants.zweiklangReplyCustomers',
  agents: 'demoVariants.zweiklangReplyAgents',
  channels: 'demoVariants.zweiklangReplyChannels',
  documents: 'demoVariants.zweiklangReplyDocuments',
  help: 'demoVariants.zweiklangReplyHelp',
  fallback: 'demoVariants.zweiklangReplyFallback',
};

/** The real numbers an answer speaks of, read from Macro when it is given. */
export type Counts = { tasks: number; mail: number; events: number };

/** A step the assistant took, shown as a collapsed row. */
export type StepKind = 'tasks' | 'mail' | 'agenda' | 'notes' | 'open';
export type Step = { kind: StepKind; n?: number; view?: string };

export type UserMessage = {
  id: string;
  role: 'user';
  text: string;
  /** A scripted chat's text, resolved where it renders; never saved. */
  textKey?: TranslationKey;
};

export type AssistantMessage = {
  id: string;
  role: 'assistant';
  reply: ReplyId;
  counts: Counts;
  steps: Step[];
  /** The tab the answer opened on the right. */
  opened?: string;
};

export type Message = UserMessage | AssistantMessage;

/** The chats a fresh browser starts with. */
export const SEED_IDS = ['day', 'inbox', 'week', 'offer'] as const;
export type SeedId = (typeof SEED_IDS)[number];

export type Chat = {
  id: string;
  /** A scripted chat: its first turns come from `seedMessages`. */
  seed?: SeedId;
  /** Set from the first message of a chat the person started. */
  title?: string;
  messages: Message[];
  updated: number;
};

/** Where an answer opens the right pane. */
export type OpenTarget = { id: string; route?: string };

export type Answer = {
  reply: ReplyId;
  open?: OpenTarget;
  steps: StepKind[];
};

/** One row of the rule table: the first row a message matches answers. */
type Rule = {
  /** Words the message may begin a word with. */
  stems?: readonly string[];
  /** Whole words the message may be. */
  words?: readonly string[];
  answer: Answer;
};

/** The rule table, most specific first. German and English words. */
export const RULES: readonly Rule[] = [
  {
    stems: ['vertrag', 'verträge', 'contract', 'signat', 'unterschr'],
    answer: { reply: 'contracts', open: { id: 'contracts' }, steps: ['open'] },
  },
  {
    stems: ['kunde', 'customer', 'crm', 'unternehmen', 'compan', 'firma'],
    answer: { reply: 'customers', open: { id: 'companies' }, steps: ['open'] },
  },
  {
    stems: ['agent'],
    answer: { reply: 'agents', open: { id: 'agents' }, steps: ['open'] },
  },
  {
    stems: ['notiz', 'note', 'protokoll', 'memo'],
    answer: {
      reply: 'notes',
      open: { id: NOTES_VIEW },
      steps: ['notes', 'open'],
    },
  },
  {
    stems: ['aktivit', 'activity', 'verlauf', 'history', 'changed', 'geändert'],
    answer: {
      reply: 'activity',
      open: { id: ACTIVITY_VIEW },
      steps: ['tasks', 'notes', 'open'],
    },
  },
  {
    stems: ['mail', 'email', 'e-mail', 'post', 'inbox', 'nachricht'],
    answer: { reply: 'mail', open: { id: 'mail' }, steps: ['mail', 'open'] },
  },
  {
    stems: [
      'termin',
      'kalender',
      'calendar',
      'meeting',
      'event',
      'woche',
      'week',
    ],
    answer: {
      reply: 'calendar',
      open: { id: 'calendar' },
      steps: ['agenda', 'open'],
    },
  },
  {
    stems: ['aufgabe', 'task', 'todo', 'to-do'],
    answer: { reply: 'tasks', open: { id: 'tasks' }, steps: ['tasks', 'open'] },
  },
  {
    stems: ['chat', 'kanal', 'channel', 'team'],
    answer: { reply: 'channels', open: { id: 'channels' }, steps: ['open'] },
  },
  {
    stems: ['dokument', 'document', 'drive', 'datei', 'file'],
    answer: { reply: 'documents', open: { id: 'documents' }, steps: ['open'] },
  },
  {
    stems: ['heute', 'today', 'tag', 'day', 'überblick', 'overview'],
    answer: {
      reply: 'today',
      open: { id: TODAY_VIEW },
      steps: ['tasks', 'mail', 'agenda', 'open'],
    },
  },
  {
    stems: ['hilfe', 'help', 'kannst'],
    words: ['can'],
    answer: { reply: 'help', steps: [] },
  },
  {
    words: ['hallo', 'hi', 'hey', 'hello', 'guten', 'moin', 'servus'],
    answer: { reply: 'hello', steps: [] },
  },
];

/** What a message no rule matches gets. */
export const FALLBACK_ANSWER: Answer = { reply: 'fallback', steps: [] };

function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}-]+/u)
    .filter((word) => word.length > 0);
}

/** The answer to `text`: the first rule whose words it uses. */
export function answerTo(text: string): Answer {
  const words = wordsOf(text);
  for (const rule of RULES) {
    const stemHit = rule.stems?.some((stem) =>
      words.some((word) => word.startsWith(stem))
    );
    const wordHit = rule.words?.some((each) => words.includes(each));
    if (stemHit || wordHit) return rule.answer;
  }
  return FALLBACK_ANSWER;
}

/** The step rows of an answer: what was read, how many, what was opened. */
export function stepsOf(
  kinds: readonly StepKind[],
  counts: Counts,
  open: OpenTarget | undefined
): Step[] {
  return kinds.map((kind): Step => {
    if (kind === 'tasks') return { kind, n: counts.tasks };
    if (kind === 'mail') return { kind, n: counts.mail };
    if (kind === 'agenda') return { kind, n: counts.events };
    if (kind === 'open') return { kind, view: open?.id };
    return { kind };
  });
}

/** The assistant's message for an answer to a message sent just now. */
export function assistantMessage(
  id: string,
  answer: Answer,
  counts: Counts
): AssistantMessage {
  return {
    id,
    role: 'assistant',
    reply: answer.reply,
    counts,
    steps: stepsOf(answer.steps, counts, answer.open),
    ...(answer.open ? { opened: answer.open.id } : undefined),
  };
}

/** A scripted chat: its title, what was asked, and the rule that answers. */
type Seed = {
  id: SeedId;
  titleKey: TranslationKey;
  askKey: TranslationKey;
  /** The message the scripted turn answers, matched like a typed one. */
  ask: Answer;
};

export const SEEDS: readonly Seed[] = [
  {
    id: 'day',
    titleKey: 'demoVariants.zweiklangSeedDayTitle',
    askKey: 'demoVariants.zweiklangChipToday',
    ask:
      RULES.find((rule) => rule.answer.reply === 'today')?.answer ??
      FALLBACK_ANSWER,
  },
  {
    id: 'inbox',
    titleKey: 'demoVariants.zweiklangSeedInboxTitle',
    askKey: 'demoVariants.zweiklangSeedInboxAsk',
    ask:
      RULES.find((rule) => rule.answer.reply === 'mail')?.answer ??
      FALLBACK_ANSWER,
  },
  {
    id: 'week',
    titleKey: 'demoVariants.zweiklangSeedWeekTitle',
    askKey: 'demoVariants.zweiklangSeedWeekAsk',
    ask:
      RULES.find((rule) => rule.answer.reply === 'calendar')?.answer ??
      FALLBACK_ANSWER,
  },
  {
    id: 'offer',
    titleKey: 'demoVariants.zweiklangSeedOfferTitle',
    askKey: 'demoVariants.zweiklangSeedOfferAsk',
    ask:
      RULES.find((rule) => rule.answer.reply === 'contracts')?.answer ??
      FALLBACK_ANSWER,
  },
];

export function seedOf(id: SeedId | undefined): Seed | undefined {
  return SEEDS.find((seed) => seed.id === id);
}

/**
 * The turns a scripted chat starts with, over the counts Macro reports now:
 * a question and the answer its rule gives. Never saved.
 */
export function seedMessages(
  id: SeedId | undefined,
  counts: Counts
): Message[] {
  const seed = seedOf(id);
  if (!seed) return [];
  return [
    { id: `${seed.id}-ask`, role: 'user', text: '', textKey: seed.askKey },
    assistantMessage(`${seed.id}-reply`, seed.ask, counts),
  ];
}

/** The turns a chat shows: its script, then what was said; a welcome if none. */
export function transcriptOf(chat: Chat, counts: Counts): Message[] {
  const turns = [...seedMessages(chat.seed, counts), ...chat.messages];
  if (turns.length > 0) return turns;
  return [assistantMessage('welcome', { reply: 'welcome', steps: [] }, counts)];
}

/** How long a chat title from a first message may be. */
export const TITLE_MAX = 40;

/** A chat's title from its first message: one line, shortened with an ellipsis. */
export function titleFrom(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > TITLE_MAX
    ? `${line.slice(0, TITLE_MAX - 1).trimEnd()}…`
    : line;
}

/** The last thing the person said in a chat, for its list row. */
export function lastAsk(
  chat: Chat,
  seedText: (key: TranslationKey) => string
): string {
  const own = [...chat.messages]
    .reverse()
    .find((message) => message.role === 'user');
  if (own) return own.text;
  const seed = seedOf(chat.seed);
  return seed ? seedText(seed.askKey) : '';
}

/** The chats whose title or last question contain `query`, newest first. */
export function filterChats(
  chats: readonly Chat[],
  query: string,
  textOf: (chat: Chat) => { title: string; ask: string }
): Chat[] {
  const needle = query.trim().toLowerCase();
  const sorted = [...chats].sort((a, b) => b.updated - a.updated);
  if (!needle) return sorted;
  return sorted.filter((chat) => {
    const { title, ask } = textOf(chat);
    return `${title}\n${ask}`.toLowerCase().includes(needle);
  });
}

/** The chats a fresh browser starts with, the first one in front. */
export function seedChats(): Chat[] {
  return SEEDS.map((seed, index) => ({
    id: `seed-${seed.id}`,
    seed: seed.id,
    messages: [],
    updated: SEEDS.length - index,
  }));
}

/** A chat the person started: empty, newest. */
export function newChat(id: string, now: number): Chat {
  return { id, messages: [], updated: now };
}

/** `chat` with `message` said in it; the first one names an unnamed chat. */
export function say(chat: Chat, message: Message, now: number): Chat {
  const first = message.role === 'user' && !chat.title && !chat.seed;
  const title =
    first && message.role === 'user' ? titleFrom(message.text) : chat.title;
  return {
    ...chat,
    ...(title ? { title } : undefined),
    messages: [...chat.messages, message].slice(-MESSAGES_KEEP),
    updated: now,
  };
}

/** How many saved chats and messages per chat survive. */
export const CHATS_KEEP = 30;
export const MESSAGES_KEEP = 60;
const TEXT_MAX = 2000;
const COUNT_MAX = 1_000_000;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const VIEW_PATTERN = /^[a-z][a-z0-9-]{0,47}$/;
const STEP_KINDS: readonly StepKind[] = [
  'tasks',
  'mail',
  'agenda',
  'notes',
  'open',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validCount(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
    ? Math.min(value, COUNT_MAX)
    : 0;
}

function validSteps(value: unknown): Step[] {
  if (!Array.isArray(value)) return [];
  const steps: Step[] = [];
  for (const item of value.slice(0, 8)) {
    if (!isRecord(item)) continue;
    const kind = STEP_KINDS.find((each) => each === item.kind);
    if (!kind) continue;
    const step: Step = { kind };
    if (typeof item.n === 'number') step.n = validCount(item.n);
    if (typeof item.view === 'string' && VIEW_PATTERN.test(item.view))
      step.view = item.view;
    steps.push(step);
  }
  return steps;
}

function validMessage(value: unknown): Message | undefined {
  if (!isRecord(value)) return undefined;
  const { id } = value;
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) return undefined;
  if (value.role === 'user') {
    if (typeof value.text !== 'string' || value.text.length === 0)
      return undefined;
    return { id, role: 'user', text: value.text.slice(0, TEXT_MAX) };
  }
  if (value.role !== 'assistant') return undefined;
  const reply = REPLY_IDS.find((each) => each === value.reply);
  if (!reply) return undefined;
  const counts = isRecord(value.counts) ? value.counts : {};
  const opened =
    typeof value.opened === 'string' && VIEW_PATTERN.test(value.opened)
      ? value.opened
      : undefined;
  return {
    id,
    role: 'assistant',
    reply,
    counts: {
      tasks: validCount(counts.tasks),
      mail: validCount(counts.mail),
      events: validCount(counts.events),
    },
    steps: validSteps(value.steps),
    ...(opened ? { opened } : undefined),
  };
}

/** The chats read from a saved value; what does not fit drops. */
export function validChats(value: unknown): Chat[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const chats: Chat[] = [];
  for (const item of value.slice(0, CHATS_KEEP)) {
    if (!isRecord(item)) continue;
    const { id } = item;
    if (typeof id !== 'string' || !ID_PATTERN.test(id) || seen.has(id))
      continue;
    seen.add(id);
    const seed = SEED_IDS.find((each) => each === item.seed);
    const messages = Array.isArray(item.messages)
      ? item.messages
          .slice(-MESSAGES_KEEP)
          .map(validMessage)
          .filter((message): message is Message => message !== undefined)
      : [];
    const title =
      typeof item.title === 'string' && item.title.trim().length > 0
        ? item.title.slice(0, TITLE_MAX)
        : undefined;
    chats.push({
      id,
      ...(seed ? { seed } : undefined),
      ...(title ? { title } : undefined),
      messages,
      updated:
        typeof item.updated === 'number' && Number.isFinite(item.updated)
          ? item.updated
          : 0,
    });
  }
  return chats;
}
