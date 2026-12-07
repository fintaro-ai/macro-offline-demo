/**
 * What the engine's push would do once a counterpart signed: the open
 * Contracts workspace reads its packets again instead of waiting for its
 * 30-second refresh.
 */
import { contractsKeys } from '@app/features/contracts/queries/keys';
import { queryClient } from '@app/lib/queries/client';

export function refreshContractViews(): void {
  queryClient.invalidateQueries({ queryKey: contractsKeys._def });
}
