/**
 * The search service on DSS: `POST /search` (Cmd+K, the Search page, mail and
 * calendar search, CRM company search) and `POST /search/channel` (the find
 * bar inside a channel).
 */
import { teamOf } from '../../auth/model';
import type { DemoCtx } from '../../../runtime/router';
import type { CorpusKind } from '../shared/corpus';
import { domainRoutes, sharedRoutes } from '../shared/routes';
import { viewerIdOf } from '../shared/tables';
import {
  type MatchType,
  NIL_UUID,
  type SearchOn,
  type SearchOptions,
  search,
} from './engine';
import { toSearchItem } from './items';

type Filters = Record<string, Record<string, unknown> | undefined>;

type SearchBody = {
  query?: string;
  terms?: string[];
  match_type?: MatchType;
  search_on?: SearchOn;
  filters?: Filters & { favorites_only?: boolean };
  include_crm?: boolean;
  collapse?: boolean;
};

const GROUP_KINDS: Record<string, CorpusKind[]> = {
  document_filters: ['document', 'task'],
  email_filters: ['email'],
  channel_filters: ['channel', 'channelMessage'],
  chat_filters: ['chat'],
  project_filters: ['project'],
  call_filters: ['call'],
  calendar_event_filters: ['calendarEvent'],
  agent_session_filters: ['agentSession'],
  crm_company_filters: ['company'],
  initiative_filters: ['initiative'],
};

function isNil(value: unknown): boolean {
  return Array.isArray(value) && value.length > 0 && value.every((item) => item === NIL_UUID);
}

function ids(value: unknown): string[] | undefined {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
    ? (value as string[])
    : undefined;
}

/** The kinds a request searches and the narrowing filters it carries. */
export function optionsFromRequest(body: SearchBody): SearchOptions {
  const filters = body.filters ?? {};
  const kinds = new Set<CorpusKind>([
    'document',
    'task',
    'email',
    'channel',
    'channelMessage',
    'project',
    'call',
    'calendarEvent',
    'agentSession',
    'chat',
  ]);
  if (body.include_crm) kinds.add('company');
  const idsByKind: SearchOptions['idsByKind'] = {};

  for (const [group, groupKinds] of Object.entries(GROUP_KINDS)) {
    const value = filters[group];
    if (!value || typeof value !== 'object') continue;
    for (const [field, raw] of Object.entries(value)) {
      if (!field.endsWith('_ids')) continue;
      if (isNil(raw)) {
        // `channel_ids: [NIL]` shuts channels; `sender_ids` etc. only narrow.
        if (['document_ids', 'email_thread_ids', 'thread_ids', 'channel_ids', 'chat_ids', 'project_ids', 'call_ids', 'calendar_event_ids', 'event_ids', 'agent_session_ids', 'session_ids', 'company_ids', 'initiative_ids', 'link_ids'].includes(field)) {
          for (const kind of groupKinds) kinds.delete(kind);
        }
        continue;
      }
      const list = ids(raw);
      if (list?.length && ['document_ids', 'email_thread_ids', 'channel_ids', 'chat_ids', 'project_ids', 'call_ids', 'agent_session_ids'].includes(field)) {
        for (const kind of groupKinds) idsByKind[kind] = list;
      }
    }
  }

  const documentFilters = filters.document_filters ?? {};
  return {
    query: body.query ?? (body.terms ?? []).join(' '),
    kinds: [...kinds],
    matchType: body.match_type ?? 'partial',
    searchOn: body.search_on ?? 'name_content',
    idsByKind,
    owners: ids(documentFilters.owners),
    projectIds: ids(documentFilters.project_ids)?.filter((id) => id !== NIL_UUID),
    fileTypes: ids(documentFilters.file_types),
    subTypes: ids(documentFilters.sub_types),
  };
}

function teamIdOf(ctx: DemoCtx): string | undefined {
  try {
    return teamOf(ctx.store, viewerIdOf(ctx))?.id;
  } catch {
    return undefined;
  }
}

async function answerSearch(ctx: DemoCtx) {
  const body = (await ctx.json<SearchBody>()) ?? {};
  const pageSize = Math.max(1, Math.min(100, Number(ctx.query.get('page_size') ?? 20) || 20));
  const offset = Math.max(0, Number(ctx.query.get('cursor') ?? 0) || 0);
  const options = optionsFromRequest(body);
  if (!options.query.trim()) return { results: [], next_cursor: null };
  const hits = search(ctx.store, viewerIdOf(ctx), options);
  const teamId = teamIdOf(ctx);
  const page = hits.slice(offset, offset + pageSize);
  const results = page.flatMap((hit) => {
    const item = toSearchItem(hit, teamId);
    return item ? [item] : [];
  });
  const next = offset + pageSize < hits.length ? String(offset + pageSize) : null;
  return { results, next_cursor: next };
}

domainRoutes('dss', (r) => {
  r.post('/search', answerSearch);
});

// The channel find bar: messages of one channel, newest first.
sharedRoutes('dss', (r) => {
  r.post('/search/channel', async (ctx) => {
    const body = (await ctx.json<SearchBody & { channel_id?: string; channel_ids?: string[] }>()) ?? {};
    const channelIds =
      body.channel_ids ??
      (body.channel_id ? [body.channel_id] : ids(body.filters?.channel_filters?.channel_ids));
    const hits = search(ctx.store, viewerIdOf(ctx), {
      query: body.query ?? '',
      kinds: ['channelMessage'],
      matchType: body.match_type ?? 'partial',
    }).filter((hit) => !channelIds?.length || channelIds.includes(String(hit.entry.entity.channelId ?? '')));
    const pageSize = Number(ctx.query.get('page_size') ?? 20) || 20;
    const offset = Number(ctx.query.get('cursor') ?? 0) || 0;
    const teamId = teamIdOf(ctx);
    return {
      results: hits
        .slice(offset, offset + pageSize)
        .flatMap((hit) => toSearchItem(hit, teamId) ?? []),
      total_count: hits.length,
      next_cursor: offset + pageSize < hits.length ? String(offset + pageSize) : null,
    };
  });
});
