/**
 * The generic entity mutations (`renameEntities`, `moveEntities`,
 * `trashEntities`, `restoreEntities`, `deleteEntitiesPermanently`,
 * `duplicateEntities`, `updateEntitySharePolicies`) take refs of any type.
 * This domain answers them for documents and folders; another domain
 * answers them for its own types by registering handlers here:
 *
 *   registerEntityActions('CHAT', { rename: (id, name, ctx) => …entity })
 *
 * A handler returns the changed Soup entity (or the effects), `null` for an
 * unknown id (NOT_FOUND), or throws `EntityActionError`.
 */
import type { DemoGraphqlContext } from '../../graphql/resolvers';
import type { SoupEntity } from '../../graphql/soup/entities';

export type SoupPatch =
  | { __typename: 'SoupUpdated'; item: SoupEntity }
  | { __typename: 'GraphqlCacheDeletion'; graphqlTypeName: string; entityId: string };

export type EntityActionResult = SoupEntity | SoupPatch[] | null | undefined;

export type SharePolicyInput = {
  linkShare?: 'PUBLIC' | 'TEAM' | null;
  linkShareAccessLevel?: string | null;
  teamShareAccessLevel?: string | null;
  channelSharePermissions?:
    | { operation: 'ADD' | 'REMOVE' | 'REPLACE'; channelId: string; accessLevel?: string | null }[]
    | null;
};

export type EntityActionHandlers = {
  rename?(id: string, name: string, context: DemoGraphqlContext): EntityActionResult;
  move?(id: string, projectId: string | null, context: DemoGraphqlContext): EntityActionResult;
  trash?(id: string, context: DemoGraphqlContext): EntityActionResult;
  restore?(id: string, context: DemoGraphqlContext): EntityActionResult;
  deletePermanently?(id: string, context: DemoGraphqlContext): EntityActionResult;
  duplicate?(id: string, name: string | null, context: DemoGraphqlContext): EntityActionResult;
  setSharePolicy?(id: string, policy: SharePolicyInput, context: DemoGraphqlContext): EntityActionResult;
};

export class EntityActionError extends Error {
  constructor(
    readonly errorCode:
      | 'UNSUPPORTED_OPERATION'
      | 'INVALID_INPUT'
      | 'FORBIDDEN'
      | 'NOT_FOUND'
      | 'CONFLICT'
      | 'INTERNAL',
    message: string
  ) {
    super(message);
  }
}

const HANDLERS = new Map<string, EntityActionHandlers>();

/** Adds (or extends) the handlers for one `GraphqlEntityType`. */
export function registerEntityActions(
  entityType: string,
  handlers: EntityActionHandlers
): void {
  HANDLERS.set(entityType, { ...HANDLERS.get(entityType), ...handlers });
}

export function entityActions(entityType: string): EntityActionHandlers | undefined {
  return HANDLERS.get(entityType);
}

export function updated(item: SoupEntity): SoupPatch {
  return { __typename: 'SoupUpdated', item };
}

export function deleted(item: Pick<SoupEntity, '__typename' | 'id'>): SoupPatch {
  return {
    __typename: 'GraphqlCacheDeletion',
    graphqlTypeName: item.__typename,
    entityId: item.id,
  };
}
