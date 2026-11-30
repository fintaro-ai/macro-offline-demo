import {
  isCallSharedWithTeam,
  setCallRecordTeamShareCache,
  useCallRecordQuery,
} from '@queries/call/call';
import { callKeys } from '@queries/call/keys';
import { queryClient } from '@queries/client';
import { createEffect } from 'solid-js';
import { useCallContext } from './CallContext';
import { createCallEventsEffect } from './call-events';

export function CallEventSync() {
  const callCtx = useCallContext();
  const record = useCallRecordQuery(() => callCtx.activeCallId() ?? '');

  createEffect(() => {
    const current = record.data;
    if (!current || current.callId !== callCtx.activeCallId()) return;
    callCtx.setSharedWithTeam(isCallSharedWithTeam(current));
  });

  createCallEventsEffect({
    onVoiceChanged: ({ callId }) => {
      if (callId !== callCtx.activeCallId()) return;
      queryClient.invalidateQueries({ queryKey: [...callKeys._def, 'voice'] });
    },
    onShareWithTeamToggled: ({ callId, shareWithTeam }) => {
      if (callId !== callCtx.activeCallId()) return;
      setCallRecordTeamShareCache(callId, shareWithTeam);
      callCtx.setSharedWithTeam(shareWithTeam);
    },
  });

  return null;
}
