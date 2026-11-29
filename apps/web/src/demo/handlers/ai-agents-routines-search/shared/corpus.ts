/**
 * Everything the workspace holds, as one searchable corpus: the entities each
 * domain makes visible to Soup (`registerSoupEntity`), with the text the
 * store keeps for them (document bodies, message texts, descriptions).
 *
 * Domains register their entities independently of this one, so the corpus
 * reads them through the Soup registry and finds their text generically: a
 * store row whose id is the entity's id, or which points at it
 * (`documentId`, `threadId`, `channelId`, …), contributes its readable
 * strings. The index is rebuilt after the store changes.
 */
import type { DemoGraphqlContext } from '../../../graphql/resolvers';
import {
  type SoupEntity,
  soupEntityMappers,
} from '../../../graphql/soup/entities';
import type { DemoStore } from '../../../store/store';
import { TABLES } from './tables';

export type CorpusKind =
  | 'document'
  | 'task'
  | 'email'
  | 'channel'
  | 'channelMessage'
  | 'project'
  | 'initiative'
  | 'call'
  | 'company'
  | 'contact'
  | 'calendarEvent'
  | 'agentSession'
  | 'chat';

export type CorpusEntry = {
  kind: CorpusKind;
  /** The Soup entity type (`DOCUMENT`, `EMAIL_THREAD`, …). */
  entityType: string;
  id: string;
  name: string;
  /** Searchable body text, without the name. */
  text: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  viewedAt?: string | null;
  fileType?: string | null;
  subType?: string | null;
  projectId?: string | null;
  entity: SoupEntity;
};

const LINK_FIELDS = [
  'documentId',
  'document_id',
  'docId',
  'threadId',
  'thread_id',
  'entityId',
  'entity_id',
  'channelId',
  'channel_id',
  'parentId',
  'parent_id',
  'companyId',
  'company_id',
  'eventId',
  'event_id',
  'callId',
  'call_id',
  'messageThreadId',
];

const SKIPPED_KEYS = new Set([
  'id',
  'avatarUrl',
  'avatar_url',
  'photoUrl',
  'pictureUrl',
  'url',
  'href',
  'src',
  'icon',
  'color',
  'mimeType',
  'contentType',
  'etag',
  'hash',
  'snapshot',
  'loro',
  'bytes',
  'data',
]);

const UUID_LIKE = /^[0-9a-f]{8}-[0-9a-f]{4}-/i;
const ISO_LIKE = /^\d{4}-\d{2}-\d{2}(T|$)/;

function readable(value: string): boolean {
  if (value.length < 2) return false;
  if (UUID_LIKE.test(value) || ISO_LIKE.test(value)) return false;
  if (value.startsWith('data:') || value.startsWith('blob:')) return false;
  if (/^https?:\/\//.test(value) && !value.includes(' ')) return false;
  if (value.startsWith('macro|') || value.startsWith('bot|')) return false;
  // Long runs without a space are encoded payloads (base64, snapshots).
  if (value.length > 80 && !/\s/.test(value.slice(0, 200))) return false;
  return /\p{L}/u.test(value);
}

/** Readable strings in a row, depth-limited, at most `budget` characters. */
function collectText(value: unknown, out: string[], depth: number, budget: { left: number }): void {
  if (budget.left <= 0 || depth > 8) return;
  if (typeof value === 'string') {
    if (readable(value)) {
      const piece = value.length > budget.left ? value.slice(0, budget.left) : value;
      out.push(piece);
      budget.left -= piece.length;
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectText(item, out, depth + 1, budget);
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (SKIPPED_KEYS.has(key)) continue;
      collectText(item, out, depth + 1, budget);
    }
  }
}

const OWN_TABLES = new Set<string>(Object.values(TABLES));

type TextIndex = Map<string, string[]>;

function buildTextIndex(store: DemoStore): TextIndex {
  const index: TextIndex = new Map();
  const add = (key: string, text: string) => {
    if (!text) return;
    const list = index.get(key) ?? [];
    if (list.length < 400) list.push(text);
    index.set(key, list);
  };
  for (const [table, rows] of Object.entries(store.world.tables)) {
    if (OWN_TABLES.has(table)) continue;
    for (const row of Object.values(rows)) {
      if (!row || typeof row !== 'object') continue;
      const record = row as Record<string, unknown>;
      const pieces: string[] = [];
      collectText(record, pieces, 0, { left: 6000 });
      const text = pieces.join(' \n');
      if (!text) continue;
      if (typeof record.id === 'string') add(record.id, text);
      for (const field of LINK_FIELDS) {
        const link = record[field];
        if (typeof link === 'string' && link !== record.id) add(link, text);
      }
    }
  }
  return index;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function kindOf(entity: SoupEntity): CorpusKind | undefined {
  switch (entity.entityType) {
    case 'DOCUMENT':
      return entity.subType === 'TASK' || entity.subType === 'task'
        ? 'task'
        : 'document';
    case 'EMAIL_THREAD':
      return 'email';
    case 'CHANNEL':
      return 'channel';
    case 'CHANNEL_MESSAGE':
      return 'channelMessage';
    case 'PROJECT':
      return 'project';
    case 'INITIATIVE':
      return 'initiative';
    case 'CALL':
      return 'call';
    case 'CRM_COMPANY':
      return 'company';
    case 'CRM_CONTACT':
      return 'contact';
    case 'CALENDAR_EVENT':
      return 'calendarEvent';
    case 'AGENT_SESSION':
      return 'agentSession';
    case 'CHAT':
      return 'chat';
    default:
      return undefined;
  }
}

function nameOf(entity: SoupEntity): string {
  return (
    str(entity.displayName) ||
    str(entity.name) ||
    str(entity.title) ||
    str(entity.subject) ||
    str(entity.customName) ||
    str(entity.content).slice(0, 80)
  );
}

function ownText(entity: SoupEntity): string {
  const parts = [
    entity.snippet,
    entity.description,
    entity.summary,
    entity.content,
    entity.location,
    entity.senderName,
    entity.senderEmail,
    entity.parentCompanyName,
    entity.emailAddress,
    entity.channelName,
  ];
  if (Array.isArray(entity.domains)) parts.push(entity.domains.join(' '));
  if (Array.isArray(entity.senders)) {
    for (const sender of entity.senders as Record<string, unknown>[]) {
      parts.push(sender?.name, sender?.email);
    }
  }
  return parts.filter((part): part is string => typeof part === 'string' && part.length > 0).join(' \n');
}

let cache:
  | { store: DemoStore; viewerId: string; dirty: boolean; entries: CorpusEntry[] }
  | undefined;
const watched = new WeakSet<DemoStore>();

function graphqlContext(store: DemoStore, viewerId: string): DemoGraphqlContext {
  return {
    store,
    viewerId,
    locale: store.locale,
    now: new Date(),
    operationName: 'DemoCorpus',
  };
}

/** Every visible entity with its text, newest first. */
export function corpus(store: DemoStore, viewerId: string): CorpusEntry[] {
  if (!watched.has(store)) {
    watched.add(store);
    store.on(() => {
      if (cache) cache.dirty = true;
    });
  }
  if (cache && cache.store === store && cache.viewerId === viewerId && !cache.dirty) {
    return cache.entries;
  }
  const context = graphqlContext(store, viewerId);
  const texts = buildTextIndex(store);
  const entries: CorpusEntry[] = [];
  const seen = new Set<string>();
  for (const mapper of soupEntityMappers()) {
    let listed: readonly SoupEntity[] = [];
    try {
      listed = mapper.list(context);
    } catch (error) {
      console.warn('[demo] corpus: listing', mapper.entityType, 'failed', error);
      continue;
    }
    for (const entity of listed) {
      if (entity.deletedAt || seen.has(`${entity.entityType}:${entity.id}`)) continue;
      const kind = kindOf(entity);
      if (!kind) continue;
      seen.add(`${entity.entityType}:${entity.id}`);
      const name = nameOf(entity);
      const linked = texts.get(entity.id)?.join(' \n') ?? '';
      entries.push({
        kind,
        entityType: entity.entityType,
        id: entity.id,
        name,
        text: [ownText(entity), linked].filter(Boolean).join(' \n').slice(0, 20_000),
        ownerId: str(entity.ownerId) || str(entity.createdBy) || str(entity.senderId),
        createdAt: str(entity.createdAt) || str(entity.startedAt) || str(entity.sortTs),
        updatedAt:
          str(entity.updatedAt) || str(entity.sortTs) || str(entity.createdAt) || str(entity.startedAt),
        viewedAt: typeof entity.viewedAt === 'string' ? entity.viewedAt : null,
        fileType: typeof entity.fileType === 'string' ? entity.fileType : null,
        subType: typeof entity.subType === 'string' ? entity.subType : null,
        projectId: typeof entity.projectId === 'string' ? entity.projectId : null,
        entity,
      });
    }
  }
  entries.sort((a, b) => Date.parse(b.updatedAt || '0') - Date.parse(a.updatedAt || '0'));
  cache = { store, viewerId, dirty: false, entries };
  return entries;
}

/** Lowercased, umlauts and accents folded: `Gespräch` → `gespraech`. */
export function fold(value: string): string {
  return value
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

/** The first entry whose name contains every fragment (folded). */
export function findByName(
  entries: readonly CorpusEntry[],
  fragments: readonly string[],
  kinds?: readonly CorpusKind[]
): CorpusEntry | undefined {
  const wanted = fragments.map(fold);
  return entries.find(
    (entry) =>
      (!kinds || kinds.includes(entry.kind)) &&
      wanted.every((fragment) => fold(entry.name).includes(fragment))
  );
}
