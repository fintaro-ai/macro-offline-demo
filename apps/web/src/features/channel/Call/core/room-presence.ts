/**
 * Who is in a channel's room, and how loudly.
 *
 * A room is the permanently open audio side of exactly one channel; it exists
 * even while nobody is in it. Presence is a state at the channel, not at a
 * call, with three levels: `away`, `listening` (in the room, publishing no
 * microphone track) and `audible` (in the room, microphone track open).
 *
 * `listening` is the normal way in. It is not "joined and muted": a listener
 * publishes no track at all, so becoming audible is a second, deliberate step.
 *
 * A channel's active-call summary carries a participant count and no
 * identities, so the faces come from the call record's participants
 * (`useLiveCallRecordQuery`), which a channel member may read without joining.
 * Everything here is pure: no query, no media, no store.
 */

/** How present one person is at a room. */
export type RoomPresence = 'away' | 'listening' | 'audible';

/** A call record's participant, as `CallRecordParticipant` carries it. */
export interface RoomParticipant {
  userId: string;
  joinedAt: string;
  /** Set once the person left; absent while they are still in the room. */
  leftAt?: string | null;
}

/** One person in a room, in the order the faces are drawn. */
export interface RoomOccupant {
  userId: string;
  presence: Exclude<RoomPresence, 'away'>;
  isViewer: boolean;
}

export interface RoomRosterInput {
  /** Every participant the call record holds, past and present. */
  participants: readonly RoomParticipant[];
  /** The signed-in user, drawn first so people find themselves at a glance. */
  viewerId?: string;
  /** Who publishes a microphone track right now, from the media room. */
  audibleUserIds?: readonly string[];
  /** Agents in the room; they get their own line, never a face in the strip. */
  agentUserIds?: readonly string[];
}

/**
 * The people currently in a room, viewer first, then the order they joined in.
 *
 * Someone who left and came back appears once, at their newest join, because a
 * call record keeps both rows.
 */
export function roomRoster(input: RoomRosterInput): RoomOccupant[] {
  const agents = new Set(input.agentUserIds ?? []);
  const audible = new Set(input.audibleUserIds ?? []);

  // A record holds one row per join, so the newest row wins per person.
  const newestJoin = new Map<string, RoomParticipant>();
  for (const participant of input.participants) {
    if (participant.leftAt) continue;
    if (agents.has(participant.userId)) continue;

    const seen = newestJoin.get(participant.userId);
    if (!seen || participant.joinedAt > seen.joinedAt) {
      newestJoin.set(participant.userId, participant);
    }
  }

  const present = Array.from(newestJoin.values()).sort((left, right) =>
    left.joinedAt === right.joinedAt
      ? left.userId.localeCompare(right.userId)
      : left.joinedAt.localeCompare(right.joinedAt)
  );

  const occupants = present.map((participant) => ({
    userId: participant.userId,
    presence: audible.has(participant.userId)
      ? ('audible' as const)
      : ('listening' as const),
    isViewer: participant.userId === input.viewerId,
  }));

  const viewerIndex = occupants.findIndex((occupant) => occupant.isViewer);
  if (viewerIndex > 0) {
    const [viewer] = occupants.splice(viewerIndex, 1);
    occupants.unshift(viewer);
  }

  return occupants;
}

/** The viewer's own presence at this room. */
export function viewerPresence(roster: readonly RoomOccupant[]): RoomPresence {
  const viewer = roster.find((occupant) => occupant.isViewer);
  return viewer ? viewer.presence : 'away';
}

/**
 * The back direction, which is the one thing this module exists for: how many
 * people can hear the viewer, and whether the viewer is among them.
 *
 * A listener hears everyone and is heard by nobody, so `hearingViewer` counts
 * only the other people in the room once the viewer is audible.
 */
export function audienceOf(roster: readonly RoomOccupant[]): {
  inRoom: number;
  hearingViewer: number;
} {
  const inRoom = roster.length;
  const viewerIsAudible = viewerPresence(roster) === 'audible';
  return {
    inRoom,
    hearingViewer: viewerIsAudible ? Math.max(0, inRoom - 1) : 0,
  };
}

/**
 * The participants a running room's record should report, given who the media
 * room says is in it.
 *
 * A record only gains a row when somebody joins through the API, so a room
 * other people are already in reads as empty until the viewer joins it too —
 * which is exactly the thing a person is meant to see without joining. This
 * adds a row for each person in the room who has none, so the record answers
 * for the whole room. Rows that are already there are kept untouched, so a
 * real join time is never overwritten by the fallback.
 */
export function withRoomOccupants(
  participants: readonly RoomParticipant[],
  inRoomUserIds: readonly string[],
  joinedAt: string
): RoomParticipant[] {
  const present = new Set(
    participants
      .filter((participant) => !participant.leftAt)
      .map((participant) => participant.userId)
  );

  const added: RoomParticipant[] = [];
  for (const userId of inRoomUserIds) {
    if (present.has(userId)) continue;
    present.add(userId);
    added.push({ userId, joinedAt, leftAt: null });
  }

  return added.length ? [...participants, ...added] : [...participants];
}
