/**
 * The demo's phone simulation for a running Macro call (demo controls with
 * `?demo-tools` only; Macro has no telephony of its own): someone dials in
 * by phone, or the presenter dials a number out of the call. The caller
 * joins the call's fake LiveKit room as a SIP participant without a camera,
 * so the original tiles and participant list show them, named by their
 * masked number, and joins the call record as a guest with that number.
 */
import { t } from '@app/lib/i18n';
import {
  currentDemoRoom,
  type Room,
} from '../handlers/channels-calls-notifications/livekit/fake-livekit';
import { commsTables } from '../handlers/channels-calls-notifications/model';
import type { DemoStore } from '../store/store';

/** The demo's dial-in number and PIN for Macro calls (fictional). */
export const DEMO_DIAL_IN = { number: '+43 1 555 0199', pin: '482 913' };

/** Who dials in, in turn (fictional 555 numbers). */
export const DEMO_DIAL_IN_CALLERS = [
  '+43 664 555 3318',
  '+49 89 555 0177',
  '+41 44 555 0123',
] as const;

/** A number the presenter dials out to by default (a CRM contact's line). */
export const DEMO_DIAL_OUT_NUMBER = '+49 89 555 4710';

/** International numbers only: a leading `+` and the country code. */
const PHONE_PATTERN = /^\+[1-9][\d\s()/-]{5,19}$/;

export function validPhone(value: string): boolean {
  const trimmed = value.trim();
  return PHONE_PATTERN.test(trimmed) && trimmed.replace(/\D/g, '').length >= 6;
}

/**
 * The number as the call shows it: country and area code, the rest hidden
 * but the last two digits (`+43 664 ••• ••18`). A number without a `+` keeps
 * its own prefix: no country code is made up for it.
 */
export function maskPhone(phone: string): string {
  const groups = phone.trim().split(/\s+/);
  if (groups.length < 3) {
    const plus = phone.trim().startsWith('+') ? '+' : '';
    const digits = phone.replace(/\D/g, '');
    return `${plus}${digits.slice(0, 2)} •••• ${digits.slice(-2)}`;
  }
  const kept = groups.slice(0, 2);
  const rest = groups.slice(2).join('');
  const shown = rest.slice(-2);
  const hidden = '•'.repeat(Math.max(rest.length - 2, 1));
  const masked =
    hidden.length > 3
      ? `${hidden.slice(0, 3)} ${hidden.slice(3)}${shown}`
      : `${hidden}${shown}`;
  return `${kept.join(' ')} ${masked}`;
}

/** The room identity of a phone participant: never a Macro user id. */
export function phoneIdentity(phone: string): string {
  return `phone|${phone.replace(/\D/g, '')}`;
}

export function phoneParticipantName(phone: string): string {
  return t('demoTelephony.phoneParticipant', { number: maskPhone(phone) });
}

/** The call record of the room, when the backend knows it. */
function recordGuest(
  store: DemoStore | undefined,
  room: Room,
  phone: string,
  name: string,
  leaving = false
): void {
  if (!store) return;
  const calls = commsTables(store).calls;
  const call = calls.get(room.name);
  if (!call) return;
  const id = phoneIdentity(phone);
  const at = new Date().toISOString();
  const others = call.guests.filter(
    (guest) => guest.id !== id || guest.leftAt !== null
  );
  const current = call.guests.find(
    (guest) => guest.id === id && guest.leftAt === null
  );
  const guests = leaving
    ? call.guests.map((guest) =>
        guest === current ? { ...guest, leftAt: at } : guest
      )
    : [...others, { id, displayName: name, phone, joinedAt: at, leftAt: null }];
  calls.update(call.id, { guests });
}

/** A caller joins the open call by phone. False without a live call. */
export function joinByPhone(
  store: DemoStore | undefined,
  phone: string
): boolean {
  const room = currentDemoRoom();
  if (!room) return false;
  const name = phoneParticipantName(phone);
  if (!room.joinByPhone(phoneIdentity(phone), name)) return false;
  recordGuest(store, room, phone, name);
  return true;
}

/** The phone participant hangs up. */
export function hangUpPhone(
  store: DemoStore | undefined,
  identity: string
): boolean {
  const room = currentDemoRoom();
  const participant = room?.remoteParticipants.get(identity);
  if (!room || !participant) return false;
  const phone = participant.identity.replace(/^phone\|/, '+');
  if (!room.hangUpPhone(identity)) return false;
  recordGuest(store, room, phone, participant.name, true);
  return true;
}

/** The next dial-in caller: one not in the call yet, in turn. */
export function nextDialInCaller(room: Room | undefined): string {
  const inCall = new Set(
    room?.phoneParticipants().map((participant) => participant.identity) ?? []
  );
  return (
    DEMO_DIAL_IN_CALLERS.find((phone) => !inCall.has(phoneIdentity(phone))) ??
    DEMO_DIAL_IN_CALLERS[0]
  );
}
