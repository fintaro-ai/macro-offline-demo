import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { throwOnErr } from '@core/util/result';
import { queryClient } from '@queries/client';
import { authServiceClient } from '@service-auth/client';
import type { ConsentDecision } from '@service-auth/generated/schemas/consentDecision';
import type { ConsentState } from '@service-auth/generated/schemas/consentState';
import { queryOptions, useMutation, useQuery } from '@tanstack/solid-query';
import {
  assertQueryAccount,
  currentQueryAccount,
  isCurrentQueryAccount,
  mutationQueryAccount,
} from './account-scope';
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
    // Captured at mutate time: a reply for an earlier account must not touch the cache.
    meta: { queryAccount: currentQueryAccount() },
    mutationFn: async (decisions: ConsentDecision[], context) => {
      const account = mutationQueryAccount(context);
      let state: ConsentState | undefined;
      for (const [index, decision] of decisions.entries()) {
        // A later proof entry is written only for the account that made the choice.
        if (index > 0) assertQueryAccount(account);
        state = await throwOnErr(() =>
          authServiceClient.postUserConsent(decision)
        );
      }
      return state;
    },
    // A withdrawal counts the moment it is made, not when the server answers.
    onMutate: async (decisions: ConsentDecision[]) => {
      const key = authKeys.userConsent.queryKey;
      await queryClient.cancelQueries({ queryKey: key });
      const withdrawn = new Set(
        decisions
          .filter((d) => !d.granted && d.purpose !== 'widerspruch')
          .map((d) => d.purpose)
      );
      if (withdrawn.size === 0) return;
      queryClient.setQueryData<ConsentState>(key, (state) => {
        if (!state) return state;
        const decidedAt = new Date().toISOString();
        const off = (purpose: 'statistik' | 'heatmaps') => {
          const current = state[purpose];
          return current ? { ...current, granted: false, decidedAt } : current;
        };
        const statistikOff = withdrawn.has('statistik');
        return {
          ...state,
          statistik: statistikOff ? off('statistik') : state.statistik,
          heatmaps:
            statistikOff || withdrawn.has('heatmaps')
              ? off('heatmaps')
              : state.heatmaps,
          analyticsId: statistikOff ? null : state.analyticsId,
        };
      });
    },
    onSuccess: (state, _decisions, _result, context) => {
      if (state && isCurrentQueryAccount(mutationQueryAccount(context))) {
        queryClient.setQueryData(authKeys.userConsent.queryKey, state);
      }
    },
    onError: () => {
      toast.failure(t('analyticsConsent.saveFailed'));
    },
    onSettled: (_state, _error, _decisions, _result, context) => {
      if (!isCurrentQueryAccount(mutationQueryAccount(context))) return;
      return queryClient.invalidateQueries({
        queryKey: authKeys.userConsent.queryKey,
      });
    },
  }));
}
