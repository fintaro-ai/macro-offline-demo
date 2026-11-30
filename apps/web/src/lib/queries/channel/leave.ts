import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import { throwOnErr } from '@core/util/result';
import { recordExternalWrite } from '@graphql-cache/exchange/external-writes';
import { Telemetry } from '@macro-inc/observability';
import {
  type ApiChannelParticipant,
  storageServiceClient,
} from '@service-storage/client';
import { ChannelType } from '@service-storage/generated/schemas/channelType';
import { getGraphqlSoupCacheHost } from '@service-storage/graphql-soup';
import { useMutation } from '@tanstack/solid-query';
import {
  assertQueryAccount,
  isCurrentQueryAccount,
  mutationQueryAccount,
} from '../auth/account-scope';
import { useQueryAccount } from '../auth/use-query-account';
import { queryClient } from '../client';
import { refreshActiveGraphqlSoupQueries } from '../soup/graphql/active-queries';
import { invalidateSoupEntity } from '../soup/normalized-cache';
import { refreshChannelDirectory } from './directory';
import { channelKeys } from './keys';

async function evictLeftChannel(channelId: string): Promise<boolean> {
  try {
    const host = getGraphqlSoupCacheHost();
    if (!host || host.disabled) return false;
    // The leave response has no updated channel. Drop the stale membership
    // and its record so private data cannot reappear from the local index.
    recordExternalWrite(host, ['GraphqlSoupChannel']);
    await host.deleteRecords([`GraphqlSoupChannel:${channelId}`]);
    return true;
  } catch {
    // The scoped network refresh below also handles an unavailable cache.
    return false;
  }
}

export function useLeaveChannelMutation() {
  const account = useQueryAccount();
  return useMutation(() => ({
    gcTime: 0,
    meta: { queryAccount: account() },
    mutationFn: async (
      { channelId }: { channelId: string; channelType: ChannelType },
      context
    ) => {
      const owner = mutationQueryAccount(context);
      assertQueryAccount(owner);
      await Telemetry.span('channel.leave', async (span) => {
        span.setAttr('channel.id', channelId);
        await throwOnErr(() =>
          storageServiceClient.leaveChannel({ channel_id: channelId })
        );
      });
      assertQueryAccount(owner);
    },
    async onSuccess(_data, { channelId, channelType }, _result, context) {
      const owner = mutationQueryAccount(context);
      if (!isCurrentQueryAccount(owner)) return;

      const queryKey = channelKeys.participants(channelId).queryKey;
      await queryClient.cancelQueries({ queryKey, exact: true });
      if (!isCurrentQueryAccount(owner)) return;

      queryClient.setQueryData<ApiChannelParticipant[]>(
        queryKey,
        (participants) =>
          participants?.filter(({ user_id }) => user_id !== owner.userId)
      );
      fireAndForget(
        refreshChannelDirectory([channelId], { writer: owner }),
        'channel-leave'
      );
      invalidateSoupEntity(channelId);
      const cacheUpdated = await evictLeftChannel(channelId);
      if (!isCurrentQueryAccount(owner)) return;
      fireAndForget(
        refreshActiveGraphqlSoupQueries({
          // Discoverable channels can still belong in a list after eviction.
          unmaintainedOnly: cacheUpdated && channelType === ChannelType.private,
          where: (body) =>
            typeof body === 'object' && body !== null && 'chanf' in body,
        }),
        'channel-leave'
      );
    },
    onError(_error, _variables, _result, context) {
      if (isCurrentQueryAccount(mutationQueryAccount(context))) {
        toast.failure(t('entityActions.toastChannelLeaveFailed'));
      }
    },
  }));
}
