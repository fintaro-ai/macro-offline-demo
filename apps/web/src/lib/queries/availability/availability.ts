import { throwOnErr } from '@core/util/result';
import { queryClient } from '@queries/client';
import { queryOptions, useMutation, useQuery } from '@tanstack/solid-query';
import {
  type AvailabilityKindWire,
  availabilityServiceClient,
} from '../../service-clients/service-availability/client';
import { availabilityKeys } from './keys';

function statusesQueryOptions() {
  return queryOptions({
    queryKey: availabilityKeys.statuses.queryKey,
    queryFn: () => throwOnErr(() => availabilityServiceClient.listStatuses()),
    // A status ends by its own clock, so the client never has to be told;
    // this only catches someone setting a new one.
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
}

/** Everyone's availability. Expiry is resolved by the reader, not the server. */
export function useAvailabilityQuery() {
  return useQuery(statusesQueryOptions);
}

export function useSetAvailabilityMutation() {
  return useMutation(() => ({
    mutationFn: (input: {
      kind: AvailabilityKindWire;
      until?: string | null;
      note?: string | null;
    }) => throwOnErr(() => availabilityServiceClient.setStatus(input)),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: availabilityKeys.statuses.queryKey,
      }),
  }));
}
