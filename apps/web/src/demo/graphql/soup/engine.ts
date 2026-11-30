import { match } from 'ts-pattern';
import type { DemoGraphqlContext } from '../resolvers';
import {
  type SoupEntity,
  type SoupEntityMapper,
  type SoupSortMethod,
  soupEntityMapper,
  soupEntityMappers,
  soupEntityMappersOf,
} from './entities';
import { type EntityFilters, entityName, matchesFilters } from './filter';

export type SoupInitialInput = {
  limit?: number | null;
  expand?: boolean | null;
  sortMethod?: SoupSortMethod | null;
  sortPropertyDefinitionId?: string | null;
  emailView?: string | null;
  filters?: EntityFilters | null;
  sortDirection?: 'ASC' | 'DESC' | null;
  channelReads?: unknown;
};

export type SoupInput = {
  initial?: SoupInitialInput | null;
  continuation?: {
    cursor: string;
    expand?: boolean | null;
    emailView?: string | null;
    sortDirection?: 'ASC' | 'DESC' | null;
  } | null;
};

export type GroupedSoupInput = {
  initial?: (Omit<SoupInitialInput, 'emailView'> & { groupBy: GroupBy }) | null;
  continuation?: { groupBy: GroupBy; groupKey: string; cursor: string } | null;
};

type GroupBy = {
  field: 'DATE' | 'ENTITY_TYPE' | 'PROJECT' | 'PROPERTY';
  propertyDefinitionId?: string | null;
};

type Cursor = { input: SoupInitialInput; offset: number };

/** The mapper each selected entity came from (types may have several). */
const MAPPER_OF = new WeakMap<SoupEntity, SoupEntityMapper>();

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 500;

/** The app's entity-type group keys (`lib/queries/soup/grouped/api.ts`). */
const ENTITY_TYPE_GROUP_KEYS: Record<string, string> = {
  DOCUMENT: 'document',
  EMAIL_THREAD: 'email',
  CHANNEL: 'channel',
  CHANNEL_MESSAGE: 'channel',
  CHAT: 'chat',
  PROJECT: 'project',
  CALL: 'call',
};

/** `DATE_GROUP_BUCKETS` keys, in display order. */
const DATE_BUCKETS = [
  'today',
  'yesterday',
  'this_week',
  'last_week',
  'this_month',
  'last_month',
  'older',
] as const;

/** The empty group key (`NOT_SET_GROUP_KEY`): "No project", "Not set". */
const NOT_SET_GROUP_KEY = '';

export function encodeCursor(cursor: Cursor | Record<string, unknown>): string {
  const bytes = new TextEncoder().encode(JSON.stringify(cursor));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function decodeCursor<T>(cursor: string): T | undefined {
  try {
    const binary = atob(cursor);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch {
    return undefined;
  }
}

function timeValue(entity: SoupEntity, field: string): number | null {
  const direct = entity[field];
  const metadata = entity.metadata;
  const value =
    direct ??
    (typeof metadata === 'object' && metadata !== null
      ? (metadata as Record<string, unknown>)[field]
      : undefined);
  if (typeof value !== 'string') return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

function sortValue(
  entity: SoupEntity,
  mapper: SoupEntityMapper | undefined,
  method: SoupSortMethod,
  context: DemoGraphqlContext,
  propertyDefinitionId: string | undefined
): string | number | null {
  const custom = mapper?.sortValue?.(
    entity,
    method,
    context,
    propertyDefinitionId
  );
  if (custom !== undefined) return custom;

  return match(method)
    .with('VIEWED_AT', () => timeValue(entity, 'viewedAt'))
    .with('CREATED_AT', () => timeValue(entity, 'createdAt'))
    .with('VIEWED_UPDATED', () => {
      const viewed = timeValue(entity, 'viewedAt') ?? 0;
      const updated = timeValue(entity, 'updatedAt') ?? 0;
      return Math.max(viewed, updated) || null;
    })
    .with('NAME', () => entityName(entity).toLocaleLowerCase())
    .with('NOTIFIED_AT', 'PROPERTY', 'UPDATED_AT', () =>
      timeValue(entity, 'updatedAt')
    )
    .exhaustive();
}

function compareValues(
  a: string | number | null,
  b: string | number | null,
  direction: 'ASC' | 'DESC'
): number {
  // Missing values sort last in either direction.
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  const order =
    typeof a === 'string' && typeof b === 'string'
      ? a.localeCompare(b)
      : Number(a) - Number(b);
  return direction === 'ASC' ? order : -order;
}

function candidates(context: DemoGraphqlContext, input?: SoupInitialInput) {
  const restriction = context.soupRestriction;
  return soupEntityMappers().flatMap((mapper) => {
    if (restriction && mapper.entityType !== restriction.entityType) return [];
    return mapper
      .list(context, { emailView: input?.emailView ?? null })
      .filter((entity) => !restriction || restriction.ids.has(entity.id))
      .map((entity) => ({ entity, mapper }));
  });
}

/** Every entity the input selects, sorted, before paging. */
export function selectSoupEntities(
  input: SoupInitialInput,
  context: DemoGraphqlContext
): SoupEntity[] {
  const method = input.sortMethod ?? 'UPDATED_AT';
  const direction = input.sortDirection ?? (method === 'NAME' ? 'ASC' : 'DESC');
  const propertyDefinitionId = input.sortPropertyDefinitionId ?? undefined;

  // A REST single-entity read names its entities; filters do not apply.
  const selected = candidates(context, input).filter(
    ({ entity, mapper }) =>
      context.soupRestriction !== undefined ||
      matchesFilters(entity, mapper, input.filters, context)
  );

  return selected
    .map(({ entity, mapper }) => {
      MAPPER_OF.set(entity, mapper);
      return {
        entity,
        value: sortValue(entity, mapper, method, context, propertyDefinitionId),
      };
    })
    .sort(
      (a, b) =>
        compareValues(a.value, b.value, direction) ||
        a.entity.id.localeCompare(b.entity.id)
    )
    .map(({ entity }) => entity);
}

function pageLimit(limit: number | null | undefined): number {
  return Math.min(Math.max(limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
}

/** `user.soup(input)`: one page and an opaque cursor for the next. */
export function runSoup(
  input: SoupInput,
  context: DemoGraphqlContext
): { items: SoupEntity[]; nextCursor: string | null } {
  let initial: SoupInitialInput;
  let offset = 0;

  if (input.continuation) {
    const cursor = decodeCursor<Cursor>(input.continuation.cursor);
    if (!cursor) return { items: [], nextCursor: null };
    initial = {
      ...cursor.input,
      emailView: input.continuation.emailView ?? cursor.input.emailView,
      sortDirection:
        input.continuation.sortDirection ?? cursor.input.sortDirection,
    };
    offset = cursor.offset;
  } else {
    initial = input.initial ?? {};
  }

  const all = selectSoupEntities(initial, context);
  const limit = pageLimit(initial.limit);
  const items = all.slice(offset, offset + limit);
  const next = offset + limit;
  return {
    items,
    nextCursor:
      next < all.length ? encodeCursor({ input: initial, offset: next }) : null,
  };
}

function dateBucket(time: number | null, now: Date): string {
  if (time === null) return 'older';
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const day = 24 * 60 * 60 * 1000;
  const today = startOfDay.getTime();
  // Weeks start on Monday, as in the DACH calendar.
  const weekday = (startOfDay.getDay() + 6) % 7;
  const thisWeek = today - weekday * day;
  const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const lastMonth = new Date(
    now.getFullYear(),
    now.getMonth() - 1,
    1
  ).getTime();

  if (time >= today) return 'today';
  if (time >= today - day) return 'yesterday';
  if (time >= thisWeek) return 'this_week';
  if (time >= thisWeek - 7 * day) return 'last_week';
  if (time >= thisMonth) return 'this_month';
  if (time >= lastMonth) return 'last_month';
  return 'older';
}

/** The timestamp DATE grouping buckets by, following the sort. */
function dateField(method: SoupSortMethod): string {
  if (method === 'CREATED_AT') return 'createdAt';
  if (method === 'VIEWED_AT') return 'viewedAt';
  return 'updatedAt';
}

function groupKeysOf(
  entity: SoupEntity,
  groupBy: GroupBy,
  context: DemoGraphqlContext,
  method: SoupSortMethod
): string[] {
  const mapper = MAPPER_OF.get(entity) ?? soupEntityMapper(entity.entityType);
  if (groupBy.field === 'ENTITY_TYPE') {
    return [
      ENTITY_TYPE_GROUP_KEYS[entity.entityType] ??
        entity.entityType.toLowerCase(),
    ];
  }
  if (groupBy.field === 'DATE') {
    return [dateBucket(timeValue(entity, dateField(method)), context.now)];
  }
  const keys = mapper?.groupKeys?.(entity, groupBy, context);
  return keys?.length ? keys : [NOT_SET_GROUP_KEY];
}

type Bin = {
  key: string;
  label: string | null;
  totalCount: number;
  displayOrder: number | null;
  nextCursor: string | null;
  items: SoupEntity[];
};

/** `user.groupSoup(input)`: bins of the selected entities, paged per bin. */
export function runGroupedSoup(
  input: GroupedSoupInput,
  context: DemoGraphqlContext
): { bins: Bin[] } {
  if (input.continuation) {
    const cursor = decodeCursor<Cursor & { groupKey: string }>(
      input.continuation.cursor
    );
    if (!cursor) return { bins: [] };
    return {
      bins: groupedBins(cursor.input, input.continuation.groupBy, context, {
        groupKey: input.continuation.groupKey,
        offset: cursor.offset,
      }),
    };
  }
  if (!input.initial) return { bins: [] };
  const { groupBy, ...initial } = input.initial;
  return { bins: groupedBins(initial, groupBy, context) };
}

function groupedBins(
  initial: SoupInitialInput,
  groupBy: GroupBy,
  context: DemoGraphqlContext,
  only?: { groupKey: string; offset: number }
): Bin[] {
  const method = initial.sortMethod ?? 'UPDATED_AT';
  const groups = new Map<string, SoupEntity[]>();
  const labels = new Map<string, string | null>();
  const orders = new Map<string, number>();
  for (const entity of selectSoupEntities(initial, context)) {
    for (const key of groupKeysOf(entity, groupBy, context, method)) {
      const members = groups.get(key) ?? [];
      members.push(entity);
      groups.set(key, members);
      if (!labels.get(key)) {
        const mapper = MAPPER_OF.get(entity);
        labels.set(key, mapper?.groupLabel?.(key, groupBy, context) ?? null);
        const order = mapper?.groupOrder?.(key, groupBy, context);
        if (order !== undefined) orders.set(key, order);
      }
    }
  }

  const limit = pageLimit(initial.limit);
  const keys = [...groups.keys()].sort((a, b) => {
    if (groupBy.field === 'DATE') {
      return (
        DATE_BUCKETS.indexOf(a as (typeof DATE_BUCKETS)[number]) -
        DATE_BUCKETS.indexOf(b as (typeof DATE_BUCKETS)[number])
      );
    }
    if (a === NOT_SET_GROUP_KEY) return 1;
    if (b === NOT_SET_GROUP_KEY) return -1;
    const orderA = orders.get(a);
    const orderB = orders.get(b);
    if (orderA !== undefined && orderB !== undefined && orderA !== orderB) {
      return orderA - orderB;
    }
    return a.localeCompare(b);
  });

  return keys
    .filter((key) => !only || key === only.groupKey)
    .map((key, displayOrder) => {
      const members = groups.get(key) ?? [];
      const offset = only?.offset ?? 0;
      const next = offset + limit;
      return {
        key,
        label: labels.get(key) ?? null,
        totalCount: members.length,
        displayOrder,
        nextCursor:
          next < members.length
            ? encodeCursor({ input: initial, offset: next, groupKey: key })
            : null,
        items: members.slice(offset, next),
      };
    });
}

/** `user.soupEntity(input)`: one entity by type and id, or null. */
export function findSoupEntity(
  input: { entityType: string; entityId: string },
  context: DemoGraphqlContext
): SoupEntity | null {
  for (const mapper of soupEntityMappersOf(input.entityType)) {
    const found = mapper
      .list(context)
      .find((entity) => entity.id === input.entityId);
    if (found) return found;
  }
  return null;
}
