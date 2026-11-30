import { GRAPHQL_CHANNEL_TYPE } from './entities';
import {
  type ChannelRow,
  type MessageRow,
  channelDisplayName,
  isParticipant,
  plainText,
} from './model';
import { type NewNotification, notificationSender } from './notify';

/** The notification a colleague's message produces for a participating viewer. */
export function channelPostNotification(
  row: MessageRow,
  channel: ChannelRow,
  viewer: string,
  thread?: { rootSenderId: string | null; participates: boolean }
): NewNotification | undefined {
  if (row.senderId === viewer || !isParticipant(channel, viewer)) return;
  const mentioned = row.mentions.some(
    (mention) => mention.entity_id === viewer
  );
  const base = {
    userId: viewer,
    entityType: 'CHANNEL',
    entityId: channel.id,
    senderId: row.senderId,
    createdAt: row.createdAt,
    threadId: row.threadId,
    messageId: row.id,
  };
  const channelType = GRAPHQL_CHANNEL_TYPE[channel.channelType];
  const channelName = channelDisplayName(channel, viewer);
  const content = plainText(row.content);
  const hasAttachments = row.attachments.length > 0;
  if (mentioned) {
    return {
      ...base,
      eventType: 'channel_mention',
      metadata: {
        __typename: 'GraphqlChannelMentionMetadata',
        messageId: row.id,
        messageContent: content,
        hasAttachments,
        threadId: row.threadId,
        channelType,
        channelName,
        ...notificationSender(row.senderId),
      },
    };
  }
  if (row.threadId) {
    if (!thread?.participates) return;
    return {
      ...base,
      eventType: 'channel_message_reply',
      metadata: {
        __typename: 'GraphqlChannelReplyMetadata',
        threadId: row.threadId,
        messageId: row.id,
        userId: row.senderId,
        messageContent: content,
        hasAttachments,
        threadParentSenderId: thread.rootSenderId,
        channelType,
        channelName,
        ...notificationSender(row.senderId),
      },
    };
  }
  return {
    ...base,
    eventType: 'channel_message_send',
    metadata: {
      __typename: 'GraphqlChannelMessageSendMetadata',
      sender: row.senderId,
      messageContent: content,
      messageId: row.id,
      hasAttachments,
      channelType,
      channelName,
      ...notificationSender(row.senderId),
    },
  };
}
