/**
 * What a variant's page or frame does after writes of another document
 * arrived over the world bridge, as the server's pushes would: the active
 * TanStack queries read again, the normalized GraphQL cache gets the
 * `soupUpdates` patches for the entities that changed, and the calendar
 * refreshes (`refresh_calendar` on the gateway). Loaded lazily: it reaches
 * app modules.
 */
import { queryClient } from '@app/lib/queries/client';
import { messageKeys } from '@app/lib/queries/messages/keys';
import { agentRequestKeys } from '../../features/agent-requests/queries/keys';
import { publish } from '../graphql/pubsub';
import { nudgeCalendar } from '../handlers/calendar-contacts-crm/calendar/store';
import type { WorldBridgeChange } from '../runtime/world-bridge';
import type { DemoStore } from '../store/store';
import {
  affectedEntityIds,
  findSoupEntities,
  soupPatchesFor,
} from './soup-patches';

export function refreshAfterRemoteWrites(
  store: DemoStore,
  changes: readonly WorldBridgeChange[],
  removed: ReadonlyMap<string, string> = new Map()
): void {
  const ids = affectedEntityIds(changes);
  const patches = soupPatchesFor(ids, findSoupEntities(store, ids), removed);
  if (patches.length) publish('soupUpdates', patches);
  queryClient.invalidateQueries({ refetchType: 'active' });
  nudgeCalendar(store);
}

/**
 * After the data went back to an earlier moment, which no server does. The app
 * keeps every message it was told of: one that is posted again under its id
 * would only change the copy, and a discussion read again only grows. So these
 * caches begin anew, like the answers to requests.
 */
export function refreshAfterRewind(
  store: DemoStore,
  changes: readonly WorldBridgeChange[],
  types: ReadonlyMap<string, string>
): void {
  queryClient.resetQueries({ queryKey: messageKeys._def });
  queryClient.resetQueries({ queryKey: agentRequestKeys.approval._def });
  refreshAfterRemoteWrites(store, changes, types);
}
