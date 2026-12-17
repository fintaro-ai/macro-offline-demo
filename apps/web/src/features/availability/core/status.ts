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
 *    so one with a past `until` reads as free again by itself, against the
 *    reader's own clock.
 * 2. A status explains, it never blocks. There is deliberately nothing here
 *    that refuses, hides or holds back a message: a status is something to
 *    read, and what to do about it stays with the person reading it.
 * 3. The room beats the status. Someone sitting in a call is plainly there,
 *    so their status is not reported while they sit in it. Only a reader that
 *    knows every room can apply that, which is the server, so it is applied
 *    there (`demo/handlers/channels-calls-notifications/availability.ts`) and
 *    such a person is simply absent from the list this module reads.
 */

import { match } from 'ts-pattern';

const KINDS = ['free', 'focus', 'break', 'dnd'] as const;

export type AvailabilityKind = (typeof KINDS)[number];

export interface AvailabilityStatus {
  readonly userId: string;
  readonly kind: AvailabilityKind;
  /** When it ends, ISO. A status without one stands until it is cleared. */
  readonly until?: string | null;
  /** What the person wrote beside it, if anything. */
  readonly note?: string | null;
}

function ended(status: AvailabilityStatus, now: Date): boolean {
  if (!status.until) return false;
  const until = Date.parse(status.until);
  return Number.isFinite(until) && until <= now.getTime();
}

/**
 * The status as it reads now: rule 1, a status whose time has passed is gone,
 * and so is a status of `free`, which is the absence of one.
 */
export function activeStatus(
  status: AvailabilityStatus | undefined,
  now: Date
): AvailabilityStatus | undefined {
  if (!status || status.kind === 'free') return undefined;
  if (ended(status, now)) return undefined;
  return status;
}

/** When a status stops reading as itself, so a reader can wait for it. */
export function endsAt(
  status: AvailabilityStatus | undefined
): number | undefined {
  if (!status?.until) return undefined;
  const until = Date.parse(status.until);
  return Number.isFinite(until) ? until : undefined;
}

/**
 * The semantic token a dot or pill is drawn in. Deliberately no `accent`:
 * the accent is the colour of "something is waiting for you" in a sidebar
 * row (the unread dot), and a status mark that borrowed it sat beside that
 * dot in the same blue, reading as a second unread.
 */
export function toneOf(
  kind: AvailabilityKind
): 'success' | 'warning' | 'failure' | 'muted' {
  return match(kind)
    .with('free', () => 'success' as const)
    .with('focus', () => 'warning' as const)
    .with('break', () => 'muted' as const)
    .with('dnd', () => 'failure' as const)
    .exhaustive();
}

/**
 * The kind a status arrived with, or nothing when the server names one this
 * build does not know: the set is closed in here, so whoever reads the wire
 * parses it first rather than passing a string through.
 */
export function parseAvailabilityKind(
  kind: string
): AvailabilityKind | undefined {
  return KINDS.find((known) => known === kind);
}

/**
 * Indexes statuses by person, so callers can look one up. The server holds one
 * row per person; if two ever arrive for the same one, the last wins.
 */
export function statusesByUser(
  statuses: readonly AvailabilityStatus[]
): Map<string, AvailabilityStatus> {
  const byUser = new Map<string, AvailabilityStatus>();
  for (const status of statuses) byUser.set(status.userId, status);
  return byUser;
}
