import type { DirectoryChannel } from '@queries/channel/directory-core';
import { describe, expect, it } from 'vitest';
import {
  agentPrefixed,
  agentWrote,
  buildRooms,
  newDirectRoomId,
  newDirectRoomPeer,
  plainPreview,
  type RoomPeople,
} from './rooms';

function channel(
  id: string,
  type: DirectoryChannel['channelType'],
  members: string[],
  extra: Partial<DirectoryChannel> = {}
): DirectoryChannel {
  return {
    id,
    name: id,
    channelType: type,
    ownerId: members[0] ?? 'me',
    organizationId: null,
    teamId: null,
    autoJoinTeam: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    viewedAt: null,
    interactedAt: null,
    isParticipant: true,
    frecencyScore: null,
    participants: members.map((userId) => ({
      userId,
      role: 'member',
      joinedAt: '2026-01-01T00:00:00Z',
      leftAt: null,
    })),
    botParticipants: [],
    agentDm: null,
    latestMessage: null,
    latestNonThreadMessage: null,
    ...extra,
  };
}

const PEOPLE: RoomPeople = {
  viewerId: 'me',
  agents: [{ userId: 'agent-1', name: 'Sales agent' }],
  teammates: ['anna', 'ben'],
  isAgent: (id) => id.startsWith('agent'),
  workspaceAgents: [{ id: 'pc-1', name: 'Project agent', raum: 'private-1' }],
};

describe('buildRooms', () => {
  it('groups team rooms, agents and direct messages in order', () => {
    const rooms = buildRooms(
      [
        channel('dm-anna', 'direct_message', ['me', 'anna']),
        channel('sales', 'team', ['me', 'anna']),
        channel('private-1', 'private', ['me']),
      ],
      PEOPLE,
      (id) => id.toUpperCase()
    );
    expect(rooms.map((room) => [room.kind, room.id])).toEqual([
      ['team', 'sales'],
      ['agent', newDirectRoomId('agent-1')],
      ['agent', 'private-1'],
      ['direct', 'dm-anna'],
      ['direct', newDirectRoomId('ben')],
    ]);
    expect(rooms.find((room) => room.id === 'private-1')?.name).toBe(
      'Project agent'
    );
  });

  it('uses the direct message with an agent as its room', () => {
    const rooms = buildRooms(
      [channel('dm-agent', 'direct_message', ['me', 'agent-1'])],
      PEOPLE,
      (id) => id
    );
    const agent = rooms.find((room) => room.peerId === 'agent-1');
    expect(agent).toMatchObject({ id: 'dm-agent', kind: 'agent' });
    expect(agent?.name).toBe('Sales agent');
  });

  it('starts a new agent room when the remembered one is not listed', () => {
    const rooms = buildRooms([], PEOPLE, (id) => id);
    expect(rooms.find((room) => room.agentId === 'pc-1')?.id).toBe(
      'new-agent:pc-1'
    );
  });

  it('names an agent as the sender only in its private room', () => {
    const latestNonThreadMessage = {
      messageId: 'm-1',
      threadId: null,
      senderId: 'anna',
      content: '[Project agent] Done.',
      createdAt: '2026-01-02T00:00:00Z',
      updatedAt: '2026-01-02T00:00:00Z',
      deletedAt: null,
      mentions: [],
    };
    const rooms = buildRooms(
      [
        channel('private-1', 'private', ['me'], {
          latestNonThreadMessage: { ...latestNonThreadMessage, senderId: 'me' },
        }),
        channel('sales', 'team', ['me', 'anna'], { latestNonThreadMessage }),
      ],
      PEOPLE,
      (id) => id
    );
    expect(rooms.find((room) => room.id === 'private-1')?.latest).toMatchObject(
      { senderName: 'Project agent', text: 'Done.' }
    );
    expect(rooms.find((room) => room.id === 'sales')?.latest).toMatchObject({
      senderName: undefined,
      text: '[Project agent] Done.',
    });
  });
});

describe('room helpers', () => {
  it('reads the person of a room not yet in Macro', () => {
    expect(newDirectRoomPeer(newDirectRoomId('anna'))).toBe('anna');
    expect(newDirectRoomPeer('channel-id')).toBeUndefined();
  });

  it('previews a message as plain text with mentions', () => {
    const mention =
      '<m-user-mention>{"userId":"x","displayName":"Anna Berg"}</m-user-mention>';
    expect(plainPreview(`**Hi** ${mention}, see [the doc](http://x)`)).toBe(
      'Hi @Anna Berg, see the doc'
    );
  });

  it('reads an agent message written over the person account', () => {
    expect(agentPrefixed('[Project agent] Task created.')).toEqual({
      name: 'Project agent',
      text: 'Task created.',
    });
    expect(agentPrefixed('plain text')).toBeUndefined();
  });

  it('honours the agent prefix only from the viewer in a private agent room', () => {
    const text = '[Project agent] Task created.';
    expect(agentWrote(text, 'me', 'me', true)?.name).toBe('Project agent');
    expect(agentWrote(text, 'anna', 'me', true)).toBeUndefined();
    expect(agentWrote(text, 'me', 'me', false)).toBeUndefined();
  });
});
