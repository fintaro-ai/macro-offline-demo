/**
 * Calling the page's call agent from the user card and Cmd+K. The DM and the
 * call's start are the product's own; these tests pin what the demo adds.
 *
 *   bunx vitest run --project demo src/demo/agent/call/call-person.test.ts
 */
import { okAsync } from 'neverthrow';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Found = { channelId: string | undefined; source: 'directory' | undefined };
const found = (channelId: string | undefined) =>
  okAsync<Found, unknown>({
    channelId,
    source: channelId ? 'directory' : undefined,
  });

const joinChannelCall = vi.fn(async (_channelId: string, _intent: unknown) => {
  return undefined;
});
const existingDirectMessage = vi.fn((_viewer: string, _recipient: string) =>
  found('dm-kira')
);

vi.mock('@channel/Call/join-channel-call', () => ({
  joinChannelCall: (channelId: string, intent: unknown) =>
    joinChannelCall(channelId, intent),
}));
vi.mock('@queries/channel/get-or-create-dm', () => ({
  existingDirectMessage: (viewer: string, recipient: string) =>
    existingDirectMessage(viewer, recipient),
}));

const { callPerson, callPersonCommand } = await import('./call-person');
const { demoCallableUser, demoCallableUsers, setDemoCallableUsers } =
  await import('../../settings/access');

const KIRA = { id: 'macro|kira@call-agents.demo.invalid', name: 'Kira' };

describe('calling a person from the demo', () => {
  beforeEach(() => {
    joinChannelCall.mockClear();
    existingDirectMessage.mockClear();
    setDemoCallableUsers([]);
  });

  it('opens the DM, then starts the call the way its Call button does', async () => {
    const openDm = vi.fn(async () => undefined);
    await callPerson({ viewerId: 'me', openDm }, KIRA.id, {
      preferNewSplit: true,
    });
    expect(openDm).toHaveBeenCalledWith(KIRA.id, { preferNewSplit: true });
    expect(joinChannelCall).toHaveBeenCalledWith('dm-kira', { kind: 'start' });
  });

  it('starts no call in a DM that does not exist yet', async () => {
    existingDirectMessage.mockReturnValueOnce(found(undefined));
    const openDm = vi.fn(async () => undefined);
    await callPerson({ viewerId: 'me', openDm }, KIRA.id);
    expect(openDm).toHaveBeenCalledTimes(1);
    expect(joinChannelCall).not.toHaveBeenCalled();
  });

  it('does nothing for the viewer or without a viewer', async () => {
    const openDm = vi.fn(async () => undefined);
    await callPerson({ viewerId: 'me', openDm }, 'me');
    await callPerson({ viewerId: undefined, openDm }, KIRA.id);
    expect(openDm).not.toHaveBeenCalled();
    expect(joinChannelCall).not.toHaveBeenCalled();
  });

  it('knows the call agent only while the page has one', () => {
    expect(demoCallableUser(KIRA.id)).toBe(false);
    expect(demoCallableUsers()).toEqual([]);
    setDemoCallableUsers([KIRA]);
    expect(demoCallableUser(KIRA.id)).toBe(true);
    expect(demoCallableUser('macro|someone@example.com')).toBe(false);
    expect(demoCallableUser(undefined)).toBe(false);
    setDemoCallableUsers([]);
    expect(demoCallableUser(KIRA.id)).toBe(false);
  });

  it('lists the Cmd+K command only while a call agent is callable', () => {
    const call = vi.fn(async () => undefined);
    const close = vi.fn();
    const command = callPersonCommand(call, close);
    expect(command.enabled?.()).toBe(false);
    setDemoCallableUsers([KIRA]);
    expect(command.enabled?.()).toBe(true);
    command.keyDownHandler?.();
    expect(close).toHaveBeenCalledTimes(1);
    expect(call).toHaveBeenCalledWith(KIRA.id);
  });
});
