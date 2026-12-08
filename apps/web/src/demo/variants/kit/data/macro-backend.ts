/**
 * Macro as the backend of a UI of your own: the few reads and writes a UI
 * kit's own views need (Warmthunder's board, notes and agenda), over the
 * endpoints Macro's own app calls (the Soup GraphQL endpoint,
 * `create_markdown`, `calendar-events`). Any kit can do the same
 * (`kit-backend.ts`); nothing here knows about a kit's look.
 *
 * The transport is injected: `httpTransport()` posts to the app's service
 * hosts (in the offline demo the demo network answers them from the same
 * handlers the app's requests reach), and tests pass a stand-in. Parsers are
 * exported pure, so they can be tested without a backend.
 */
import { PROPERTY_OPTION_IDS } from '@property/constants';
import { SYSTEM_PROPERTY_IDS } from '@property/identifiers';

/** How a backend is reached: GraphQL and plain JSON requests. */
export type MacroTransport = {
  graphql(query: string, variables: Record<string, unknown>): Promise<unknown>;
  rest(method: 'GET' | 'POST', path: string, body?: unknown): Promise<unknown>;
};

export type MacroTask = {
  id: string;
  name: string;
  done: boolean;
  updatedAt: string;
};

export type MacroNote = { id: string; name: string; updatedAt: string };

export type MacroAgendaItem = {
  id: string;
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
};

export type MacroBackend = {
  listTasks(): Promise<MacroTask[]>;
  setTaskDone(id: string, done: boolean): Promise<void>;
  listNotes(): Promise<MacroNote[]>;
  createNote(name: string, markdown?: string): Promise<string>;
  listAgenda(from: Date, to: Date): Promise<MacroAgendaItem[]>;
};

const SOUP_QUERY = `query WarmthunderSoup($input: SoupInput!) {
  user { soup(input: $input) { items {
    __typename
    ... on GraphqlSoupDocument {
      id name fileType updatedAt deletedAt
      subType { __typename ... on GraphqlTaskSubType { isCompleted } }
    }
  } } }
}`;

const SET_TASK_PROPERTY = `mutation WarmthunderSetTaskProperty($input: SetEntityPropertyInput!) {
  setTaskProperty(input: $input) { effectsComplete }
}`;

const TASK_FILTER = { literal: { subType: 'TASK' } };

function soupInput(documentFilter: unknown, limit: number) {
  return { initial: { limit, filters: { documentFilter } } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The Soup items of a GraphQL answer; throws on GraphQL errors. */
export function soupItems(response: unknown): Record<string, unknown>[] {
  if (!isRecord(response)) throw new Error('No answer from Macro');
  if (Array.isArray(response.errors) && response.errors.length > 0) {
    const first = response.errors[0] as { message?: unknown };
    throw new Error(String(first?.message ?? 'GraphQL error'));
  }
  const data = response.data as
    | { user?: { soup?: { items?: unknown } } }
    | undefined;
  const items = data?.user?.soup?.items;
  return Array.isArray(items) ? items.filter(isRecord) : [];
}

function isTask(item: Record<string, unknown>): boolean {
  return (
    isRecord(item.subType) && item.subType.__typename === 'GraphqlTaskSubType'
  );
}

function byNewest<T extends { updatedAt: string }>(a: T, b: T): number {
  return b.updatedAt.localeCompare(a.updatedAt);
}

/** Tasks from Soup items: open ones first, each group newest first. */
export function parseTasks(items: Record<string, unknown>[]): MacroTask[] {
  return items
    .filter((item) => isTask(item) && !item.deletedAt)
    .map((item) => ({
      id: String(item.id),
      name: String(item.name ?? ''),
      done: Boolean((item.subType as { isCompleted?: unknown }).isCompleted),
      updatedAt: String(item.updatedAt ?? ''),
    }))
    .sort((a, b) => Number(a.done) - Number(b.done) || byNewest(a, b));
}

/** Markdown documents that are not tasks, newest first. */
export function parseNotes(items: Record<string, unknown>[]): MacroNote[] {
  return items
    .filter(
      (item) =>
        item.__typename === 'GraphqlSoupDocument' &&
        item.fileType === 'md' &&
        !isTask(item) &&
        !item.deletedAt
    )
    .map((item) => ({
      id: String(item.id),
      name: String(item.name ?? ''),
      updatedAt: String(item.updatedAt ?? ''),
    }))
    .sort(byNewest);
}

function occurrenceTime(
  time: unknown
): { start: Date; end: Date; allDay: boolean } | undefined {
  if (!isRecord(time)) return undefined;
  if (typeof time.startsAt === 'string' && typeof time.endsAt === 'string')
    return {
      start: new Date(time.startsAt),
      end: new Date(time.endsAt),
      allDay: false,
    };
  if (typeof time.startDate === 'string' && typeof time.endDate === 'string')
    return {
      start: new Date(`${time.startDate}T00:00:00`),
      end: new Date(`${time.endDate}T00:00:00`),
      allDay: true,
    };
  return undefined;
}

/** Occurrences of `GET /calendar-events`, by start. */
export function parseAgenda(response: unknown): MacroAgendaItem[] {
  const items =
    isRecord(response) && Array.isArray(response.items) ? response.items : [];
  const agenda: MacroAgendaItem[] = [];
  for (const item of items) {
    if (!isRecord(item) || !isRecord(item.event)) continue;
    const occurrence = isRecord(item.occurrence) ? item.occurrence : {};
    const time = occurrenceTime(occurrence.time);
    if (!time || Number.isNaN(time.start.getTime())) continue;
    agenda.push({
      id: String(occurrence.id ?? item.event.id ?? agenda.length),
      title: String(item.event.title ?? ''),
      ...time,
    });
  }
  return agenda.sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** The documentId of a `create_markdown` answer. */
export function createdDocumentId(response: unknown): string {
  if (isRecord(response) && typeof response.documentId === 'string')
    return response.documentId;
  throw new Error('Macro did not create the document');
}

export function createMacroBackend(transport: MacroTransport): MacroBackend {
  return {
    async listTasks() {
      const response = await transport.graphql(SOUP_QUERY, {
        input: soupInput(TASK_FILTER, 200),
      });
      return parseTasks(soupItems(response));
    },
    async setTaskDone(id, done) {
      const response = await transport.graphql(SET_TASK_PROPERTY, {
        input: {
          entityId: id,
          entityType: 'DOCUMENT',
          propertyDefinitionId: SYSTEM_PROPERTY_IDS.STATUS,
          value: {
            selectOption: done
              ? PROPERTY_OPTION_IDS.STATUS.COMPLETED
              : PROPERTY_OPTION_IDS.STATUS.NOT_STARTED,
          },
        },
      });
      if (
        isRecord(response) &&
        Array.isArray(response.errors) &&
        response.errors.length
      )
        throw new Error('Macro did not save the task');
    },
    async listNotes() {
      const response = await transport.graphql(SOUP_QUERY, {
        input: soupInput({ not: TASK_FILTER }, 200),
      });
      return parseNotes(soupItems(response));
    },
    async createNote(name, markdown = '') {
      return createdDocumentId(
        await transport.rest('POST', '/documents/create_markdown', {
          documentName: name,
          markdown,
        })
      );
    },
    async listAgenda(from, to) {
      const query = new URLSearchParams({
        start: from.toISOString(),
        end: to.toISOString(),
        limit: '200',
      });
      return parseAgenda(
        await transport.rest('GET', `/calendar-events?${query}`)
      );
    },
  };
}
