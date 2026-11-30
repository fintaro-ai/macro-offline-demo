/**
 * GraphQL shapes of the comms rows: Soup entities (`GraphqlSoupChannel`,
 * `GraphqlSoupChannelMessage` for threads, `GraphqlSoupCall`) and
 * `GraphqlNotification`. Entity objects carry `notifications` as a function
 * of the field's arguments, which both GraphQL and the Soup filter read.
 */
import type { DemoGraphqlContext } from '../../graphql/resolvers';
import type { DemoStore } from '../../store/store';
import {
  activeParticipants,
  type CallRow,
  type ChannelRow,
  channelDisplayName,
  commsTables,
  displayNameOf,
  isParticipant,
  type MessageRow,
  type NotificationRow,
  timeOf,
} from './model';

export type NotificationFilter = {
  states?: string[] | null;
  eventTypes?: string[] | null;
  topLevelMessagesOnly?: boolean | null;
  channelFeedOnly?: boolean | null;
};

/** A notification row as `GraphqlNotification`. */
export function gqlNotification(row: NotificationRow) {
  return {
    __typename: 'GraphqlNotification',
    id: row.id,
    eventType: row.eventType,
    entityType: row.entityType,
    targetEntityType: row.targetEntityType,
    entityId: row.entityId,
    sent: row.sent,
    state: row.state,
    createdAt: row.createdAt,
    viewedAt: row.viewedAt,
    updatedAt: row.updatedAt,
    senderId: row.senderId,
    metadata: row.metadata,
  };
}

const TOP_LEVEL_EVENTS = new Set(['channel_message_send', 'channel_mention']);

export function matchesNotificationFilter(
  row: NotificationRow,
  filter: NotificationFilter | null | undefined
): boolean {
  if (!filter) return true;
  if (filter.states?.length && !filter.states.includes(row.state)) return false;
  if (filter.eventTypes?.length && !filter.eventTypes.includes(row.eventType)) return false;
  if (filter.topLevelMessagesOnly) {
    if (!TOP_LEVEL_EVENTS.has(row.eventType) || row.threadId) return false;
  }
  if (filter.channelFeedOnly && row.eventType === 'channel_message_reaction') return false;
  return true;
}

/** The viewer's notifications about one entity, newest first. */
export function notificationsFor(
  store: DemoStore,
  userId: string,
  entityId: string,
  options: { threadId?: string } = {}
): NotificationRow[] {
  return commsTables(store)
    .notifications.list(
      (row) =>
        row.userId === userId &&
        row.entityId === entityId &&
        !row.clearedBy &&
        (options.threadId === undefined || row.threadId === options.threadId)
    )
    .sort((a, b) => timeOf(b.createdAt) - timeOf(a.createdAt) || b.id.localeCompare(a.id));
}

function notificationsEdge(store: DemoStore, userId: string, entityId: string, threadId?: string) {
  return (args: { filter?: NotificationFilter | null; limit?: number | null } = {}) => {
    const rows = notificationsFor(store, userId, entityId, { threadId }).filter((row) =>
      matchesNotificationFilter(row, args?.filter)
    );
    const limited = typeof args?.limit === 'number' ? rows.slice(0, args.limit) : rows;
    return limited.map(gqlNotification);
  };
}

export const GRAPHQL_CHANNEL_TYPE: Record<ChannelRow['channelType'], string> = {
  public: 'PUBLIC',
  private: 'PRIVATE',
  direct_message: 'DIRECT_MESSAGE',
  team: 'TEAM',
};

/** `GraphqlSoupChannelMessagePreview` of a message. */
export function messagePreview(message: MessageRow | undefined) {
  if (!message) return null;
  return {
    messageId: message.id,
    channelId: message.parentId,
    threadId: message.threadId,
    senderId: message.senderId,
    content: message.deletedAt ? '' : message.content,
    createdAt: message.createdAt,
    updatedAt: message.updatedAt,
    deletedAt: message.deletedAt,
    mentions: message.mentions.filter((m) => m.entity_type === 'user').map((m) => m.entity_id),
  };
}

/** The newest live message of a channel, optionally only top-level ones. */
export function latestMessage(
  store: DemoStore,
  channelId: string,
  topLevelOnly: boolean
): MessageRow | undefined {
  let latest: MessageRow | undefined;
  for (const message of commsTables(store).messages.list(
    (row) => row.parentType === 'channel' && row.parentId === channelId && !row.deletedAt
  )) {
    if (topLevelOnly && message.threadId) continue;
    if (!latest || timeOf(message.createdAt) > timeOf(latest.createdAt)) latest = message;
  }
  return latest;
}

export function channelEntity(store: DemoStore, channel: ChannelRow, viewer: string) {
  const latest = latestMessage(store, channel.id, false);
  const latestRoot = latestMessage(store, channel.id, true);
  const updatedAt =
    latest && timeOf(latest.createdAt) > timeOf(channel.updatedAt) ? latest.createdAt : channel.updatedAt;
  const participants = channel.participants.map((participant) => ({
    channelId: channel.id,
    userId: participant.userId,
    role: participant.role.toUpperCase(),
    joinedAt: participant.joinedAt,
    leftAt: participant.leftAt,
  }));
  const viewedAt = channel.viewedAt[viewer] ?? null;
  return {
    __typename: 'GraphqlSoupChannel',
    id: channel.id,
    entityType: 'CHANNEL',
    cacheProjection: null,
    displayName: channelDisplayName(channel, viewer),
    // The server names DMs and unnamed group chats after the other people.
    name: channel.name ?? channelDisplayName(channel, viewer),
    channelType: GRAPHQL_CHANNEL_TYPE[channel.channelType],
    ownerId: channel.ownerId,
    organizationId: channel.teamId ? '1' : null,
    teamId: channel.teamId,
    autoJoinTeam: channel.autoJoinTeam,
    agentDm: null,
    createdAt: channel.createdAt,
    updatedAt,
    viewedAt,
    interactedAt: channel.interactedAt[viewer] ?? null,
    isParticipant: isParticipant(channel, viewer),
    participantCount: activeParticipants(channel).length,
    participantIds: activeParticipants(channel).map((participant) => participant.userId),
    participants,
    botParticipants: [],
    latestMessage: messagePreview(latest),
    latestNonThreadMessage: messagePreview(latestRoot),
    properties: [],
    isFavorited: false,
    viewerPermission: null,
    frecencyScore: frecency(store, channel, viewer),
    metadata: {
      ownerId: channel.ownerId,
      ownerType: null,
      parent: null,
      createdAt: channel.createdAt,
      updatedAt,
      viewedAt,
      deletedAt: channel.deletedAt ?? null,
    },
    deletedAt: channel.deletedAt ?? null,
    activity: () => [],
    notifications: notificationsEdge(store, viewer, channel.id),
  };
}

/** Busy channels the viewer reads often rank first in Quick Access. */
function frecency(store: DemoStore, channel: ChannelRow, viewer: string): number {
  const viewed = timeOf(channel.viewedAt[viewer]);
  if (!viewed) return 0;
  const ageDays = Math.max(0, (Date.now() - viewed) / 86_400_000);
  const own = commsTables(store).messages.count(
    (row) => row.parentId === channel.id && row.senderId === viewer
  );
  return Math.round((10 + own) * Math.exp(-ageDays / 7) * 100) / 100;
}

/** A thread root as `GraphqlSoupChannelMessage` (the threads rail, Home). */
export function threadEntity(store: DemoStore, root: MessageRow, viewer: string) {
  const replies = commsTables(store).messages.list(
    (row) => row.threadId === root.id && !row.deletedAt
  );
  const latestReply = replies.reduce<string>(
    (latest, row) => (timeOf(row.createdAt) > timeOf(latest) ? row.createdAt : latest),
    root.createdAt
  );
  const channel = commsTables(store).channels.get(root.parentId);
  return {
    __typename: 'GraphqlSoupChannelMessage',
    id: root.id,
    entityType: 'CHANNEL_MESSAGE',
    cacheProjection: null,
    displayName: channel ? channelDisplayName(channel, viewer) : null,
    content: root.deletedAt ? '' : root.content,
    channelId: root.parentId,
    senderId: root.senderId,
    createdAt: root.createdAt,
    updatedAt: latestReply,
    effectiveUpdatedAt: latestReply,
    replyCount: replies.length,
    properties: [],
    isFavorited: false,
    viewerPermission: null,
    frecencyScore: null,
    participants: [root.senderId, ...replies.map((reply) => reply.senderId)],
    metadata: {
      ownerId: root.senderId,
      ownerType: null,
      parent: null,
      createdAt: root.createdAt,
      updatedAt: latestReply,
      viewedAt: null,
      deletedAt: root.deletedAt,
    },
    deletedAt: root.deletedAt,
    threadId: root.id,
    activity: () => [],
    notifications: notificationsEdge(store, viewer, root.parentId, root.id),
  };
}

export function callStatusOf(call: CallRow, viewer: string): 'ATTENDED' | 'MISSED' | 'UNATTENDED' {
  if (call.participants.some((participant) => participant.userId === viewer)) return 'ATTENDED';
  if (call.invitees.includes(viewer)) return 'MISSED';
  return 'UNATTENDED';
}

export function callDurationMs(call: CallRow): number | null {
  if (!call.endedAt) return null;
  return Math.max(0, timeOf(call.endedAt) - timeOf(call.startedAt));
}

export function callName(store: DemoStore, call: CallRow, viewer: string): string | null {
  if (call.customName) return call.customName;
  const channel = call.channelId ? commsTables(store).channels.get(call.channelId) : undefined;
  return channel ? channelDisplayName(channel, viewer) : null;
}

export function callEntity(store: DemoStore, call: CallRow, viewer: string) {
  const channel = call.channelId ? commsTables(store).channels.get(call.channelId) : undefined;
  const status = callStatusOf(call, viewer);
  const updatedAt = call.endedAt ?? call.startedAt;
  return {
    __typename: 'GraphqlSoupCall',
    id: call.id,
    entityType: 'CALL',
    cacheProjection: null,
    displayName: callName(store, call, viewer),
    name: callName(store, call, viewer),
    channelId: call.channelId,
    channelName: channel ? channelDisplayName(channel, viewer) : null,
    createdBy: call.createdBy,
    customName: call.customName,
    summary: call.summary,
    startedAt: call.startedAt,
    endedAt: call.endedAt,
    durationMs: callDurationMs(call),
    isActive: call.isActive,
    status,
    attended: status === 'ATTENDED',
    participantCount: call.participants.length + call.guests.length,
    participantIds: call.participants.map((participant) => participant.userId),
    participants: call.participants.map((participant) => ({
      __typename: 'GraphqlSoupCallParticipant',
      ...participant,
    })),
    guests: call.guests.map((guest) => ({ __typename: 'GraphqlSoupCallGuest', ...guest })),
    properties: [],
    isFavorited: false,
    viewerPermission: null,
    frecencyScore: null,
    createdAt: call.startedAt,
    updatedAt,
    viewedAt: null,
    ownerId: call.createdBy,
    speakers: [...new Set(call.transcript.map((segment) => segment.speakerId))],
    metadata: {
      ownerId: call.createdBy,
      ownerType: null,
      parent: null,
      createdAt: call.startedAt,
      updatedAt,
      viewedAt: null,
      deletedAt: null,
    },
    activity: () => [],
    notifications: notificationsEdge(store, viewer, call.id),
  };
}

export function senderName(userId: string | null | undefined): string {
  return displayNameOf(userId);
}

export type EntityResolver = (
  entityType: string,
  entityId: string,
  context: DemoGraphqlContext
) => Record<string, unknown> | null;
