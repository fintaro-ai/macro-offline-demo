import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { throwOnErr } from '@core/util/result';
import { queryClient } from '@queries/client';
import { authServiceClient } from '@service-auth/client';
import type { ConsentDecision } from '@service-auth/generated/schemas/consentDecision';
import type { ConsentState } from '@service-auth/generated/schemas/consentState';
import { queryOptions, useMutation, useQuery } from '@tanstack/solid-query';
import { authKeys } from './keys';

function userConsentQueryOptions(enabled: boolean) {
  return queryOptions({
    queryKey: authKeys.userConsent.queryKey,
    queryFn: () => throwOnErr(() => authServiceClient.getUserConsent()),
    enabled,
  });
}

/**
 * The person's analytics consent, with the pseudonymous analytics id while
 * usage statistics are granted. `enabled` is false while signed out.
 */
export function useUserConsentQuery(enabled: () => boolean) {
  return useQuery(() => userConsentQueryOptions(enabled()));
}

/** Records decisions in order; each one is its own proof entry. */
export function useRecordConsentMutation() {
  return useMutation(() => ({
    mutationFn: async (decisions: ConsentDecision[]) => {
      let state: ConsentState | undefined;
      for (const decision of decisions) {
        state = await throwOnErr(() =>
          authServiceClient.postUserConsent(decision)
        );
      }
      return state;
    },
    onSuccess: (state) => {
      if (state) {
        queryClient.setQueryData(authKeys.userConsent.queryKey, state);
      }
    },
    onError: () => {
      toast.failure(t('analyticsConsent.saveFailed'));
    },
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: authKeys.userConsent.queryKey,
      }),
  }));
}
