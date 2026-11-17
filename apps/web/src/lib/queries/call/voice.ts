import { useUserId } from '@core/context/user';
import { throwOnErr } from '@core/util/result';
import { Telemetry } from '@macro-inc/observability';
import { callServiceClient } from '@service-call/client';
import type { VoiceParticipantStatus } from '@service-storage/generated/schemas/voiceParticipantStatus';
import { queryOptions, useMutation, useQuery } from '@tanstack/solid-query';
import type { Accessor } from 'solid-js';
import {
  assertQueryAccount,
  captureQueryAccount,
  type QueryAccount,
} from '../auth/account-scope';
import { queryClient } from '../client';
import { callKeys } from './keys';

export type VoiceCommand =
  | 'add'
  | 'pause'
  | 'resume'
  | 'mute'
  | 'unmute'
  | 'remove';

type VoiceMutation = {
  callId: string;
  account: QueryAccount;
  command: VoiceCommand;
  current: VoiceParticipantStatus;
};

/** A status fetch started before a write cannot restore its older control state. */
function isOlderVoiceStatus(previous: unknown, incoming: unknown): boolean {
  return !!(
    previous &&
    incoming &&
    typeof previous === 'object' &&
    typeof incoming === 'object' &&
    'controlVersion' in previous &&
    'controlVersion' in incoming &&
    typeof previous.controlVersion === 'number' &&
    typeof incoming.controlVersion === 'number' &&
    previous.controlVersion > incoming.controlVersion
  );
}

export function voiceQueryOptions(
  callId: string,
  account: QueryAccount | undefined,
  enabled: boolean
) {
  const key = callKeys.voice(
    callId,
    account?.userId ?? '',
    account?.session ?? -1
  ).queryKey;
  return queryOptions({
    queryKey: key,
    queryFn: async ({ signal }) => {
      assertQueryAccount(account);
      const status = await throwOnErr(() =>
        callServiceClient.getVoiceParticipant(callId, signal)
      );
      assertQueryAccount(account);
      const previous = queryClient.getQueryData<VoiceParticipantStatus>(key);
      return previous && isOlderVoiceStatus(previous, status)
        ? previous
        : status;
    },
    enabled: enabled && !!callId && !!account,
    retry: false,
    gcTime: 0,
    refetchInterval: 1_500,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}

export async function executeVoiceCommand(input: VoiceMutation) {
  assertQueryAccount(input.account);
  const key = callKeys.voice(
    input.callId,
    input.account.userId,
    input.account.session
  ).queryKey;
  await queryClient.cancelQueries({ queryKey: key });
  assertQueryAccount(input.account);
  const result = await Telemetry.span('call.voice.control', async (span) => {
    span.setAttr('call.id', input.callId);
    span.setAttr('voice.command', input.command);
    if (input.command === 'add')
      return throwOnErr(() =>
        callServiceClient.addVoiceParticipant(input.callId, {
          generation: input.current.generation,
        })
      );
    const generation = input.current.generation;
    if (!generation) throw new Error('Voice generation unavailable');
    if (input.command === 'remove')
      return throwOnErr(() =>
        callServiceClient.removeVoiceParticipant(input.callId, { generation })
      );
    return throwOnErr(() =>
      callServiceClient.updateVoiceParticipant(input.callId, {
        generation,
        expectedControlVersion: input.current.controlVersion,
        paused:
          input.command === 'pause' ||
          (input.command !== 'resume' && input.current.paused),
        muted:
          input.command === 'mute' ||
          (input.command !== 'unmute' && input.current.muted),
      })
    );
  }).catch(async (error: unknown) => {
    // A conflicting full snapshot is never replayed. Refresh authoritative state
    // before the next explicit action, including when the server returned 409.
    assertQueryAccount(input.account);
    await queryClient.invalidateQueries({ queryKey: key });
    throw error;
  });
  assertQueryAccount(input.account);
  queryClient.setQueryData(
    key,
    (previous: VoiceParticipantStatus | undefined) =>
      isOlderVoiceStatus(previous, result) ? previous : result
  );
  await queryClient.invalidateQueries({ queryKey: key });
  return result;
}

function voiceMutationOptions() {
  return { mutationFn: executeVoiceCommand, retry: false, gcTime: 0 };
}

export function useVoiceParticipant(
  callId: Accessor<string | null | undefined>,
  enabled: Accessor<boolean>
) {
  const userId = useUserId();
  const account = () => captureQueryAccount(userId());
  const query = useQuery(() =>
    voiceQueryOptions(callId() ?? '', account(), enabled())
  );
  const mutation = useMutation(voiceMutationOptions);
  const status = () => (!query.isPending ? query.data : undefined);
  const ownsMutation = () => {
    const current = account();
    return (
      mutation.variables?.callId === callId() &&
      mutation.variables?.account.userId === current?.userId &&
      mutation.variables?.account.session === current?.session &&
      mutation.variables?.current.generation === status()?.generation
    );
  };
  const expectedParticipant = ():
    | { generation: string; botIdentity: string }
    | undefined => {
    const current = status();
    if (
      !enabled() ||
      query.isError ||
      !current?.generation ||
      !current.botIdentity ||
      !['connecting', 'listening', 'speaking', 'paused'].includes(
        current.status
      )
    )
      return;
    return { generation: current.generation, botIdentity: current.botIdentity };
  };
  return {
    expectedParticipant,
    status,
    loading: () => query.isLoading,
    pending: () => ownsMutation() && mutation.isPending,
    error: () => query.isError || (ownsMutation() && mutation.isError),
    refresh: () => query.refetch(),
    execute(command: VoiceCommand) {
      const id = callId();
      const owner = account();
      const current = status();
      if (!id || !owner || !current || (ownsMutation() && mutation.isPending))
        return;
      mutation.mutate({ callId: id, account: owner, command, current });
    },
  };
}
