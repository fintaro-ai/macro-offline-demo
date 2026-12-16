/**
 * Availability: whether a colleague wants to be interrupted right now.
 *
 * A room answers "who is here" (`features/channel/Call/core/room-presence.ts`);
 * this answers "may I say something". The two meet in the sidebar: a face in a
 * room is present, a dot beside a name says what it costs to write.
 *
 * Three rules hold the model together, and the tests below are their shape:
 *
 * 1. Every status ends. A status left standing for days is worse than none,
 *    so one with a past `until` reads as `free` again by itself.
 * 2. A status explains, it never blocks. Nothing here refuses a message; the
 *    one thing it decides is whether the message *rings*.
 * 3. The room beats the status. Someone sitting in a call is plainly there,
 *    so their "do not disturb" is not believed while they sit in it.
 */

export type AvailabilityKind = 'free' | 'focus' | 'break' | 'dnd';

export interface AvailabilityStatus {
  readonly userId: string;
  readonly kind: AvailabilityKind;
  /** When it ends, ISO. A status without one stands until it is cleared. */
  readonly until?: string | null;
  /** What the person wrote beside it, if anything. */
  readonly note?: string | null;
}

/** How much a message costs the person right now. */
export type Reach = 'open' | 'quiet' | 'closed';

const REACH: Record<AvailabilityKind, Reach> = {
  free: 'open',
  focus: 'quiet',
  break: 'closed',
  dnd: 'closed',
};

export function reachOf(kind: AvailabilityKind): Reach {
  return REACH[kind];
}

function ended(status: AvailabilityStatus, now: Date): boolean {
  if (!status.until) return false;
  const until = Date.parse(status.until);
  return Number.isFinite(until) && until <= now.getTime();
}

/**
 * The status as it reads now: rule 1, a status whose time has passed is gone,
 * and rule 3, a person sitting in a room is simply there.
 */
export function activeKind(
  status: AvailabilityStatus | undefined,
  now: Date,
  options: { inRoom?: boolean } = {}
): AvailabilityKind {
  if (options.inRoom) return 'free';
  if (!status || ended(status, now)) return 'free';
  return status.kind;
}

/** The same, keeping the note and the end time, or undefined when it is gone. */
export function activeStatus(
  status: AvailabilityStatus | undefined,
  now: Date,
  options: { inRoom?: boolean } = {}
): AvailabilityStatus | undefined {
  if (!status) return undefined;
  if (options.inRoom || ended(status, now)) return undefined;
  return status;
}

/**
 * Rule 2: whether a message rings. `focus` lets a direct mention through and
 * holds the rest; `break` and `dnd` ring for nothing. Delivery is never in
 * question — only the noise.
 */
export function rings(
  kind: AvailabilityKind,
  message: { mentionsThem?: boolean } = {}
): boolean {
  if (kind === 'free') return true;
  if (kind === 'focus') return !!message.mentionsThem;
  return false;
}

/** The semantic token a dot or pill is drawn in. */
export function toneOf(
  kind: AvailabilityKind
): 'success' | 'accent' | 'warning' | 'failure' {
  switch (kind) {
    case 'free':
      return 'success';
    case 'focus':
      return 'accent';
    case 'break':
      return 'warning';
    case 'dnd':
      return 'failure';
  }
}

export interface RoomMood {
  /** How many of the people are listed at all. */
  people: number;
  /** How many of them would hear a message now. */
  open: number;
  /** The quietest thing true of the group, for one short label. */
  reach: Reach;
}

/**
 * What a group of people adds up to, for a row that has space for one mark:
 * open while anyone is open, closed only when every one of them is.
 */
export function moodOf(
  userIds: readonly string[],
  statuses: ReadonlyMap<string, AvailabilityStatus>,
  now: Date,
  options: { inRoomUserIds?: readonly string[] } = {}
): RoomMood {
  const inRoom = new Set(options.inRoomUserIds ?? []);
  let open = 0;
  let quiet = 0;
  for (const userId of userIds) {
    const kind = activeKind(statuses.get(userId), now, {
      inRoom: inRoom.has(userId),
    });
    const reach = reachOf(kind);
    if (reach === 'open') open += 1;
    else if (reach === 'quiet') quiet += 1;
  }
  const reach: Reach = open > 0 ? 'open' : quiet > 0 ? 'quiet' : 'closed';
  return {
    people: userIds.length,
    open,
    reach: userIds.length ? reach : 'open',
  };
}

/** Indexes statuses by person, newest wins, so callers can look one up. */
export function statusesByUser(
  statuses: readonly AvailabilityStatus[]
): Map<string, AvailabilityStatus> {
  const byUser = new Map<string, AvailabilityStatus>();
  for (const status of statuses) byUser.set(status.userId, status);
  return byUser;
}
