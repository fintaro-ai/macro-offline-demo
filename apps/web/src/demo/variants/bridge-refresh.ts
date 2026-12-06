/**
 * What a variant's page or frame does after writes of another document
 * arrived over the world bridge, as the server's pushes would: the active
 * TanStack queries read again, the normalized GraphQL cache gets the
 * `soupUpdates` patches for the entities that changed, and the calendar
 * refreshes (`refresh_calendar` on the gateway). Loaded lazily: it reaches
 * app modules.
 */
import { queryClient } from '@app/lib/queries/client';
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
