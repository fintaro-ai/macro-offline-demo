import { throwOnErr } from '@core/util/result';
import type { TraceContext } from '@macro-inc/observability';
import { authServiceClient } from '@service-auth/client';
import type { AcceptWorkspaceTerms } from '@service-auth/generated/schemas/acceptWorkspaceTerms';
import { queryOptions, useMutation, useQuery } from '@tanstack/solid-query';
import {
  assertQueryAccount,
  isCurrentQueryAccount,
  mutationQueryAccount,
  type QueryAccount,
  QueryAccountChangedError,
} from './account-scope';
import { authKeys } from './keys';

function workspaceTermsQueryOptions(account: QueryAccount) {
  return queryOptions({
    queryKey: authKeys.workspaceTerms(account.userId, account.session).queryKey,
    networkMode: 'always',
    retry: false,
    queryFn: async ({ signal }) => {
      assertQueryAccount(account);
      const status = await throwOnErr(() =>
        authServiceClient.getWorkspaceTerms(signal)
      );
      assertQueryAccount(account);
      if (status.userId !== account.userId)
        throw new QueryAccountChangedError();
      return status;
    },
  });
}

export function useWorkspaceTermsQuery(account: QueryAccount) {
  return useQuery(() => workspaceTermsQueryOptions(account));
}

export function useAcceptWorkspaceTerms(account: QueryAccount) {
  return useMutation(() => ({
    meta: { queryAccount: account },
    networkMode: 'always',
    mutationFn: async (
      {
        parentSpan,
        ...acceptance
      }: Omit<AcceptWorkspaceTerms, 'expectedUserId'> & {
        parentSpan: TraceContext;
      },
      context
    ) => {
      const owner = mutationQueryAccount(context);
      assertQueryAccount(owner);
      const status = await throwOnErr(() =>
        authServiceClient.acceptWorkspaceTerms(
          { ...acceptance, expectedUserId: owner.userId },
          parentSpan
        )
      );
      assertQueryAccount(owner);
      if (status.userId !== owner.userId) throw new QueryAccountChangedError();
      return status;
    },
    onSuccess: async (status, _acceptance, _result, context) => {
      const owner = mutationQueryAccount(context);
      if (!isCurrentQueryAccount(owner)) return;
      const key = authKeys.workspaceTerms(owner.userId, owner.session).queryKey;
      await context.client.cancelQueries({ queryKey: key, exact: true });
      if (isCurrentQueryAccount(owner)) {
        context.client.setQueryData(key, status);
      }
    },
  }));
}
