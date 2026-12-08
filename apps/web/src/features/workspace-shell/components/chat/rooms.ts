/**
 * The rooms of the communication page, from the viewer's Macro channels:
 * channels of the team and the company are team rooms, a direct message with
 * an agent of the team is that agent's room, every other direct message is a
 * direct room. Agents and teammates without a conversation yet get a room
 * that becomes a Macro direct message with the first message sent there.
 */
import type { DirectoryChannel } from '@queries/channel/directory-core';
import { match } from 'ts-pattern';

/** The assistant's own room: questions to the brain. */
export const ASSISTANT_ROOM = 'assistant';

/** A room not yet in Macro: the conversation with this person or agent. */
const NEW_DIRECT_PREFIX = 'new-dm:';

/** An agent of the digital team without a room yet; the first task makes one. */
const NEW_AGENT_PREFIX = 'new-agent:';

export function isNewAgentRoom(roomId: string): boolean {
  return roomId.startsWith(NEW_AGENT_PREFIX);
}

export type RoomKind = 'team' | 'agent' | 'direct';

export type ChatRoom = {
  /** The Macro channel id, or `new-dm:<user id>` before the first message. */
  id: string;
  kind: RoomKind;
  name: string;
  /** The other person or agent of a direct room. */
  peerId?: string;
  /** The digital team's agent of a room in a private channel. */
  agentId?: string;
  latest?: {
    senderId: string;
    /** Set when an agent wrote over the person's account. */
    senderName?: string;
    text: string;
    at: string;
  };
};

export type RoomPeople = {
  viewerId: string | undefined;
  /** The team's agents (Macro agent teammates), in the team's order. */
  agents: readonly { userId: string; name: string }[];
  /** The teammates who are people. */
  teammates: readonly string[];
  /** Whether a user is an agent account (Macro's name store knows). */
  isAgent: (userId: string) => boolean;
  /**
   * The digital team's agents that are not Macro teammates, with their
   * private room once they have one.
   */
  workspaceAgents: readonly { id: string; name: string; raum?: string }[];
};

export function newDirectRoomId(userId: string): string {
  return `${NEW_DIRECT_PREFIX}${userId}`;
}

/** The person or agent of a room not yet in Macro. */
export function newDirectRoomPeer(roomId: string): string | undefined {
  return roomId.startsWith(NEW_DIRECT_PREFIX)
    ? roomId.slice(NEW_DIRECT_PREFIX.length)
    : undefined;
}

const sameId = (a: string | undefined, b: string | undefined) =>
  !!a && !!b && a.toLowerCase() === b.toLowerCase();

function peerOf(
  channel: DirectoryChannel,
  viewerId: string | undefined
): string | undefined {
  return channel.participants.find(
    (participant) =>
      !participant.leftAt && !sameId(participant.userId, viewerId)
  )?.userId;
}

const MENTION = /<m-user-mention>(\{[^<]*?\})<\/m-user-mention>/g;

/** An agent's message written over the person's account: „[Name] text“. */
const AGENT_PREFIX = /^\[([^\]\n]{1,60})\] /;

/** The agent's name and the text of such a message, if it is one. */
export function agentPrefixed(
  content: string
): { name: string; text: string } | undefined {
  const found = content.match(AGENT_PREFIX);
  return found?.[1]
    ? { name: found[1], text: content.slice(found[0].length) }
    : undefined;
}

/** A message as one line of plain text: mentions as „@Name“, no Markdown. */
export function plainPreview(content: string, max = 140): string {
  return content
    .replace(MENTION, (_, json: string) => {
      try {
        const data = JSON.parse(json) as { displayName?: string };
        return data.displayName ? `@${data.displayName}` : '';
      } catch {
        return '';
      }
    })
    .replace(/<[^>]+>/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_~`>#]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/**
 * Whether a message is an agent's written over the viewer's account: only in
 * the viewer's own private agent room and only from the viewer, so nobody
 * else can pose as an agent by typing „[Name] “.
 */
export function agentWrote(
  content: string,
  senderId: string,
  viewerId: string | undefined,
  privateAgentRoom: boolean
): { name: string; text: string } | undefined {
  if (!privateAgentRoom || !sameId(senderId, viewerId)) return undefined;
  return agentPrefixed(content);
}

function latestOf(
  channel: DirectoryChannel,
  viewerId: string | undefined,
  privateAgentRoom: boolean
): ChatRoom['latest'] {
  const message = channel.latestNonThreadMessage;
  if (!message || message.deletedAt) return undefined;
  const agent = agentWrote(
    message.content,
    message.senderId,
    viewerId,
    privateAgentRoom
  );
  const text = plainPreview(agent?.text ?? message.content);
  if (!text) return undefined;
  return {
    senderId: message.senderId,
    senderName: agent?.name,
    text,
    at: message.createdAt,
  };
}

function roomOf(channel: DirectoryChannel, people: RoomPeople): ChatRoom {
  const workspaceAgent = people.workspaceAgents.find(
    (agent) => agent.raum === channel.id
  );
  const latest = latestOf(channel, people.viewerId, !!workspaceAgent);
  if (workspaceAgent)
    return {
      id: channel.id,
      kind: 'agent',
      name: workspaceAgent.name,
      agentId: workspaceAgent.id,
      latest,
    };
  if (channel.channelType !== 'direct_message') {
    return {
      id: channel.id,
      kind: 'team',
      name: channel.agentDm?.name ?? channel.name ?? '',
      latest,
    };
  }
  const peerId = peerOf(channel, people.viewerId);
  const agent = people.agents.find((item) => sameId(item.userId, peerId));
  const isAgent =
    !!agent || !!channel.agentDm || (!!peerId && people.isAgent(peerId));
  return {
    id: channel.id,
    kind: isAgent ? 'agent' : 'direct',
    name: agent?.name ?? channel.agentDm?.name ?? channel.name ?? '',
    peerId,
    latest,
  };
}

/**
 * Team rooms first (as Macro orders them, newest first), then the agents in
 * the team's order, then direct messages, then teammates without one yet.
 */
export function buildRooms(
  channels: readonly DirectoryChannel[],
  people: RoomPeople,
  nameOf: (userId: string) => string
): ChatRoom[] {
  const rooms = channels
    .filter((channel) => channel.isParticipant)
    .map((channel) => roomOf(channel, people));
  const hasRoom = (userId: string) =>
    rooms.some((room) => sameId(room.peerId, userId));

  const agentRooms = people.agents.map(
    (agent): ChatRoom =>
      rooms.find(
        (room) => room.kind === 'agent' && sameId(room.peerId, agent.userId)
      ) ?? {
        id: newDirectRoomId(agent.userId),
        kind: 'agent',
        name: agent.name,
        peerId: agent.userId,
      }
  );
  // A remembered room the viewer is no longer in is not theirs: the agent
  // starts over with a new room.
  const workspaceAgentRooms = people.workspaceAgents.map(
    (agent): ChatRoom =>
      rooms.find((room) => room.id === agent.raum) ?? {
        id: `${NEW_AGENT_PREFIX}${agent.id}`,
        kind: 'agent',
        name: agent.name,
        agentId: agent.id,
      }
  );
  const otherAgentRooms = rooms.filter(
    (room) =>
      room.kind === 'agent' &&
      !agentRooms.includes(room) &&
      !workspaceAgentRooms.includes(room)
  );
  const newDirectRooms = people.teammates
    .filter((userId) => !sameId(userId, people.viewerId) && !hasRoom(userId))
    .map(
      (userId): ChatRoom => ({
        id: newDirectRoomId(userId),
        kind: 'direct',
        name: nameOf(userId),
        peerId: userId,
      })
    );
  return [
    ...rooms.filter((room) => room.kind === 'team'),
    ...agentRooms,
    ...workspaceAgentRooms,
    ...otherAgentRooms,
    ...rooms.filter((room) => room.kind === 'direct'),
    ...newDirectRooms,
  ];
}

/** The rooms of one kind, for a group of the list. */
export function roomsOfKind(rooms: readonly ChatRoom[], kind: RoomKind) {
  return rooms.filter((room) => room.kind === kind);
}

export const ROOM_KINDS: readonly RoomKind[] = ['team', 'agent', 'direct'];

export function roomKindLabelKey(kind: RoomKind) {
  return match(kind)
    .with('team', () => 'workspaceChat.groupTeam' as const)
    .with('agent', () => 'workspaceChat.groupAgents' as const)
    .with('direct', () => 'workspaceChat.groupDirect' as const)
    .exhaustive();
}
