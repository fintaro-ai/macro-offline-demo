/**
 * The phone simulation in an open Macro call: numbers, masking, and a caller
 * dialing in and hanging up in the call's fake LiveKit room and record.
 *
 *   bunx vitest run --project demo src/demo/telephony/phone.test.ts
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  currentDemoRoom,
  ParticipantKind,
  Room,
  RoomEvent,
} from '../handlers/channels-calls-notifications/livekit/fake-livekit';
import {
  type CallRow,
  commsTables,
} from '../handlers/channels-calls-notifications/model';
import { seedWorld } from '../seed';
import '../seed/auth';
import { setDemoStore } from '../store/current';
import { DemoStore } from '../store/store';
import {
  DEMO_DIAL_IN_CALLERS,
  hangUpPhone,
  joinByPhone,
  maskPhone,
  nextDialInCaller,
  phoneIdentity,
  validPhone,
} from './phone';

const store = new DemoStore('en');
const CALL_ID = 'call-phone-test';

beforeAll(async () => {
  setDemoStore(store);
  await store.load({
    locale: 'en',
    version: 9015,
    seed: seedWorld,
    hooks: [],
  });
  const row: CallRow = {
    id: CALL_ID,
    channelId: null,
    customName: null,
    createdBy: 'viewer',
    startedAt: new Date().toISOString(),
    endedAt: null,
    isActive: true,
    participants: [],
    guests: [],
    invitees: [],
    declinedBy: [],
    summary: null,
    transcript: [],
    shareWithTeam: false,
    discussion: 'call_chat',
    meetingId: null,
    recording: false,
    liveColleagues: [],
  };
  commsTables(store).calls.insert(row);
});

function ticket(callId: string): string {
  const json = JSON.stringify({
    callId,
    identity: 'viewer',
    name: 'Viewer',
    colleagues: [],
  });
  return `demo.${btoa(json)}`;
}

async function openRoom(): Promise<Room> {
  const room = new Room();
  await room.connect('wss://demo.invalid', ticket(CALL_ID));
  return room;
}

describe('numbers', () => {
  it('accepts phone numbers and nothing else', () => {
    expect(validPhone('+43 1 555 0100')).toBe(true);
    expect(validPhone('+49 (89) 555-4710')).toBe(true);
    // National numbers lack the country code the fields ask for.
    expect(validPhone('(089) 555-4710')).toBe(false);
    expect(validPhone('0664 1234567')).toBe(false);
    expect(validPhone('06641234567')).toBe(false);
    expect(validPhone('+0664 1234567')).toBe(false);
    expect(validPhone('12')).toBe(false);
    expect(validPhone('call me')).toBe(false);
  });

  it('hides all but the country and area code and the last two digits', () => {
    expect(maskPhone('+43 664 555 3318')).toBe('+43 664 ••• ••18');
    expect(maskPhone('+49 89 555 0177')).toBe('+49 89 ••• ••77');
    expect(maskPhone('+4366455533')).toBe('+43 •••• 33');
  });

  it('adds no country code to a national number', () => {
    expect(maskPhone('06641234567')).toBe('06 •••• 67');
  });

  it('names a phone participant by digits, never by a user id', () => {
    expect(phoneIdentity('+43 664 555 3318')).toBe('phone|436645553318');
  });
});

describe('in an open call', () => {
  let room: Room | undefined;
  afterEach(() => {
    room?.disconnect();
    room = undefined;
  });

  it('does nothing without a call', () => {
    expect(currentDemoRoom()).toBeUndefined();
    expect(joinByPhone(store, DEMO_DIAL_IN_CALLERS[0])).toBe(false);
  });

  it('lets a caller dial in without a camera, masked, and hang up', async () => {
    room = await openRoom();
    expect(currentDemoRoom()).toBe(room);
    const joined: string[] = [];
    room.on(
      RoomEvent.ParticipantConnected,
      (participant: { identity: string }) => joined.push(participant.identity)
    );
    const caller = nextDialInCaller(room);
    expect(joinByPhone(store, caller)).toBe(true);
    // The same caller cannot join twice; the next one is someone else.
    expect(joinByPhone(store, caller)).toBe(false);
    expect(nextDialInCaller(room)).not.toBe(caller);

    const identity = phoneIdentity(caller);
    const participant = room.remoteParticipants.get(identity);
    expect(participant?.kind).toBe(ParticipantKind.SIP);
    expect(participant?.name).toBe(`Phone ${maskPhone(caller)}`);
    expect(participant?.name).not.toContain(caller.slice(-4));
    expect(
      [...(participant?.trackPublications.values() ?? [])].map(
        (publication) => publication.source
      )
    ).toEqual(['microphone']);
    expect(room.phoneParticipants()).toHaveLength(1);
    expect(joined).toContain(identity);

    const guest = commsTables(store).calls.get(CALL_ID)?.guests[0];
    expect(guest).toMatchObject({ id: identity, phone: caller, leftAt: null });

    expect(hangUpPhone(store, identity)).toBe(true);
    expect(room.remoteParticipants.has(identity)).toBe(false);
    expect(
      commsTables(store).calls.get(CALL_ID)?.guests[0]?.leftAt
    ).toBeTruthy();
    // Only phone participants hang up this way.
    expect(hangUpPhone(store, identity)).toBe(false);
  });

  it('forgets the call once it ends', async () => {
    room = await openRoom();
    room.disconnect();
    expect(currentDemoRoom()).toBeUndefined();
  });
});
