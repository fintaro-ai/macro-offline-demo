/**
 * A channel's room answers who is in it before the viewer joins: the call
 * record and the active-call summary both report the people the room holds,
 * not only those who joined through the API.
 *
 *   bunx vitest run --project demo src/demo/handlers/channels-calls-notifications
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { seedWorld } from '../../seed';
import '../../seed/auth';
import '../../seed/channels-calls-notifications';
import { handleDemoRequest } from '../../runtime/router';
import { setDemoStore } from '../../store/current';
import { DemoStore } from '../../store/store';
import { startCall } from './calls';
import './index';
import { commsTables, viewerId } from './model';

type RecordReply = {
  callId: string;
  isActive: boolean;
  participants: { userId: string; joinedAt: string; leftAt: string | null }[];
};

describe('a room before the viewer joins', () => {
  const store = new DemoStore('de');

  beforeAll(async () => {
    setDemoStore(store);
    await store.load({
      locale: 'de',
      version: 41_208,
      seed: seedWorld,
      hooks: [],
    });
  }, 120_000);

  const get = async <T>(path: string): Promise<T> => {
    const response = await handleDemoRequest(
      new Request(`https://demo.invalid${path}`)
    );
    expect(response.status).toBe(200);
    return (await response.json()) as T;
  };

  const liveCall = () =>
    commsTables(store).calls.list(
      (call) => call.isActive && !!call.channelId
    )[0]!;

  it('lists everyone in the room in the call record', async () => {
    const call = liveCall();
    const inRoom = [
      ...new Set([call.createdBy, ...(call.liveColleagues ?? [])]),
    ].sort();

    const record = await get<RecordReply>(`/dss/call/record/${call.id}`);

    expect(record.isActive).toBe(true);
    expect(
      record.participants
        .filter((participant) => !participant.leftAt)
        .map((participant) => participant.userId)
        .sort()
    ).toEqual(inRoom);
    // The viewer is watching from outside, not in the room.
    expect(inRoom).not.toContain(viewerId(store));
  });

  it('counts the same people in the channel summary', async () => {
    const call = liveCall();
    const summary = await get<{ participantCount: number }>(
      `/dss/call/${call.channelId}/active`
    );
    const record = await get<RecordReply>(`/dss/call/record/${call.id}`);

    expect(summary.participantCount).toBe(
      record.participants.filter((participant) => !participant.leftAt).length
    );
  });

  it('answers for a room opened by somebody else, with no join', async () => {
    const channel = commsTables(store).channels.list(
      (row) =>
        row.channelType !== 'direct_message' &&
        row.participants.length > 2 &&
        !commsTables(store).calls.list(
          (call) => call.isActive && call.channelId === row.id
        ).length
    )[0]!;
    const others = channel.participants
      .map((participant) => participant.userId)
      .filter((id) => id !== viewerId(store));
    const [host, guest] = others;

    const call = startCall(store, channel.id, host!, { colleagues: [guest!] });
    const record = await get<RecordReply>(`/dss/call/record/${call.id}`);

    expect(
      record.participants.map((participant) => participant.userId).sort()
    ).toEqual([host!, guest!].sort());
    // Nothing was written: the record read must not join the viewer.
    expect(
      commsTables(store)
        .calls.get(call.id)!
        .participants.map((participant) => participant.userId)
    ).toEqual([host!]);
  });
});
