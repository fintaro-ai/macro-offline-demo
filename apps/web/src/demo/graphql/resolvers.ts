import type { GraphQLResolveInfo } from 'graphql';
import type { DemoStore } from '../store/store';
import type { DemoLocale } from '../store/types';

/** What every demo resolver receives as its GraphQL context. */
export type DemoGraphqlContext = {
  store: DemoStore;
  /** The signed-in user's Macro id. */
  viewerId: string;
  locale: DemoLocale;
  now: Date;
  operationName: string | undefined;
};

export type DemoResolver = (
  source: unknown,
  args: Record<string, unknown>,
  context: DemoGraphqlContext,
  info: GraphQLResolveInfo
) => unknown;

/** Resolvers by GraphQL type, then field: `{ GraphqlUser: { soup: … } }`. */
export type DemoResolverMap = Record<string, Record<string, DemoResolver>>;

/**
 * A Subscription field's event source; return the payloads to send. Without
 * one, a subscription listens to `publish(field, payload)` (graphql/pubsub).
 */
export type DemoSubscriptionSource = (
  args: Record<string, unknown>,
  context: DemoGraphqlContext
) => AsyncIterable<unknown>;

type RegisteredResolver = {
  owner: string;
  placeholder: boolean;
  resolve: DemoResolver;
};

const RESOLVERS = new Map<string, Map<string, RegisteredResolver>>();
const SUBSCRIPTIONS = new Map<string, DemoSubscriptionSource>();

function addResolvers(
  map: DemoResolverMap,
  owner: string,
  placeholder: boolean
): void {
  for (const [typeName, fields] of Object.entries(map)) {
    const byField = RESOLVERS.get(typeName) ?? new Map<string, RegisteredResolver>();
    for (const [fieldName, resolve] of Object.entries(fields)) {
      const existing = byField.get(fieldName);
      if (existing && placeholder) continue;
      if (existing && !existing.placeholder) {
        throw new Error(
          `[demo] ${typeName}.${fieldName} is resolved by ${existing.owner} and ${owner}`
        );
      }
      byField.set(fieldName, { owner, placeholder, resolve });
    }
    RESOLVERS.set(typeName, byField);
  }
}

/**
 * Adds resolvers. Fields without one read the source object's property (a
 * function property is called with `(args, context, info)`), and fields the
 * source lacks answer schema-valid empty values. Two domains resolving the
 * same field is an error; a placeholder is replaced silently.
 */
export function registerResolvers(map: DemoResolverMap, owner = 'demo'): void {
  addResolvers(map, owner, false);
}

/** Resolvers a domain's `registerResolvers` replaces (boot answers). */
export function registerPlaceholderResolvers(map: DemoResolverMap): void {
  addResolvers(map, 'placeholder', true);
}

export function registerSubscriptionSource(
  field: string,
  source: DemoSubscriptionSource
): void {
  SUBSCRIPTIONS.set(field, source);
}

export function findResolver(
  typeName: string,
  fieldName: string
): DemoResolver | undefined {
  return RESOLVERS.get(typeName)?.get(fieldName)?.resolve;
}

export function findSubscriptionSource(
  field: string
): DemoSubscriptionSource | undefined {
  return SUBSCRIPTIONS.get(field);
}
