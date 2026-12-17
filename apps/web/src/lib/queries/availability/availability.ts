import { throwOnErr } from '@core/util/result';
import { availabilityServiceClient } from '@service-availability/client';
import { queryOptions, useQuery } from '@tanstack/solid-query';
import { availabilityKeys } from './keys';

function statusesQueryOptions(enabled: boolean) {
  return queryOptions({
    queryKey: availabilityKeys.statuses.queryKey,
    queryFn: () => throwOnErr(() => availabilityServiceClient.listStatuses()),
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
