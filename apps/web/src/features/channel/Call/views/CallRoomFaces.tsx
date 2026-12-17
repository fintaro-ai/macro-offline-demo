import { useFeatureFlag } from '@app/lib/analytics/posthog';
import { UserGroup } from '@core/component/UserGroup';
import { enableChannelRoomPresence } from '@core/constant/featureFlags';
import { useUserId } from '@core/context/user';
import { useLiveCallRecordQuery } from '@queries/call/call';
import { queryReadyGate } from '@queries/gate';
import { Show } from 'solid-js';
import { roomRoster } from '../core/room-presence';

/**
 * The faces of a room the viewer has not joined, behind
 * `enable-channel-room-presence`.
 *
 * The active-call summary carries a participant count and no identities, so
 * the roster comes from the call record, which a channel member may read
 * without joining. With the flag off nothing is read and nothing is drawn,
 * so the surrounding row renders exactly as it does on main.
 */
export function CallRoomFaces(props: {
  callId: string | undefined;
  /** Rings the people speaking, as the joined row's group does. */
  isHighlighted?: (userId: string) => boolean;
  maxUsers?: number;
}) {
  const userId = useUserId();
  const presence = useFeatureFlag(enableChannelRoomPresence);
  const shows = () => presence().enabled && !!props.callId;
  const record = useLiveCallRecordQuery(() =>
    shows() ? (props.callId ?? '') : ''
  );
  const faces = () => {
    // A failed poll must not drop faces the cache still holds (FE-48).
    if (!shows() || !queryReadyGate(record)) return [];
    return roomRoster({
      participants: record.data.participants,
      viewerId: userId(),
    }).map((occupant) => occupant.userId);
  };

  return (
    <Show when={faces().length > 0}>
      <UserGroup
        isHighlighted={props.isHighlighted}
        userIds={faces()}
        maxUsers={props.maxUsers ?? 3}
        size="sm"
        suppressClick
      />
    </Show>
  );
}
