import { recordDemoIssue } from '../../runtime/diagnostics';
import { isFavoriteEntity, typeLiteral } from './literals';
import type { DemoGraphqlContext } from '../resolvers';
import type {
  SoupEntity,
  SoupEntityMapper,
  SoupLiteralEvaluator,
} from './entities';

/**
 * Evaluates `GraphqlEntityFilterAst` over Soup entities. Every per-type
 * expression is a tree of `{ and: { left, right } }`, `{ or: … }`,
 * `{ not: expr }` and `{ literal: { <oneKey>: value } }`.
 */
export type FilterExpr = {
  and?: { left: FilterExpr; right: FilterExpr } | null;
  or?: { left: FilterExpr; right: FilterExpr } | null;
  not?: FilterExpr | null;
  literal?: Record<string, unknown> | null;
};

export type EntityFilters = {
  favoritesOnly?: boolean | null;
  crmAssociation?: Record<string, unknown> | null;
  emailFilter?: { tree?: FilterExpr | null; crmScope?: unknown } | null;
  propertiesFilter?: FilterExpr | null;
} & Record<string, unknown>;

type DateLiteral = { gt?: string; lt?: string; gte?: string; lte?: string };

function read(entity: SoupEntity, field: string): unknown {
  if (field in entity) return entity[field];
  const metadata = entity.metadata;
  if (typeof metadata === 'object' && metadata !== null && field in metadata) {
    return (metadata as Record<string, unknown>)[field];
  }
  return undefined;
}

function timeOf(value: unknown): number | undefined {
  if (typeof value !== 'string') return undefined;
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : time;
}

function matchesDate(value: unknown, literal: unknown): boolean {
  const time = timeOf(value);
  if (time === undefined || typeof literal !== 'object' || literal === null) {
    return false;
  }
  const bounds = literal as DateLiteral;
  const bound = (raw: string | undefined) => timeOf(raw);
  const gt = bound(bounds.gt);
  const lt = bound(bounds.lt);
  const gte = bound(bounds.gte);
  const lte = bound(bounds.lte);
  if (gt !== undefined && !(time > gt)) return false;
  if (lt !== undefined && !(time < lt)) return false;
  if (gte !== undefined && !(time >= gte)) return false;
  if (lte !== undefined && !(time <= lte)) return false;
  return true;
}

export function entityName(entity: SoupEntity): string {
  const value = entity.displayName ?? entity.name ?? entity.subject ?? '';
  return typeof value === 'string' ? value : '';
}

function notificationStates(
  entity: SoupEntity,
  context: DemoGraphqlContext
): string[] {
  const value =
    typeof entity.notifications === 'function'
      ? entity.notifications({}, context)
      : entity.notifications;
  if (!Array.isArray(value)) return [];
  return value.flatMap((notification: unknown) =>
    typeof notification === 'object' &&
    notification !== null &&
    'state' in notification &&
    typeof notification.state === 'string'
      ? [notification.state]
      : []
  );
}

/** Literals every entity type shares, read from the common GraphQL fields. */
const SHARED_LITERALS: Record<string, SoupLiteralEvaluator> = {
  id: (entity, value) => entity.id === value,
  chatId: (entity, value) => entity.id === value,
  callId: (entity, value) => entity.id === value,
  channelId: (entity, value) =>
    entity.id === value || read(entity, 'channelId') === value,
  threadId: (entity, value) =>
    entity.id === value || read(entity, 'threadId') === value,
  projectIdSelf: (entity, value) => entity.id === value,
  projectId: (entity, value) =>
    read(entity, 'projectId') === value || read(entity, 'parentId') === value,
  owner: (entity, value) => read(entity, 'ownerId') === value,
  include: (_entity, value) => value === true,
  fileType: (entity, value) => read(entity, 'fileType') === value,
  nameContains: (entity, value) =>
    entityName(entity)
      .toLocaleLowerCase()
      .includes(String(value).toLocaleLowerCase()),
  createdAt: (entity, value) => matchesDate(read(entity, 'createdAt'), value),
  updatedAt: (entity, value) => matchesDate(read(entity, 'updatedAt'), value),
  viewedAt: (entity, value) => matchesDate(read(entity, 'viewedAt'), value),
  notificationState: (entity, value, context) =>
    notificationStates(entity, context).includes(String(value)),
};

function evaluateExpr(
  expr: FilterExpr | null | undefined,
  literal: (key: string, value: unknown) => boolean,
  /** `propertiesFilter` literals are one object, passed whole as `property`. */
  wholeLiteral = false
): boolean {
  if (!expr) return true;
  if (expr.and) {
    return (
      evaluateExpr(expr.and.left, literal, wholeLiteral) &&
      evaluateExpr(expr.and.right, literal, wholeLiteral)
    );
  }
  if (expr.or) {
    return (
      evaluateExpr(expr.or.left, literal, wholeLiteral) ||
      evaluateExpr(expr.or.right, literal, wholeLiteral)
    );
  }
  if (expr.not) return !evaluateExpr(expr.not, literal, wholeLiteral);
  if (expr.literal && wholeLiteral) return literal('property', expr.literal);
  if (expr.literal) {
    const [key, value] = Object.entries(expr.literal).find(
      ([, candidate]) => candidate !== undefined && candidate !== null
    ) ?? [undefined, undefined];
    return key === undefined ? true : literal(key, value);
  }
  return true;
}

function literalEvaluator(
  mapper: SoupEntityMapper,
  entity: SoupEntity,
  context: DemoGraphqlContext
) {
  return (key: string, value: unknown): boolean => {
    const evaluate =
      mapper.literals?.[key] ??
      typeLiteral(mapper.filterKey, key) ??
      SHARED_LITERALS[key];
    if (evaluate) return evaluate(entity, value, context);
    // Unknown literals pass, so a list never goes empty for a missing rule.
    recordDemoIssue(
      'graphql-default',
      'SOUP',
      `${mapper.filterKey}.${key}`,
      context.operationName ?? '(anonymous)',
      'literal not evaluated'
    );
    return true;
  };
}

/** Whether an entity passes the filters (trashed entities never do here). */
export function matchesFilters(
  entity: SoupEntity,
  mapper: SoupEntityMapper,
  filters: EntityFilters | null | undefined,
  context: DemoGraphqlContext
): boolean {
  if (read(entity, 'deletedAt')) return false;
  if (filters?.favoritesOnly && !isFavoriteEntity(entity, context)) return false;

  const expr =
    mapper.filterKey === 'emailFilter'
      ? filters?.emailFilter?.tree
      : (filters?.[mapper.filterKey] as FilterExpr | null | undefined);
  const present =
    mapper.filterKey === 'emailFilter'
      ? Boolean(filters?.emailFilter)
      : expr !== undefined && expr !== null;

  if (!present && mapper.optIn) return false;
  if (
    present &&
    !evaluateExpr(expr, literalEvaluator(mapper, entity, context))
  ) {
    return false;
  }

  if (filters?.propertiesFilter) {
    const properties = mapper.literals?.property;
    if (
      properties &&
      !evaluateExpr(
        filters.propertiesFilter,
        (_key, value) => properties(entity, value, context),
        true
      )
    ) {
      return false;
    }
  }
  if (!CROSS_FILTERS.every((filter) => filter(entity, filters, context))) {
    return false;
  }
  return mapper.matches?.(entity, filters, context) ?? true;
}

/**
 * A filter that applies across entity types (CRM association, CRM-scoped
 * email), owned by the domain that knows what it means.
 */
export type SoupCrossFilter = (
  entity: SoupEntity,
  filters: EntityFilters | null | undefined,
  context: DemoGraphqlContext
) => boolean;

const CROSS_FILTERS: SoupCrossFilter[] = [];

export function registerSoupCrossFilter(filter: SoupCrossFilter): void {
  CROSS_FILTERS.push(filter);
}
