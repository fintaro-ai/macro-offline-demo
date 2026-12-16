import { useFeatureFlag } from '@app/lib/analytics/posthog';
import { useCallContextOptional } from '@channel/Call/CallContext';
import { roomRoster } from '@channel/Call/core/room-presence';
import { UserGroup } from '@core/component/UserGroup';
import { enableChannelRoomPresence } from '@core/constant/featureFlags';
import { useUserId } from '@core/context/user';
import { tryMacroId } from '@core/user';
import {
  useActiveCallsQuery,
  useLiveCallRecordQuery,
} from '@queries/call/call';
import { Show } from 'solid-js';
import { CallLiveChip } from '../../../channel/Call/components/CallLiveChip';
import { useParticipantSpeaking } from '../../../channel/Call/primitives/use-call-speaking';

/** Only mounted for a live row; shares the app's existing active-call query. */
export function ChannelLiveCallBadge(props: { channelId: string }) {
  const active = useActiveCallsQuery();
  const call = useCallContextOptional();
  const userId = useUserId();
  const joined = () =>
    call?.isInCall() && call.activeChannelId() === props.channelId;
  const summary = () =>
    active.isSuccess
      ? active.data.find((item) => item.channelId === props.channelId)
      : undefined;
  const isSpeaking = useParticipantSpeaking(() => ({
    channelId: props.channelId,
  }));
  const participants = () => {
    if (!joined() || !call) return [];
    const local = userId();
    const remote = Array.from(call.remoteParticipants().values())
      .filter((participant) => !participant.isAgent)
      .flatMap((participant) => {
        const id = tryMacroId(participant.identity);
        return id ? [id] : [];
      });
    return local ? [local, ...remote] : remote;
  };

  // `enableChannelRoomPresence`: the faces of a call the viewer has not
  // joined. The active-call summary carries a count and no identities, so
  // they come from the call record, which a channel member may read without
  // joining. With the flag off nothing is read and nothing is drawn.
  const roomPresence = useFeatureFlag(enableChannelRoomPresence);
  const showsRoom = () => roomPresence().enabled && !joined();
  const record = useLiveCallRecordQuery(() =>
    showsRoom() ? (summary()?.callId ?? '') : ''
  );
  const roomFaces = () => {
    if (!showsRoom() || !record.isSuccess) return [];
    return roomRoster({
      participants: record.data.participants,
      viewerId: userId(),
    }).map((occupant) => occupant.userId);
  };

  return (
    <span class="flex shrink-0 items-center gap-1.5">
      <Show when={joined()}>
        <UserGroup
          isHighlighted={isSpeaking}
          userIds={participants()}
          maxUsers={3}
          size="sm"
          suppressClick
        />
      </Show>
      <Show when={roomFaces().length > 0}>
        <UserGroup
          isHighlighted={isSpeaking}
          userIds={roomFaces()}
          maxUsers={3}
          size="sm"
          suppressClick
        />
      </Show>
      <CallLiveChip
        channelId={props.channelId}
        bare
        hideWave={joined()}
        startedAt={summary()?.createdAt}
      />
    </span>
  );
}
