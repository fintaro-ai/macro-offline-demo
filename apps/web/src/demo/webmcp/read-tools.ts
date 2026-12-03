/**
 * The tools that read the demo workspace: what the signed-in person can see,
 * through the same store rows, visibility rules and search engine the app's
 * own requests are answered from. They change nothing.
 */

import {
  type CorpusKind,
  search,
} from '../handlers/ai-agents-routines-search/search/engine';
import { corpus } from '../handlers/ai-agents-routines-search/shared/corpus';
import {
  type CalendarEventRow,
  occurrencesOf,
} from '../handlers/calendar-contacts-crm/calendar/model';
import {
  visibleEvents,
  yearsBetween,
} from '../handlers/calendar-contacts-crm/calendar/store';
import {
  type CrmCompanyRow,
  companiesTable,
  contactsTable,
} from '../handlers/calendar-contacts-crm/crm/model';
import { pipelineEntriesFor } from '../handlers/calendar-contacts-crm/crm/pipeline-entries';
import {
  type DemoViewer,
  viewerOf,
} from '../handlers/calendar-contacts-crm/shared/people';
import {
  addDays,
  DEMO_TIME_ZONE,
  isoDate,
  localToUtcMs,
  parseIsoDate,
  todayIn,
} from '../handlers/calendar-contacts-crm/shared/time';
import {
  type ChannelRow,
  channelDisplayName,
  commsTables,
  displayNameOf,
  plainText,
} from '../handlers/channels-calls-notifications/model';
import {
  catalogMarkdown,
  markupContext,
} from '../handlers/documents-editors/content';
import {
  documentsTable,
  storedMarkdown,
} from '../handlers/documents-editors/model';
import {
  deriveThread,
  type EmailMessageRow,
  htmlToText,
  messageTime,
  visibleThreads,
} from '../handlers/email/model';
import { initiativesTable } from '../handlers/tasks-projects-databases/initiatives-model';
import { SYS } from '../handlers/tasks-projects-databases/model';
import {
  dateOf,
  numberOf as numberValueOf,
  optionLabel,
  type PropertyValue,
  valueOf as propertyValueOf,
  referenceIds,
  selectIds,
} from '../handlers/tasks-projects-databases/properties';
import {
  isTaskDone,
  shortId,
  type TaskRow,
  taskProjectId,
  taskStatus,
  tasksTable,
} from '../handlers/tasks-projects-databases/tasks';
import { expandMarkup } from '../seed/documents-editors/markup';
import { findDemoPerson } from '../seed/world';
import type { DemoStore } from '../store/store';
import {
  type CheckedInput,
  checkInput,
  flagOf,
  numberOf,
  textOf,
} from './input';
import {
  chipsToText,
  clip,
  clipBlock,
  type Fields,
  foldName,
  listing,
  localDay,
  localMinute,
  matchesWords,
  type Named,
  pickNamed,
} from './text';
import type {
  DemoTool,
  ToolInputSchema,
  ToolOutcome,
  ToolProperty,
} from './types';

/** What the page shows right now; read from the DOM by `view.ts`. */
export type CurrentView = {
  route: string;
  title: string;
  interfaceLanguage: string;
  theme: 'light' | 'dark';
  brand: string;
  liveAgent: 'available' | 'running' | 'unavailable';
};

export type ReadContext = {
  store: DemoStore;
  now: () => Date;
  view: () => CurrentView;
};

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 20;
const NAME_LENGTH = 90;
const SNIPPET_LENGTH = 110;
const BODY_LENGTH = 1100;
const MESSAGE_LENGTH = 300;
const DEFAULT_CALENDAR_DAYS = 7;
const MAX_CALENDAR_DAYS = 62;

const LIMIT: ToolProperty = {
  type: 'integer',
  description: `How many items to return (default ${DEFAULT_LIMIT}).`,
  minimum: 1,
  maximum: MAX_LIMIT,
};

const SEARCH_KINDS = {
  document: ['document'],
  mail: ['email'],
  channel: ['channel'],
  message: ['channelMessage'],
  project: ['initiative'],
  folder: ['project'],
  company: ['company'],
  contact: ['contact'],
} as const satisfies Record<string, readonly CorpusKind[]>;

type SearchKind = keyof typeof SEARCH_KINDS | 'task';

const SEARCH_KIND_NAMES: readonly SearchKind[] = [
  'task',
  'document',
  'mail',
  'channel',
  'message',
  'project',
  'folder',
  'company',
  'contact',
];

type ReadSpec = {
  name: string;
  title: string;
  description: string;
  properties?: Record<string, ToolProperty>;
  required?: string[];
  /** The answer quotes text people wrote. */
  untrustedContent?: boolean;
  read: (
    input: CheckedInput,
    context: ReadContext
  ) => ToolOutcome | Promise<ToolOutcome>;
};

function readTool(spec: ReadSpec, context: () => ReadContext): DemoTool {
  const inputSchema: ToolInputSchema = {
    type: 'object',
    properties: spec.properties ?? {},
    required: spec.required ?? [],
    additionalProperties: false,
  };
  return {
    name: spec.name,
    title: spec.title,
    description: spec.description,
    kind: 'read',
    inputSchema,
    consequential: false,
    untrustedContent: spec.untrustedContent ?? false,
    run: async (input) => spec.read(checkInput(inputSchema, input), context()),
  };
}

function limitOf(input: CheckedInput): number {
  return numberOf(input, 'limit') ?? DEFAULT_LIMIT;
}

/** "3 of 12 tasks" when the list was cut, "3 tasks" otherwise. */
function countLabel(shown: number, total: number, noun: string): string {
  return shown < total ? `${shown} of ${total} ${noun}` : `${total} ${noun}`;
}

function notFound<T>(
  noun: string,
  wanted: string,
  named: Named<T>,
  nameOf: (item: T) => string,
  listTool: string
): ToolOutcome {
  const similar = named.similar.slice(0, 5).map(nameOf);
  const text =
    similar.length > 0
      ? `Several ${noun}s match "${wanted}": ${similar.join('; ')}. Pass one exact name or its id.`
      : `No ${noun} matches "${wanted}". Use ${listTool} to see what exists.`;
  return { ok: false, text };
}

function signedInViewer(context: ReadContext): DemoViewer | undefined {
  return viewerOf(context.store);
}

const SIGNED_OUT: ToolOutcome = {
  ok: false,
  text: 'Nobody is signed in to the demo workspace, so there is nothing to read. Ask the user to sign in on the page.',
};

function personName(userId: string | null | undefined): string {
  if (!userId) return '';
  return findDemoPerson(userId)?.name ?? displayNameOf(userId);
}

// --- search ---------------------------------------------------------------------

function isTask(store: DemoStore, id: string): boolean {
  return Boolean(tasksTable(store).get(id));
}

/** Row internals the search text carries: type names, hashes, enum values. */
const SNIPPET_NOISE = /\bGraphql\w+|\b[0-9a-f]{12,}\b|\b[A-Z][A-Z_]{3,}\b/g;
const SHORTEST_SNIPPET = 16;

/** The matching line without the item's own name and without internals. */
function tidySnippet(snippet: string | undefined, name: string): string {
  const text = clip(
    (snippet ?? '')
      .replace(/<\/?macro_em>/g, '')
      .replaceAll(name, ' ')
      .replace(SNIPPET_NOISE, ' ')
      .replace(/(^|\s)…(\s|$)/g, ' '),
    SNIPPET_LENGTH
  );
  return text.length >= SHORTEST_SNIPPET ? text : '';
}

function searchWorkspace(
  input: CheckedInput,
  context: ReadContext
): ToolOutcome {
  const viewer = signedInViewer(context);
  if (!viewer) return SIGNED_OUT;

  const query = textOf(input, 'query') ?? '';
  const wanted = textOf(input, 'type') as SearchKind | undefined;
  // Tasks are documents in the corpus; the task table tells them apart.
  const kinds: readonly CorpusKind[] | undefined =
    wanted === undefined
      ? undefined
      : wanted === 'task'
        ? ['document']
        : SEARCH_KINDS[wanted];

  const hits = search(context.store, viewer.userId, { query, kinds }).filter(
    (hit) => {
      if (wanted === 'task') return isTask(context.store, hit.entry.id);
      if (wanted === 'document') return !isTask(context.store, hit.entry.id);
      return true;
    }
  );
  const shown = hits.slice(0, limitOf(input));

  const items = shown.map((hit) => {
    const { entry } = hit;
    const task = entry.kind === 'document' && isTask(context.store, entry.id);
    const type =
      SEARCH_KIND_NAMES.find(
        (name) =>
          name !== 'task' && SEARCH_KINDS[name].some((k) => k === entry.kind)
      ) ?? entry.kind;
    return {
      type: task ? 'task' : type,
      id: entry.id,
      name: clip(entry.name, NAME_LENGTH),
      snippet: tidySnippet(hit.snippets[0], entry.name),
      updated: localDay(entry.updatedAt),
    };
  });

  return {
    ok: true,
    text: listing(
      `${countLabel(items.length, hits.length, 'results')} for "${query}", best first`,
      items.map(
        (item): Fields => [
          ['type', item.type],
          ['name', item.name],
          ['text', item.snippet],
          ['updated', item.updated],
          ['id', item.id],
        ]
      ),
      items.length === 0
        ? 'Try fewer or other words; German and English words both match.'
        : undefined
    ),
    data: { total: hits.length, items },
  };
}

// --- tasks ----------------------------------------------------------------------

function taskFacts(store: DemoStore, task: TaskRow) {
  const statusId = taskStatus(store, task.id);
  const priorityId = selectIds(
    propertyValueOf(store, task.id, SYS.PRIORITY)
  )[0];
  const projectId = taskProjectId(store, task.id);
  const assignees = referenceIds(
    propertyValueOf(store, task.id, SYS.ASSIGNEES)
  );
  return {
    id: task.id,
    number: shortId(task),
    title: clip(task.name, NAME_LENGTH),
    status: statusId ? optionLabel(store, statusId) : '',
    done: isTaskDone(store, task.id),
    priority: priorityId ? optionLabel(store, priorityId) : '',
    assignees: assignees.map(personName),
    due: localDay(dateOf(propertyValueOf(store, task.id, SYS.DUE_DATE))),
    project: projectId
      ? (initiativesTable(store).get(projectId)?.name ?? '')
      : '',
    updated: localDay(task.updatedAt),
  };
}

type TaskFacts = ReturnType<typeof taskFacts>;

function taskFields(task: TaskFacts): Fields {
  return [
    ['task', task.number],
    ['title', task.title],
    ['status', task.status],
    ['priority', task.priority],
    ['assignee', task.assignees.join(', ')],
    ['due', task.due],
    ['project', task.project],
    ['id', task.id],
  ];
}

function listTasks(input: CheckedInput, context: ReadContext): ToolOutcome {
  const { store } = context;
  const status = textOf(input, 'status') ?? 'open';
  const assignee = textOf(input, 'assignee');
  const project = textOf(input, 'project');
  const query = textOf(input, 'query');

  const tasks = tasksTable(store)
    .list((task) => !task.deletedAt)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((task) => taskFacts(store, task))
    .filter((task) => {
      if (status === 'open' && task.done) return false;
      if (status === 'done' && !task.done) return false;
      if (assignee && !task.assignees.some((n) => matchesWords(n, assignee))) {
        return false;
      }
      if (project && !matchesWords(task.project, project)) return false;
      return matchesWords(`${task.number} ${task.title}`, query);
    });
  const shown = tasks.slice(0, limitOf(input));

  return {
    ok: true,
    text: listing(
      `${countLabel(shown.length, tasks.length, `${status} tasks`)}, last changed first`,
      shown.map(taskFields),
      'Use get_task with a task number for the description.'
    ),
    data: { total: tasks.length, items: shown },
  };
}

function getTask(input: CheckedInput, context: ReadContext): ToolOutcome {
  const { store } = context;
  const wanted = textOf(input, 'task') ?? '';
  const tasks = tasksTable(store).list((task) => !task.deletedAt);
  const named = pickNamed(
    tasks,
    wanted,
    (task) => task.id,
    (task) => [task.name, shortId(task), String(task.number)]
  );
  if (!named.found) {
    return notFound('task', wanted, named, (task) => task.name, 'list_tasks');
  }

  const task = named.found;
  const facts = taskFacts(store, task);
  const description = clipBlock(chipsToText(task.markdown), BODY_LENGTH);
  return {
    ok: true,
    text: [
      listing(`Task ${facts.number}`, [taskFields(facts)]),
      description ? `Description:\n${description}` : 'No description.',
    ].join('\n'),
    data: { ...facts, description },
  };
}

// --- documents ------------------------------------------------------------------

function documentEntries(context: ReadContext, viewer: DemoViewer) {
  return corpus(context.store, viewer.userId).filter(
    (entry) => entry.kind === 'document' && !isTask(context.store, entry.id)
  );
}

function listDocuments(input: CheckedInput, context: ReadContext): ToolOutcome {
  const viewer = signedInViewer(context);
  if (!viewer) return SIGNED_OUT;

  const query = textOf(input, 'query');
  const fileType = textOf(input, 'file_type')?.toLowerCase();
  const documents = documentEntries(context, viewer).filter(
    (entry) =>
      matchesWords(entry.name, query) &&
      (!fileType || (entry.fileType ?? 'md').toLowerCase() === fileType)
  );
  const items = documents.slice(0, limitOf(input)).map((entry) => ({
    id: entry.id,
    name: clip(entry.name, NAME_LENGTH),
    fileType: entry.fileType ?? 'md',
    owner: personName(entry.ownerId),
    updated: localDay(entry.updatedAt),
  }));

  return {
    ok: true,
    text: listing(
      `${countLabel(items.length, documents.length, 'documents')}, last changed first`,
      items.map(
        (item): Fields => [
          ['name', item.name],
          ['file type', item.fileType],
          ['owner', item.owner],
          ['updated', item.updated],
          ['id', item.id],
        ]
      ),
      'Use get_document with a name or id for the text.'
    ),
    data: { total: documents.length, items },
  };
}

async function getDocument(
  input: CheckedInput,
  context: ReadContext
): Promise<ToolOutcome> {
  const viewer = signedInViewer(context);
  if (!viewer) return SIGNED_OUT;

  const wanted = textOf(input, 'document') ?? '';
  const named = pickNamed(
    documentEntries(context, viewer),
    wanted,
    (entry) => entry.id,
    (entry) => [entry.name]
  );
  if (!named.found) {
    return notFound(
      'document',
      wanted,
      named,
      (entry) => entry.name,
      'list_documents'
    );
  }

  // The text: the seeded catalog's, else what a domain stored with the row.
  const entry = named.found;
  const contentKey = documentsTable(context.store).get(entry.id)?.contentKey;
  const seeded = contentKey
    ? await catalogMarkdown(contentKey, context.store.locale)
    : undefined;
  const markdown = seeded ?? storedMarkdown(context.store, entry.id) ?? '';
  const expanded = expandMarkup(
    markdown,
    markupContext(context.store, context.now())
  );
  const content = clipBlock(chipsToText(expanded), BODY_LENGTH);
  const facts = {
    id: entry.id,
    name: clip(entry.name, NAME_LENGTH),
    fileType: entry.fileType ?? 'md',
    owner: personName(entry.ownerId),
    updated: localDay(entry.updatedAt),
  };

  return {
    ok: true,
    text: [
      listing(`Document "${facts.name}"`, [
        [
          ['file type', facts.fileType],
          ['owner', facts.owner],
          ['updated', facts.updated],
          ['id', facts.id],
        ],
      ]),
      content
        ? `Text:\n${content}`
        : 'This file has no text to read here (open it in the page to see it).',
    ].join('\n'),
    data: { ...facts, content },
  };
}

// --- mail -----------------------------------------------------------------------

function contactLabel(
  contact: { name?: string | null; email: string } | null
): string {
  if (!contact) return '';
  return contact.name ? `${contact.name} <${contact.email}>` : contact.email;
}

function mailThreads(context: ReadContext, viewer: DemoViewer) {
  return visibleThreads(context.store, viewer.userId)
    .map(({ thread }) => {
      const facts = deriveThread(context.store, thread);
      const messages = facts.messages.filter(
        (message) => !message.inTrash && !message.inJunk && !message.isDraft
      );
      const latest = messages[messages.length - 1];
      return { thread, facts, messages, latest };
    })
    .filter(
      (entry): entry is typeof entry & { latest: EmailMessageRow } =>
        entry.latest !== undefined
    )
    .sort((a, b) => messageTime(b.latest) - messageTime(a.latest));
}

function threadSubject(messages: readonly EmailMessageRow[]): string {
  return messages.find((message) => message.subject)?.subject ?? '(no subject)';
}

function listMailThreads(
  input: CheckedInput,
  context: ReadContext
): ToolOutcome {
  const viewer = signedInViewer(context);
  if (!viewer) return SIGNED_OUT;

  const query = textOf(input, 'query');
  const unreadOnly = flagOf(input, 'unread_only');
  const inboxOnly = (textOf(input, 'folder') ?? 'inbox') === 'inbox';

  const threads = mailThreads(context, viewer).filter((entry) => {
    if (inboxOnly && !entry.thread.inboxVisible) return false;
    if (unreadOnly && entry.facts.isRead) return false;
    const people = entry.messages
      .map((message) => contactLabel(message.from))
      .join(' ');
    return matchesWords(`${threadSubject(entry.messages)} ${people}`, query);
  });
  const items = threads.slice(0, limitOf(input)).map((entry) => ({
    id: entry.thread.id,
    subject: clip(threadSubject(entry.messages), NAME_LENGTH),
    from: contactLabel(entry.latest.from),
    date: localMinute(entry.latest.internalDateTs),
    unread: !entry.facts.isRead,
    needsReply: entry.thread.focus?.needsReply ?? false,
    messages: entry.messages.length,
    snippet: clip(entry.latest.snippet, SNIPPET_LENGTH),
  }));

  return {
    ok: true,
    text: listing(
      `${countLabel(items.length, threads.length, 'mail threads')}, newest first`,
      items.map(
        (item): Fields => [
          ['subject', item.subject],
          ['latest from', item.from],
          ['date', item.date],
          ['unread', item.unread ? 'yes' : ''],
          ['needs reply', item.needsReply ? 'yes' : ''],
          ['messages', item.messages],
          ['text', item.snippet],
          ['id', item.id],
        ]
      ),
      'Use get_mail_thread with a subject or id for the messages.'
    ),
    data: { total: threads.length, items },
  };
}

function messageText(message: EmailMessageRow): string {
  const html = message.bodyReplyless ?? message.bodyHtml;
  const text = (html ? htmlToText(html) : '') || message.bodyText;
  return clip(text || message.snippet, MESSAGE_LENGTH);
}

function getMailThread(input: CheckedInput, context: ReadContext): ToolOutcome {
  const viewer = signedInViewer(context);
  if (!viewer) return SIGNED_OUT;

  const wanted = textOf(input, 'thread') ?? '';
  const named = pickNamed(
    mailThreads(context, viewer),
    wanted,
    (entry) => entry.thread.id,
    (entry) => [threadSubject(entry.messages)]
  );
  if (!named.found) {
    return notFound(
      'mail thread',
      wanted,
      named,
      (entry) => threadSubject(entry.messages),
      'list_mail_threads'
    );
  }

  // The newest messages, oldest of them first, so the thread reads in order.
  const { thread, messages } = named.found;
  const newest = messages.slice(-(numberOf(input, 'limit') ?? 4));
  const items = newest.map((message) => ({
    id: message.id,
    from: contactLabel(message.from),
    to: message.to.map(contactLabel).join(', '),
    date: localMinute(message.internalDateTs),
    text: messageText(message),
  }));
  const subject = clip(threadSubject(messages), NAME_LENGTH);

  return {
    ok: true,
    text: listing(
      `Mail thread "${subject}" (id: ${thread.id}): ${countLabel(items.length, messages.length, 'messages')}, oldest first`,
      items.map(
        (item): Fields => [
          ['from', item.from],
          ['to', clip(item.to, NAME_LENGTH)],
          ['date', item.date],
          ['text', item.text],
        ]
      )
    ),
    data: { id: thread.id, subject, total: messages.length, items },
  };
}

// --- channels -------------------------------------------------------------------

function visibleChannels(context: ReadContext, viewer: DemoViewer) {
  const channels = commsTables(context.store).channels;
  return corpus(context.store, viewer.userId)
    .filter((entry) => entry.kind === 'channel')
    .flatMap((entry) => {
      const channel = channels.get(entry.id);
      return channel && !channel.deletedAt ? [channel] : [];
    });
}

function channelMessages(store: DemoStore, channel: ChannelRow) {
  return commsTables(store)
    .messages.list(
      (message) =>
        message.parentType === 'channel' &&
        message.parentId === channel.id &&
        message.kind === 'message' &&
        !message.deletedAt
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function listChannels(input: CheckedInput, context: ReadContext): ToolOutcome {
  const viewer = signedInViewer(context);
  if (!viewer) return SIGNED_OUT;

  const kind = textOf(input, 'kind') ?? 'all';
  const query = textOf(input, 'query');
  const channels = visibleChannels(context, viewer)
    .map((channel) => {
      const messages = channelMessages(context.store, channel);
      const latest = messages[messages.length - 1];
      return {
        id: channel.id,
        name: clip(channelDisplayName(channel, viewer.userId), NAME_LENGTH),
        kind:
          channel.channelType === 'direct_message'
            ? ('direct' as const)
            : ('channel' as const),
        members: channel.participants.filter((member) => !member.leftAt).length,
        latestAt: localMinute(latest?.createdAt),
        latestFrom: latest ? personName(latest.senderId) : '',
        sortKey: latest?.createdAt ?? channel.updatedAt,
      };
    })
    .filter(
      (channel) =>
        (kind === 'all' || channel.kind === kind) &&
        matchesWords(channel.name, query)
    )
    .sort((a, b) => b.sortKey.localeCompare(a.sortKey));
  const items = channels
    .slice(0, limitOf(input))
    .map(({ sortKey: _sortKey, ...item }) => item);

  return {
    ok: true,
    text: listing(
      `${countLabel(items.length, channels.length, 'channels and direct messages')}, latest message first`,
      items.map(
        (item): Fields => [
          ['name', item.name],
          ['kind', item.kind],
          ['members', item.members],
          ['latest message', item.latestAt],
          ['from', item.latestFrom],
          ['id', item.id],
        ]
      ),
      'Use list_channel_messages with a channel name or id to read it.'
    ),
    data: { total: channels.length, items },
  };
}

function listChannelMessages(
  input: CheckedInput,
  context: ReadContext
): ToolOutcome {
  const viewer = signedInViewer(context);
  if (!viewer) return SIGNED_OUT;

  const wanted = (textOf(input, 'channel') ?? '').replace(/^#/, '');
  const named = pickNamed(
    visibleChannels(context, viewer),
    wanted,
    (channel) => channel.id,
    (channel) => [channelDisplayName(channel, viewer.userId)]
  );
  if (!named.found) {
    return notFound(
      'channel',
      wanted,
      named,
      (channel) => channelDisplayName(channel, viewer.userId),
      'list_channels'
    );
  }

  const channel = named.found;
  const messages = channelMessages(context.store, channel);
  const items = messages.slice(-limitOf(input)).map((message) => ({
    id: message.id,
    from: message.guestName ?? personName(message.senderId),
    date: localMinute(message.createdAt),
    reply: message.threadId !== null,
    text: plainText(message.content, MESSAGE_LENGTH),
  }));
  const name = channelDisplayName(channel, viewer.userId);

  return {
    ok: true,
    text: listing(
      `"${name}" (id: ${channel.id}): ${countLabel(items.length, messages.length, 'messages')}, oldest first`,
      items.map(
        (item): Fields => [
          ['from', item.from],
          ['date', item.date],
          ['in a thread', item.reply ? 'yes' : ''],
          ['text', item.text],
        ]
      )
    ),
    data: { id: channel.id, name, total: messages.length, items },
  };
}

// --- calendar -------------------------------------------------------------------

function eventTitle(
  event: CalendarEventRow,
  exceptionTitle: string | undefined
): string {
  return clip(exceptionTitle ?? event.title, NAME_LENGTH);
}

function listCalendarEvents(
  input: CheckedInput,
  context: ReadContext
): ToolOutcome {
  const viewer = signedInViewer(context);
  if (!viewer) return SIGNED_OUT;

  const today = todayIn(context.now());
  const fromDay = parseIsoDate(textOf(input, 'from') ?? '') ?? today;
  const untilDay =
    parseIsoDate(textOf(input, 'to') ?? '') ??
    addDays(fromDay, DEFAULT_CALENDAR_DAYS - 1);
  if (untilDay < fromDay) {
    return { ok: false, text: '"to" must not be before "from".' };
  }
  // A long range lists every weekly meeting many times over: keep it short.
  const lastDay =
    untilDay > addDays(fromDay, MAX_CALENDAR_DAYS)
      ? addDays(fromDay, MAX_CALENDAR_DAYS)
      : untilDay;

  const startMs = localToUtcMs(fromDay, '00:00', DEMO_TIME_ZONE);
  const endMs = localToUtcMs(addDays(lastDay, 1), '00:00', DEMO_TIME_ZONE);
  const query = textOf(input, 'query');

  const occurrences = visibleEvents(
    context.store,
    viewer,
    yearsBetween(startMs, endMs)
  )
    .flatMap((event) =>
      occurrencesOf(event, startMs, endMs)
        .filter((occurrence) => !occurrence.exception?.cancelled)
        .map((occurrence) => ({ event, occurrence }))
    )
    .filter(({ event, occurrence }) =>
      matchesWords(eventTitle(event, occurrence.exception?.title), query)
    )
    .sort(
      (a, b) =>
        a.occurrence.timing.startDay - b.occurrence.timing.startDay ||
        a.occurrence.timing.startTime.localeCompare(
          b.occurrence.timing.startTime
        )
    );

  const items = occurrences
    .slice(0, limitOf(input))
    .map(({ event, occurrence }) => {
      const { timing } = occurrence;
      return {
        id: event.id,
        title: eventTitle(event, occurrence.exception?.title),
        day: isoDate(timing.startDay),
        time: timing.allDay
          ? 'all day'
          : `${timing.startTime}–${timing.endTime}`,
        location: clip(
          occurrence.exception?.location ?? event.location,
          NAME_LENGTH
        ),
        attendees: event.attendees.length,
        recurring: occurrence.recurring,
      };
    });

  return {
    ok: true,
    text: listing(
      `${countLabel(items.length, occurrences.length, 'calendar events')} from ${isoDate(fromDay)} to ${isoDate(lastDay)} (${DEMO_TIME_ZONE}), earliest first`,
      items.map(
        (item): Fields => [
          ['title', item.title],
          ['day', item.day],
          ['time', item.time],
          ['location', item.location],
          ['attendees', item.attendees || ''],
          ['repeats', item.recurring ? 'yes' : ''],
          ['id', item.id],
        ]
      )
    ),
    data: {
      from: isoDate(fromDay),
      to: isoDate(lastDay),
      total: occurrences.length,
      items,
    },
  };
}

// --- CRM ------------------------------------------------------------------------

/** A row of a CRM pipeline that references a record (`crm/pipelines.ts`). */
type PipelineEntry = {
  pipeline: { name: string };
  cells: {
    column: { options: { id: string; value: { value: string } }[] };
    value: PropertyValue | null;
  }[];
};

function isPipelineEntry(entry: unknown): entry is PipelineEntry {
  return (
    typeof entry === 'object' &&
    entry !== null &&
    'pipeline' in entry &&
    'cells' in entry &&
    Array.isArray(entry.cells)
  );
}

/** The stage column of a pipeline row: its first column with options. */
function stageCell(entry: PipelineEntry) {
  return entry.cells.find((cell) => cell.column.options.length > 0);
}

/**
 * The company's deal: its row in the first pipeline the viewer sees it in,
 * with the stage as the pipeline board names it. Where no pipeline holds the
 * company (or the demo serves none), the stage is the one the company was
 * seeded with, by its key (`proposal`).
 */
function dealOf(store: DemoStore, company: CrmCompanyRow) {
  const entry = pipelineEntriesFor(store, company.id, 'company').find(
    isPipelineEntry
  );
  const cell = entry ? stageCell(entry) : undefined;
  if (!entry || !cell) {
    const stage = company.stage ?? '';
    return { pipeline: '', stage, stages: stage ? [stage] : [] };
  }

  const stageId = selectIds(cell.value)[0];
  const options = cell.column.options;
  return {
    pipeline: entry.pipeline.name,
    stage: options.find((option) => option.id === stageId)?.value.value ?? '',
    stages: options.map((option) => option.value.value),
  };
}

function companyFacts(store: DemoStore, company: CrmCompanyRow) {
  const deal = dealOf(store, company);
  const revenue = numberValueOf(
    propertyValueOf(store, company.id, SYS.REVENUE)
  );
  const owner = referenceIds(
    propertyValueOf(store, company.id, SYS.COMPANY_OWNER)
  )[0];
  return {
    id: company.id,
    name: clip(company.name, NAME_LENGTH),
    pipeline: deal.pipeline,
    stage: deal.stage,
    stages: deal.stages,
    dealValueEur: revenue ?? company.revenue,
    owner: personName(owner ?? company.ownerId),
    city: company.city,
    industry: company.industry,
    lastInteraction: localDay(company.lastInteraction),
  };
}

type CompanyFacts = ReturnType<typeof companyFacts>;

function companyFields(company: CompanyFacts): Fields {
  return [
    ['company', company.name],
    ['deal stage', company.stage],
    ['pipeline', company.pipeline],
    ['deal value (EUR)', company.dealValueEur],
    ['owner', company.owner],
    ['city', company.city],
    ['industry', company.industry],
    ['last interaction', company.lastInteraction],
    ['id', company.id],
  ];
}

function visibleCompanies(store: DemoStore): CrmCompanyRow[] {
  return companiesTable(store)
    .list((company) => !company.hidden && !company.mergedInto)
    .sort((a, b) => b.lastInteraction.localeCompare(a.lastInteraction));
}

function listCrmCompanies(
  input: CheckedInput,
  context: ReadContext
): ToolOutcome {
  if (!signedInViewer(context)) return SIGNED_OUT;

  const { store } = context;
  const stage = textOf(input, 'stage');
  const query = textOf(input, 'query');
  const all = visibleCompanies(store).map((company) =>
    companyFacts(store, company)
  );
  // Every stage a deal can be in, in the pipelines' order.
  const stages = [...new Set(all.flatMap((company) => company.stages))].join(
    ', '
  );
  const companies = all.filter(
    (company) =>
      (!stage || foldName(company.stage) === foldName(stage)) &&
      matchesWords(
        `${company.name} ${company.city} ${company.industry}`,
        query
      )
  );
  const shown = companies.slice(0, limitOf(input));

  return {
    ok: true,
    text: listing(
      `${countLabel(shown.length, companies.length, 'companies')}, last interaction first. Deal stages: ${stages}`,
      shown.map(companyFields),
      'Use get_crm_company with a company name for its contacts and notes.'
    ),
    data: { total: companies.length, items: shown },
  };
}

function getCrmCompany(input: CheckedInput, context: ReadContext): ToolOutcome {
  if (!signedInViewer(context)) return SIGNED_OUT;

  const { store } = context;
  const wanted = textOf(input, 'company') ?? '';
  const named = pickNamed(
    visibleCompanies(store),
    wanted,
    (company) => company.id,
    (company) => [company.name, company.key]
  );
  if (!named.found) {
    return notFound(
      'company',
      wanted,
      named,
      (company) => company.name,
      'list_crm_companies'
    );
  }

  const company = named.found;
  const facts = companyFacts(store, company);
  const contacts = contactsTable(store)
    .list(
      (contact) =>
        contact.companyId === company.id &&
        !contact.hidden &&
        !contact.mergedInto
    )
    .map((contact) => ({
      id: contact.id,
      name: contact.name ?? '',
      position: contact.position ?? '',
      email: contact.emails[0] ?? '',
    }));
  const description = clipBlock(company.description, BODY_LENGTH / 2);

  return {
    ok: true,
    text: [
      listing(`Company "${facts.name}"`, [companyFields(facts)]),
      description ? `About: ${description}` : '',
      listing(
        `${contacts.length} contacts`,
        contacts.map(
          (contact): Fields => [
            ['name', contact.name],
            ['position', contact.position],
            ['email', contact.email],
          ]
        )
      ),
    ]
      .filter(Boolean)
      .join('\n'),
    data: { ...facts, description, contacts },
  };
}

// --- the page -------------------------------------------------------------------

function getCurrentView(
  _input: CheckedInput,
  context: ReadContext
): ToolOutcome {
  const view = context.view();
  const viewer = signedInViewer(context);
  const data = {
    ...view,
    contentLocale: context.store.locale,
    signedInAs: viewer?.name ?? null,
    today: isoDate(todayIn(context.now())),
    timeZone: DEMO_TIME_ZONE,
  };

  return {
    ok: true,
    text: listing('The page right now', [
      [
        ['route', data.route],
        ['title', data.title],
        ['signed in as', data.signedInAs ?? 'nobody'],
        ['interface language', data.interfaceLanguage],
        ['content language', data.contentLocale],
        ['brand', data.brand],
        ['theme', data.theme],
        ['live agent', data.liveAgent],
        ['today', `${data.today} (${data.timeZone})`],
      ],
    ]),
    data,
  };
}

// --- the list -------------------------------------------------------------------

const READ_SPECS: readonly ReadSpec[] = [
  {
    name: 'search_workspace',
    title: 'Search the workspace',
    description:
      'Full-text search over the demo workspace: tasks, documents, mail threads, channels, channel messages, projects, folders, CRM companies and contacts. Every word must occur in the name or the text. Returns names, a matching line and ids for the get_ and list_ tools.',
    properties: {
      query: {
        type: 'string',
        description:
          'Words to find, German or English, e.g. "Angebot Donautal".',
        maxLength: 200,
      },
      type: {
        type: 'string',
        description: 'Only this kind of item.',
        enum: SEARCH_KIND_NAMES,
      },
      limit: LIMIT,
    },
    required: ['query'],
    untrustedContent: true,
    read: searchWorkspace,
  },
  {
    name: 'list_tasks',
    title: 'List tasks',
    description:
      "Lists the team's tasks with number, title, status, priority, assignee, due date and project. Open tasks by default; filter by status, assignee name, project name or words of the title.",
    properties: {
      status: {
        type: 'string',
        description: 'open (default): not completed or cancelled.',
        enum: ['open', 'done', 'all'],
      },
      assignee: {
        type: 'string',
        description: 'A person\'s name or first name, e.g. "Max".',
        maxLength: 80,
      },
      project: {
        type: 'string',
        description: 'Words of the project name.',
        maxLength: 80,
      },
      query: {
        type: 'string',
        description: 'Words of the title, or a task number like ALP-12.',
        maxLength: 120,
      },
      limit: LIMIT,
    },
    read: listTasks,
  },
  {
    name: 'get_task',
    title: 'Read a task',
    description:
      'Returns one task with its status, assignee, due date, project and its description.',
    properties: {
      task: {
        type: 'string',
        description: 'A task number (ALP-12), the title or the id.',
        maxLength: 200,
      },
    },
    required: ['task'],
    untrustedContent: true,
    read: getTask,
  },
  {
    name: 'list_documents',
    title: 'List documents',
    description:
      'Lists the documents and files the signed-in person can open (notes, spreadsheets, PDFs, canvases), last changed first, with file type and owner.',
    properties: {
      query: {
        type: 'string',
        description: 'Words of the document name.',
        maxLength: 120,
      },
      file_type: {
        type: 'string',
        description: 'A file type such as md, pdf, docx, xlsx or canvas.',
        maxLength: 12,
      },
      limit: LIMIT,
    },
    read: listDocuments,
  },
  {
    name: 'get_document',
    title: 'Read a document',
    description:
      'Returns one document: file type, owner, last change and the beginning of its text (Markdown documents).',
    properties: {
      document: {
        type: 'string',
        description: 'The document name or id.',
        maxLength: 200,
      },
    },
    required: ['document'],
    untrustedContent: true,
    read: getDocument,
  },
  {
    name: 'list_mail_threads',
    title: 'List mail threads',
    description:
      "Lists the signed-in person's mail threads, newest first: subject, latest sender, date, unread, whether a reply is due, and a preview. The inbox by default.",
    properties: {
      folder: {
        type: 'string',
        description: 'inbox (default) or all threads including done ones.',
        enum: ['inbox', 'all'],
      },
      unread_only: {
        type: 'boolean',
        description: 'Only threads with unread mail.',
      },
      query: {
        type: 'string',
        description: 'Words of the subject or a sender name.',
        maxLength: 120,
      },
      limit: LIMIT,
    },
    untrustedContent: true,
    read: listMailThreads,
  },
  {
    name: 'get_mail_thread',
    title: 'Read a mail thread',
    description:
      'Returns the newest messages of one mail thread, in order: sender, recipients, date and text.',
    properties: {
      thread: {
        type: 'string',
        description: 'The subject (or words of it) or the thread id.',
        maxLength: 200,
      },
      limit: {
        type: 'integer',
        description: 'How many of the newest messages (default 4).',
        minimum: 1,
        maximum: 8,
      },
    },
    required: ['thread'],
    untrustedContent: true,
    read: getMailThread,
  },
  {
    name: 'list_channels',
    title: 'List channels',
    description:
      'Lists the team channels and direct messages the signed-in person is in, with member count and when and by whom the latest message was written.',
    properties: {
      kind: {
        type: 'string',
        description: 'channel, direct (direct messages) or all (default).',
        enum: ['channel', 'direct', 'all'],
      },
      query: {
        type: 'string',
        description: 'Words of the channel or person name.',
        maxLength: 80,
      },
      limit: LIMIT,
    },
    read: listChannels,
  },
  {
    name: 'list_channel_messages',
    title: 'Read a channel',
    description:
      'Returns the newest messages of one channel or direct message, in order: who wrote, when and the text.',
    properties: {
      channel: {
        type: 'string',
        description:
          "The channel name (e.g. vertrieb), a person's name, or the id.",
        maxLength: 120,
      },
      limit: LIMIT,
    },
    required: ['channel'],
    untrustedContent: true,
    read: listChannelMessages,
  },
  {
    name: 'list_calendar_events',
    title: 'List calendar events',
    description:
      "Lists the signed-in person's calendar events in a date range, earliest first: title, day, time (Europe/Vienna), location and attendee count. The next 7 days by default.",
    properties: {
      from: {
        type: 'string',
        format: 'date',
        description: 'First day as YYYY-MM-DD (default: today).',
      },
      to: {
        type: 'string',
        format: 'date',
        description: 'Last day as YYYY-MM-DD (default: 6 days after from).',
      },
      query: {
        type: 'string',
        description: 'Words of the event title.',
        maxLength: 120,
      },
      limit: LIMIT,
    },
    read: listCalendarEvents,
  },
  {
    name: 'list_crm_companies',
    title: 'List CRM companies and deals',
    description:
      'Lists the CRM companies with their deal: stage, deal value in EUR, owner, city, industry and last interaction. Filter by deal stage or words.',
    properties: {
      stage: {
        type: 'string',
        description:
          'A deal stage exactly as an answer of this tool names it (it lists them).',
        maxLength: 60,
      },
      query: {
        type: 'string',
        description: 'Words of the company name, city or industry.',
        maxLength: 120,
      },
      limit: LIMIT,
    },
    read: listCrmCompanies,
  },
  {
    name: 'get_crm_company',
    title: 'Read a CRM company',
    description:
      'Returns one CRM company: its deal stage and value, owner, what it does and wants, and its contacts with position and email.',
    properties: {
      company: {
        type: 'string',
        description: 'The company name (or words of it) or the id.',
        maxLength: 160,
      },
    },
    required: ['company'],
    untrustedContent: true,
    read: getCrmCompany,
  },
  {
    name: 'get_current_view',
    title: 'Describe the page',
    description:
      "Returns what the page shows right now: the route, the title, who is signed in, interface and content language, the brand, the theme, whether the live agent can act, and today's date.",
    read: getCurrentView,
  },
];

/** Every read tool, over the store and page `context` returns when called. */
export function createReadTools(context: () => ReadContext): DemoTool[] {
  return READ_SPECS.map((spec) => readTool(spec, context));
}
