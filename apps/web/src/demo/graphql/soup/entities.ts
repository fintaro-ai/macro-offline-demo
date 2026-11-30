import type { DemoGraphqlContext } from '../resolvers';

/**
 * A Soup entity as GraphQL returns it: `__typename`, `id`, `entityType` and
 * every field the app's Soup fragments select (`name`, `ownerId`,
 * `createdAt`, `updatedAt`, `viewedAt`, `deletedAt`, `isFavorited`,
 * `properties`, …). Fields with arguments may be functions
 * `(args, context) => value`; missing fields answer empty defaults.
 */
export type SoupEntity = {
  __typename: string;
  id: string;
  entityType: string;
  [field: string]: unknown;
};

/** The per-type filter keys of `GraphqlEntityFilterAst`. */
export type SoupFilterKey =
  | 'calendarEventFilter'
  | 'documentFilter'
  | 'projectFilter'
  | 'chatFilter'
  | 'emailFilter'
  | 'channelFilter'
  | 'channelThreadFilter'
  | 'callFilter'
  | 'crmCompanyFilter'
  | 'crmContactFilter'
  | 'foreignEntityFilter'
  | 'githubPullRequestFilter'
  | 'agentSessionFilter'
  | 'initiativeFilter'
  | 'databaseRowFilter';

/** Decides one literal (`{ fileType: 'md' }`) for one entity. */
export type SoupLiteralEvaluator = (
  entity: SoupEntity,
  value: unknown,
  context: DemoGraphqlContext
) => boolean;

/** What a Soup page asks for beyond its filters (`list`'s second argument). */
export type SoupListInput = {
  /** `INBOX`, `SENT`, `DRAFTS`, `ALL`, `SPAM`, `TRASH`, …; null outside mail. */
  emailView?: string | null;
};

export type SoupSortMethod =
  | 'VIEWED_AT'
  | 'CREATED_AT'
  | 'UPDATED_AT'
  | 'VIEWED_UPDATED'
  | 'NOTIFIED_AT'
  | 'PROPERTY'
  | 'NAME';

export type SoupEntityMapper = {
  filterKey: SoupFilterKey;
  /**
   * Opt-in types (initiatives, CRM contacts, agent sessions, database rows)
   * are excluded unless their filter is present; others are included when
   * their filter is absent, as on the server.
   */
  optIn?: boolean;
  /**
   * Every entity of this type the viewer can see, trashed ones included.
   * `input` carries what a Soup page asks for beyond its filters: mail
   * lists pick their mailbox (`emailView`), which decides membership and
   * the row each thread shows.
   */
  list(
    context: DemoGraphqlContext,
    input?: SoupListInput
  ): readonly SoupEntity[];
  /** Literals beyond the shared ones (`id`, `owner`, dates, `nameContains`, …). */
  literals?: Record<string, SoupLiteralEvaluator>;
  /** Sort value for a method the shared fields cannot answer (PROPERTY, NOTIFIED_AT). */
  sortValue?(
    entity: SoupEntity,
    method: SoupSortMethod,
    context: DemoGraphqlContext,
    propertyDefinitionId: string | undefined
  ): string | number | null | undefined;
  /** Group keys for PROJECT and PROPERTY grouping. */
  groupKeys?(
    entity: SoupEntity,
    groupBy: { field: string; propertyDefinitionId?: string | null },
    context: DemoGraphqlContext
  ): string[];
  /** The label of a group key (a project's name), else the client resolves it. */
  groupLabel?(
    key: string,
    groupBy: { field: string; propertyDefinitionId?: string | null },
    context: DemoGraphqlContext
  ): string | null | undefined;
  /** Where a group key sorts (a select option's display order), else by key. */
  groupOrder?(
    key: string,
    groupBy: { field: string; propertyDefinitionId?: string | null },
    context: DemoGraphqlContext
  ): number | undefined;
  /**
   * An extra check on the whole filter input, after the per-type expression
   * and `propertiesFilter` passed (e.g. `githubPullRequestFilter`, which
   * narrows foreign entities).
   */
  matches?(
    entity: SoupEntity,
    filters: Readonly<Record<string, unknown>> | null | undefined,
    context: DemoGraphqlContext
  ): boolean;
};

/** A registered mapper with the entity type it was registered for. */
export type RegisteredSoupEntity = SoupEntityMapper & { entityType: string };

const MAPPERS = new Map<string, RegisteredSoupEntity>();

/**
 * Makes a domain's entities visible to `user.soup`, `user.groupSoup`,
 * `user.soupEntity` and the REST Soup endpoints. `entityType` is the
 * `GraphqlSoupEntityType` (`DOCUMENT`, `CHANNEL`, …) the entities carry.
 * A second domain whose entities share a type (tasks are documents) passes
 * its own `owner`: each mapper then lists, filters and groups its own.
 */
export function registerSoupEntity(
  entityType: string,
  mapper: SoupEntityMapper,
  options: { owner?: string } = {}
): void {
  const key = options.owner ? `${entityType}#${options.owner}` : entityType;
  if (MAPPERS.has(key)) {
    throw new Error(`[demo] Soup entity ${key} is registered twice`);
  }
  MAPPERS.set(key, { ...mapper, entityType });
}

export function soupEntityMappers(): RegisteredSoupEntity[] {
  return [...MAPPERS.values()];
}

/**
 * The type's mapper. When several domains share the type, a view whose
 * `list` returns every domain's entities (the rest is the first mapper's).
 */
export function soupEntityMapper(
  entityType: string
): RegisteredSoupEntity | undefined {
  const all = soupEntityMappersOf(entityType);
  const primary = MAPPERS.get(entityType) ?? all[0];
  if (!primary || all.length < 2) return primary;
  return {
    ...primary,
    list: (context) => all.flatMap((mapper) => mapper.list(context)),
  };
}

/** Every mapper registered for an entity type. */
export function soupEntityMappersOf(
  entityType: string
): RegisteredSoupEntity[] {
  return [...MAPPERS.values()].filter(
    (mapper) => mapper.entityType === entityType
  );
}
