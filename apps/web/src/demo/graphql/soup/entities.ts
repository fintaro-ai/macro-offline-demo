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
  /** Every entity of this type the viewer can see, trashed ones included. */
  list(context: DemoGraphqlContext): readonly SoupEntity[];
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
};

/** A registered mapper with the entity type it was registered for. */
export type RegisteredSoupEntity = SoupEntityMapper & { entityType: string };

const MAPPERS = new Map<string, RegisteredSoupEntity>();

/**
 * Makes a domain's entities visible to `user.soup`, `user.groupSoup`,
 * `user.soupEntity` and the REST Soup endpoints. `entityType` is the
 * `GraphqlSoupEntityType` (`DOCUMENT`, `CHANNEL`, …) the entities carry.
 */
export function registerSoupEntity(
  entityType: string,
  mapper: SoupEntityMapper
): void {
  if (MAPPERS.has(entityType)) {
    throw new Error(`[demo] Soup entity ${entityType} is registered twice`);
  }
  MAPPERS.set(entityType, { ...mapper, entityType });
}

export function soupEntityMappers(): RegisteredSoupEntity[] {
  return [...MAPPERS.values()];
}

export function soupEntityMapper(
  entityType: string
): RegisteredSoupEntity | undefined {
  return MAPPERS.get(entityType);
}
