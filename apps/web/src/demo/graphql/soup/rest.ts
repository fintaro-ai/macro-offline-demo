/**
 * The REST Soup endpoints (`POST /dss/items/soup`, `/items/soup/ast`,
 * `/items/soup/ast/grouped`), answered from the same entities as GraphQL
 * Soup. A request is translated with the app's own `makeGraphqlSoupInput`,
 * run through the executor with the app's `Soup` / `GroupSoup` documents, and
 * mapped back with the app's `mapGraphqlSoupPage`, so both paths agree.
 * The app modules load on the first request; the app has loaded them by then.
 */
import type {
  GroupByField,
  PropertyEntityType,
} from '@queries/soup/grouped/types';
import type { SoupAstBody, SoupParams } from '@queries/soup/items';
import type { ApiGroupByField } from '@service-storage/generated/schemas/apiGroupByField';
import { json, status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import type { SoupSortMethod } from './entities';

type SoupAstRequest = SoupAstBody & SoupParams;

/**
 * Sorts GraphQL Soup has no value for: Home's own-touch feed and frecency
 * read as "recently viewed or changed".
 */
const REST_ONLY_SORTS: Record<string, SoupSortMethod> = {
  touched_by_me: 'VIEWED_UPDATED',
  frecency: 'VIEWED_UPDATED',
  notified_at: 'NOTIFIED_AT',
};

/** Legacy single-entity filters (`buildSingleEntityFilter`) → entity type and id key. */
const LEGACY_ID_FILTERS: Record<
  string,
  { entityType: string; idsKey: string }
> = {
  document_filters: { entityType: 'DOCUMENT', idsKey: 'document_ids' },
  chat_filters: { entityType: 'CHAT', idsKey: 'chat_ids' },
  channel_filters: { entityType: 'CHANNEL', idsKey: 'channel_ids' },
  project_filters: { entityType: 'PROJECT', idsKey: 'project_ids' },
  email_filters: { entityType: 'EMAIL_THREAD', idsKey: 'email_thread_ids' },
  call_filters: { entityType: 'CALL', idsKey: 'call_ids' },
  crm_company_filters: { entityType: 'CRM_COMPANY', idsKey: 'company_ids' },
  foreign_entity_filters: { entityType: 'FOREIGN_ENTITY', idsKey: 'ids' },
  channel_thread_filters: {
    entityType: 'CHANNEL_MESSAGE',
    idsKey: 'thread_ids',
  },
  calendar_event_filters: {
    entityType: 'CALENDAR_EVENT',
    idsKey: 'calendar_event_ids',
  },
  initiative_filters: { entityType: 'INITIATIVE', idsKey: 'initiative_ids' },
  agent_session_filters: { entityType: 'AGENT_SESSION', idsKey: 'ids' },
};

async function appModules() {
  const [documents, soup, ast, executor] = await Promise.all([
    import('@service-storage/graphql/generated/graphql'),
    import('@service-storage/graphql-soup'),
    import('@queries/soup/graphql/ast'),
    import('../executor'),
  ]);
  return { documents, soup, ast, executor };
}

function splitParams(request: SoupAstRequest): {
  params: SoupParams;
  body: SoupAstBody;
} {
  const {
    limit,
    expand,
    sort_method,
    sort_direction,
    sort_property_definition_id,
    ...body
  } = request;
  return {
    params: {
      limit,
      expand,
      sort_method,
      sort_direction,
      sort_property_definition_id,
    },
    body,
  };
}

/** `POST /items/soup/ast?cursor=`: one flat page. */
async function astPage(ctx: DemoCtx): Promise<Response> {
  const { documents, soup, ast, executor } = await appModules();
  const { params, body: requested } = splitParams(
    (await ctx.json<SoupAstRequest>()) ?? {}
  );
  // CRM-scoped email (`eca`/`ecd`) has no GraphQL input: the context carries it.
  const { eca, ecd, ...body } = requested;
  const override = params.sort_method
    ? REST_ONLY_SORTS[params.sort_method]
    : undefined;

  const input = ast.makeGraphqlSoupInput({
    params: override ? { ...params, sort_method: undefined } : params,
    body,
    cursor: ctx.query.get('cursor'),
  });
  if (override && input.initial) input.initial.sortMethod = override;

  const result = await executor.executeDemoDocument({
    document: documents.SoupDocument,
    operationName: 'Soup',
    variables: { input },
    ...(eca || ecd
      ? { context: { soupEmailScope: { addresses: eca, domains: ecd } } }
      : {}),
  });
  if (!result.data)
    return status(500, { error: 'demo_soup_failed', errors: result.errors });
  return json(soup.mapGraphqlSoupPage(result.data));
}

function legacyIds(
  request: Record<string, unknown>
): { entityType: string; ids: string[] } | undefined {
  for (const [key, { entityType, idsKey }] of Object.entries(
    LEGACY_ID_FILTERS
  )) {
    const filter = request[key];
    if (typeof filter !== 'object' || filter === null || !(idsKey in filter))
      continue;
    const ids: unknown = (filter as Record<string, unknown>)[idsKey];
    if (Array.isArray(ids)) return { entityType, ids: ids.map(String) };
  }
  return undefined;
}

/** `POST /items/soup`: the legacy single-entity read after a create or a notification. */
async function legacyPage(ctx: DemoCtx): Promise<Response> {
  const { documents, soup, executor } = await appModules();
  const selected = legacyIds((await ctx.json<Record<string, unknown>>()) ?? {});
  if (!selected) return json({ items: [], next_cursor: null });

  const result = await executor.executeDemoDocument({
    document: documents.SoupDocument,
    operationName: 'Soup',
    variables: {
      input: {
        initial: { limit: Math.max(1, selected.ids.length), expand: true },
      },
    },
    context: {
      soupRestriction: {
        entityType: selected.entityType,
        ids: new Set(selected.ids),
      },
    },
  });
  if (!result.data)
    return status(500, { error: 'demo_soup_failed', errors: result.errors });
  return json(soup.mapGraphqlSoupPage(result.data));
}

const PROPERTY_ENTITY_TYPES: readonly PropertyEntityType[] = [
  'CHANNEL',
  'CHAT',
  'COMPANY',
  'DOCUMENT',
  'PROJECT',
  'TASK',
  'THREAD',
  'USER',
];

function propertyEntityType(value: string | null | undefined): PropertyEntityType | undefined {
  return PROPERTY_ENTITY_TYPES.find((type) => type === value);
}

function parseGroupBy(field: ApiGroupByField | undefined): GroupByField {
  if (field === 'date' || field === 'project' || field === 'entity_type')
    return { type: field };
  if (field && typeof field === 'object') {
    return {
      type: 'property',
      propertyDefinitionId: field.property.property_definition_id,
      entityType: propertyEntityType(field.property.entity_type),
    };
  }
  return { type: 'entity_type' };
}

type GroupedRequest = SoupAstRequest & {
  mode?: 'initial' | 'group_page';
  group_by?: ApiGroupByField;
  group_key?: string;
  per_group_limit?: number | null;
};

/** `POST /items/soup/ast/grouped`: the initial bins, or one bin's next page. */
async function groupedPage(ctx: DemoCtx): Promise<Response> {
  const { documents, soup, ast, executor } = await appModules();
  const { mode, group_by, group_key, per_group_limit, ...rest } =
    (await ctx.json<GroupedRequest>()) ?? {};
  const { params, body } = splitParams(rest);
  const input = ast.makeGraphqlGroupedSoupInput({
    params: { ...params, limit: per_group_limit ?? params.limit },
    body,
    groupBy: parseGroupBy(group_by),
  });

  const cursor = ctx.query.get('cursor');
  const continuation =
    mode === 'group_page' && cursor && group_key !== undefined && input.initial
      ? {
          continuation: {
            groupBy: input.initial.groupBy,
            groupKey: group_key,
            cursor,
          },
        }
      : undefined;

  const result = await executor.executeDemoDocument({
    document: documents.GroupSoupDocument,
    operationName: 'GroupSoup',
    variables: { input: continuation ?? input },
  });
  if (!result.data)
    return status(500, { error: 'demo_soup_failed', errors: result.errors });

  const page = soup.mapGraphqlGroupedSoupPage(result.data);
  const groups = page.groups.map((group, index) => ({
    key: group.key,
    label: group.key,
    display_order: index,
    total_count: group.totalCount,
    item_ids: group.itemIds,
    next_cursor: group.nextCursor,
  }));
  if (mode === 'group_page') {
    return json({
      group: groups.find((group) => group.key === group_key) ?? groups[0],
      items: page.items,
    });
  }
  return json({ groups, items: page.items });
}

defineRoutes(
  'dss',
  (r) => {
    r.post('/items/soup', legacyPage);
    r.post('/items/soup/ast', astPage);
    r.post('/items/soup/ast/grouped', groupedPage);
  },
  'soup-rest'
);
