import {
  type AvailabilityStatus,
  parseAvailabilityKind,
} from '@app/features/availability/core/status';
import { throwOnErr } from '@core/util/result';
import {
  type AvailabilityStatusWire,
  availabilityServiceClient,
} from '@service-availability/client';
import { queryOptions, useQuery } from '@tanstack/solid-query';
import { availabilityKeys } from './keys';

/**
 * The wire's rows as the feature's own statuses. A row whose kind this build
 * does not know is dropped here, so nothing downstream has to answer for a
 * state it cannot draw or name.
 */
function toStatuses(
  rows: readonly AvailabilityStatusWire[]
): AvailabilityStatus[] {
  const statuses: AvailabilityStatus[] = [];
  for (const row of rows) {
    const kind = parseAvailabilityKind(row.kind);
    if (!kind) continue;
    statuses.push({
      userId: row.userId,
      kind,
      until: row.until,
      note: row.note,
    });
  }
  return statuses;
}

function statusesQueryOptions(enabled: boolean) {
  return queryOptions({
    queryKey: availabilityKeys.statuses.queryKey,
    queryFn: async () =>
      toStatuses(
        await throwOnErr(() => availabilityServiceClient.listStatuses())
      ),
    // Nothing is read while the flag is off, so the app behaves exactly as it
    // does without this feature.
    enabled,
    // A status ends by its own clock, which the reader resolves; this only
    // catches somebody setting a new one.
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
}

/**
 * Everyone's availability, read only where `enabled` says so. Expiry is
 * resolved by the reader, not by the server.
 */
export function useAvailabilityQuery(enabled: () => boolean) {
  return useQuery(() => statusesQueryOptions(enabled()));
}
