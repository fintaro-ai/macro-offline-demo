/**
 * Realtime after Drive writes, as the server pushes them: the changed rows
 * on `soupUpdates` (read when the GraphQL cache runs) and an activity
 * invalidation that makes mounted activity and project reads refetch.
 */
import { publish } from '../../graphql/pubsub';
import type { DemoGraphqlContext } from '../../graphql/resolvers';
import type { SoupPatch } from './entity-actions';

export function notifyDriveChange(
  _context: DemoGraphqlContext,
  _ref: { type: string; id: string },
  effects: readonly SoupPatch[]
): void {
  if (effects.length) publish('soupUpdates', effects);
  publish('activityUpdates', {
    __typename: 'GraphqlActivityInvalidation',
    refresh: true,
  });
}

/** For REST writes (new folder, history): the same pushes. */
export function notifyRestChange(effects: readonly SoupPatch[]): void {
  if (effects.length) publish('soupUpdates', effects);
  publish('activityUpdates', {
    __typename: 'GraphqlActivityInvalidation',
    refresh: true,
  });
}
