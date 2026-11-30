/**
 * Seeds the comms domain: Alpenblick's channels, DMs and group chats with
 * their messages, threads and reactions; Lena's notifications derived from
 * them (unread after her last visit), her mutes and sidebar sections, a
 * request to join; call records with transcripts and summaries; meetings;
 * and the linked WhatsApp account with its chats.
 */
import {
  type AccessRequestRow,
  type ActivityRow,
  COMMS_TABLES,
  type ChannelRow,
  type MessageRow,
  type NotificationRow,
  type SectionRow,
  type UnsubscribeRow,
  userMention,
} from '../handlers/channels-calls-notifications/model';
import { seedCalls } from './channels-calls-notifications/calls';
import {
  SEED_CHANNELS,
  SEED_MUTES,
  SEED_SECTIONS,
  type SeedChannel,
  type SeedMessage,
} from './channels-calls-notifications/channels';
import { seedExternal } from './channels-calls-notifications/external';
import { docMention, resolveSeedTime } from './channels-calls-notifications/shared';
import { type DemoSeedContext, registerSeed } from './registry';
import { DEMO_PEOPLE, type DemoPerson } from './world';

const GRAPHQL_TYPE = { public: 'PUBLIC', private: 'PRIVATE', direct_message: 'DIRECT_MESSAGE', team: 'TEAM' } as const;

function personByKey(key: string): DemoPerson {
  return DEMO_PEOPLE.find((person) => person.key === key) ?? DEMO_PEOPLE[0]!;
}

function renderText(text: string, ctx: DemoSeedContext): string {
  return text
    .replace(/\{@([a-z]+)\}/g, (_all, key: string) => userMention(personByKey(key).userId))
    .replace(/\{doc:([a-z0-9-]+)\}/g, (_all, key: string) => docMention(key, ctx));
}

function plain(content: string): string {
  return content
    .replace(/<m-user-mention>(\{[^<]*?\})<\/m-user-mention>/g, (_all, json: string) => `@${(JSON.parse(json) as { displayName: string }).displayName}`)
    .replace(/<m-document-mention>(\{[^<]*?\})<\/m-document-mention>/g, (_all, json: string) => (JSON.parse(json) as { documentName: string }).documentName)
    .slice(0, 280);
}

export function channelId(ctx: Pick<DemoSeedContext, 'ids'>, key: string): string {
  return ctx.ids.uuid(`channel:${key}`);
}

registerSeed(
  'channels-calls-notifications',
  (world, ctx) => {
    const lena = ctx.people[0]!;
    const teamId = ctx.ids.uuid(`team:${ctx.team.key}`);
    const now = ctx.now.getTime();
    const channels: Record<string, ChannelRow> = {};
    const messages: Record<string, MessageRow> = {};
    const notifications: Record<string, NotificationRow> = {};
    const activities: Record<string, ActivityRow> = {};
    const muted = new Map(SEED_MUTES.map((mute) => [mute.channel, mute]));

    const addNotification = (row: Omit<NotificationRow, 'updatedAt' | 'viewedAt' | 'sent' | 'targetEntityType'>) => {
      notifications[row.id] = {
        ...row,
        targetEntityType: row.entityType,
        updatedAt: row.createdAt,
        viewedAt: row.state === 'UNSEEN' ? null : row.createdAt,
        sent: true,
      };
    };

    for (const spec of SEED_CHANNELS) {
      const id = channelId(ctx, spec.key);
      const memberKeys = spec.members === 'all' ? DEMO_PEOPLE.map((person) => person.key) : spec.members;
      const createdAt = ctx.at({ days: -spec.createdDaysAgo });
      const viewedAt =
        spec.viewedMinutesAgo !== undefined ? ctx.at({ minutes: -spec.viewedMinutesAgo }) : undefined;
      const name = spec.name ? ctx.text(spec.name) : null;
      const viewedBy: Record<string, string> = {};
      const interactedBy: Record<string, string> = {};
      for (const key of memberKeys) {
        const person = personByKey(key);
        viewedBy[person.userId] = ctx.at({ minutes: -(15 + ((key.length * 37) % 400)) });
      }
      if (viewedAt) viewedBy[lena.userId] = viewedAt;
      else delete viewedBy[lena.userId];

      const channel: ChannelRow = {
        id,
        name,
        channelType: spec.type,
        ownerId: personByKey(spec.owner).userId,
        teamId: spec.type === 'team' || spec.type === 'public' ? teamId : null,
        autoJoinTeam: spec.members === 'all' && spec.type === 'team',
        createdAt,
        updatedAt: createdAt,
        participants: memberKeys.map((key) => {
          const person = personByKey(key);
          const joined = Math.max(now - spec.createdDaysAgo * 86_400_000, now - person.joinedDaysAgo * 86_400_000);
          return {
            userId: person.userId,
            role: key === spec.owner ? 'owner' : 'member',
            joinedAt: new Date(joined).toISOString(),
            leftAt: null,
          };
        }),
        profilePictureId: null,
        viewedAt: viewedBy,
        interactedAt: interactedBy,
        joinCode: ctx.ids.uuid(`join:${spec.key}`).replace(/-/g, '').slice(0, 12),
        description: spec.description ? ctx.text(spec.description) : null,
        watchers: memberKeys.filter((key) => key !== 'lena').slice(0, 2).map((key) => personByKey(key).userId),
      };
      channels[id] = channel;

      const lenaMember = memberKeys.includes('lena');
      const mute = muted.get(spec.key);
      const addMessage = (seed: SeedMessage, threadId: string | null, threadPeople: Set<string>) => {
        const sender = personByKey(seed.from);
        const at = resolveSeedTime(seed.at, ctx);
        const content = renderText(ctx.text(seed.text), ctx);
        const mentionIds = [...content.matchAll(/"userId":"([^"]+)"/g)].map((match) => match[1]!);
        const messageId = ctx.ids.uuid(`msg:${seed.key}`);
        const attachments = seed.attach
          ? [
              {
                id: ctx.ids.uuid(`attachment:${seed.key}`),
                entity_type: 'document',
                entity_id: ctx.ids.uuid(`doc:${seed.attach}`),
                created_at: at,
                width: null,
                height: null,
              },
            ]
          : [];
        messages[messageId] = {
          id: messageId,
          parentType: 'channel',
          parentId: id,
          threadId,
          kind: 'message',
          senderId: sender.userId,
          content,
          mentions: mentionIds.map((userId) => ({ entity_type: 'user', entity_id: userId })),
          attachments,
          reactions: Object.entries(seed.reactions ?? {}).map(([emoji, keys]) => ({
            emoji,
            users: keys.map((key) => personByKey(key).userId),
          })),
          createdAt: at,
          updatedAt: at,
          editedAt: seed.edited ? new Date(Date.parse(at) + 7 * 60_000).toISOString() : null,
          deletedAt: null,
        };
        if (Date.parse(at) > Date.parse(channel.updatedAt)) channel.updatedAt = at;
        interactedBy[sender.userId] = at;

        // Lena's notifications about it.
        if (!lenaMember || seed.from === 'lena') return messageId;
        const age = now - Date.parse(at);
        const unread = viewedAt ? Date.parse(at) > Date.parse(viewedAt) : true;
        const mentioned = mentionIds.includes(lena.userId);
        if (mute && !mentioned) return messageId;
        if (mute && !mute.mentionsOnly && !mute.snoozeHours) return messageId;
        const state = unread ? 'UNSEEN' : age < 3 * 86_400_000 ? 'SEEN' : 'DONE';
        const base = {
          id: ctx.ids.uuid(`notification:${seed.key}`),
          userId: lena.userId,
          entityType: 'CHANNEL',
          entityId: id,
          senderId: sender.userId,
          createdAt: at,
          threadId,
          messageId,
          state: state as NotificationRow['state'],
        };
        const channelName = name ?? sender.name;
        const sharedMeta = {
          senderDisplayName: null,
          senderProfilePictureUrl: sender.avatarUrl,
          senderClientKind: null,
          channelType: GRAPHQL_TYPE[spec.type],
          channelName,
          hasAttachments: attachments.length > 0,
          messageContent: plain(content),
        };
        if (mentioned) {
          addNotification({
            ...base,
            eventType: 'channel_mention',
            metadata: { __typename: 'GraphqlChannelMentionMetadata', messageId, threadId, ...sharedMeta },
          });
        } else if (threadId) {
          if (!threadPeople.has('lena')) return messageId;
          addNotification({
            ...base,
            eventType: 'channel_message_reply',
            metadata: {
              __typename: 'GraphqlChannelReplyMetadata',
              threadId,
              messageId,
              userId: sender.userId,
              threadParentSenderId: messages[threadId]?.senderId ?? null,
              ...sharedMeta,
            },
          });
        } else {
          addNotification({
            ...base,
            eventType: 'channel_message_send',
            metadata: { __typename: 'GraphqlChannelMessageSendMetadata', sender: sender.userId, messageId, ...sharedMeta },
          });
        }
        return messageId;
      };

      for (const seed of spec.messages) {
        const rootId = addMessage(seed, null, new Set());
        const threadPeople = new Set<string>([seed.from]);
        for (const reply of seed.replies ?? []) {
          addMessage(reply, rootId, threadPeople);
          threadPeople.add(reply.from);
        }
        // Lena reacting to a message counts as joining nothing; reactions
        // by colleagues on Lena's messages notify her.
        if (seed.from === 'lena' && lenaMember) {
          for (const [emoji, keys] of Object.entries(seed.reactions ?? {})) {
            const first = keys[0];
            if (!first) continue;
            const at = new Date(Date.parse(resolveSeedTime(seed.at, ctx)) + 12 * 60_000).toISOString();
            const reactor = personByKey(first);
            addNotification({
              id: ctx.ids.uuid(`notification:reaction:${seed.key}:${emoji}`),
              userId: lena.userId,
              eventType: 'channel_message_reaction',
              entityType: 'CHANNEL',
              entityId: id,
              senderId: reactor.userId,
              createdAt: at,
              threadId: null,
              messageId: rootId,
              state: now - Date.parse(at) < 86_400_000 ? 'UNSEEN' : 'DONE',
              metadata: {
                __typename: 'GraphqlChannelMessageReactionMetadata',
                messageId: rootId,
                threadId: null,
                messageContent: plain(messages[rootId]!.content),
                emoji,
                channelType: GRAPHQL_TYPE[spec.type],
                channelName: name ?? reactor.name,
                senderProfilePictureUrl: reactor.avatarUrl,
              },
            });
          }
        }
      }
      // A "channel created" line where the history starts.
      const activityId = ctx.ids.uuid(`activity:created:${spec.key}`);
      if (spec.key === 'release-43') {
        activities[activityId] = {
          id: activityId,
          parentType: 'channel',
          parentId: id,
          actorId: personByKey('lukas').userId,
          occurredAt: ctx.at({ days: -6, hours: -2 }),
          action: 'participant_added',
          payload: { participant: lena.userId },
        };
        addNotification({
          id: ctx.ids.uuid('notification:invite:release-43'),
          userId: lena.userId,
          eventType: 'channel_invite',
          entityType: 'CHANNEL',
          entityId: id,
          senderId: personByKey('lukas').userId,
          createdAt: ctx.at({ days: -6, hours: -2 }),
          threadId: null,
          messageId: null,
          state: 'SEEN',
          metadata: {
            __typename: 'GraphqlChannelInviteMetadata',
            invitedBy: personByKey('lukas').userId,
            channelName: name ?? '',
            messageContent: null,
            senderProfilePictureUrl: personByKey('lukas').avatarUrl,
          },
        });
      }
    }

    // Katharina asks to join the private Donautal deal channel.
    const donautal = channelId(ctx, 'kunde-donautal');
    const katharina = personByKey('katharina');
    const requestId = ctx.ids.uuid('access-request:donautal:katharina');
    const requestedAt = ctx.at({ minutes: -85 });
    const accessRequests: Record<string, AccessRequestRow> = {
      [requestId]: {
        id: requestId,
        channel_id: donautal,
        requester_id: katharina.userId,
        status: 'pending',
        created_at: requestedAt,
        resolved_at: null,
        resolved_by: null,
      },
    };
    const requestActivity = ctx.ids.uuid('activity:access-request:donautal');
    activities[requestActivity] = {
      id: requestActivity,
      parentType: 'channel',
      parentId: donautal,
      actorId: katharina.userId,
      occurredAt: requestedAt,
      action: 'access_requested',
      payload: { request_id: requestId, requester_name: katharina.name },
    };
    addNotification({
      id: ctx.ids.uuid('notification:access-request:donautal'),
      userId: lena.userId,
      eventType: 'channel_access_requested',
      entityType: 'CHANNEL',
      entityId: donautal,
      senderId: katharina.userId,
      createdAt: requestedAt,
      threadId: null,
      messageId: requestId,
      state: 'UNSEEN',
      metadata: {
        __typename: 'GraphqlChannelAccessRequestedMetadata',
        requestId,
        channelType: 'PRIVATE',
        channelName: ctx.text(SEED_CHANNELS.find((spec) => spec.key === 'kunde-donautal')!.name!),
        senderProfilePictureUrl: katharina.avatarUrl,
      },
    });

    const unsubscribes: Record<string, UnsubscribeRow> = {};
    for (const mute of SEED_MUTES) {
      const item = channelId(ctx, mute.channel);
      const id = `channel:${item}`;
      unsubscribes[id] = {
        id,
        userId: lena.userId,
        item_id: item,
        item_type: 'channel',
        mentions_only: mute.mentionsOnly ?? false,
        snoozed_until: mute.snoozeHours ? ctx.at({ hours: mute.snoozeHours }) : null,
      };
    }

    const sections: Record<string, SectionRow> = {};
    SEED_SECTIONS.forEach((section, index) => {
      const id = ctx.ids.uuid(`section:${section.key}`);
      sections[id] = {
        id,
        name: ctx.text(section.name),
        sortOrder: index,
        scope: section.scope,
        teamId: section.scope === 'team' ? teamId : null,
        ownerId: lena.userId,
        channelIds: section.channels.map((key) => channelId(ctx, key)),
        rule: null,
        createdAt: ctx.at({ days: -40 + index }),
        updatedAt: ctx.at({ days: -10 + index }),
      };
    });

    world.tables[COMMS_TABLES.channels] = channels;
    world.tables[COMMS_TABLES.messages] = messages;
    world.tables[COMMS_TABLES.notifications] = notifications;
    world.tables[COMMS_TABLES.activities] = activities;
    world.tables[COMMS_TABLES.accessRequests] = accessRequests;
    world.tables[COMMS_TABLES.unsubscribes] = unsubscribes;
    world.tables[COMMS_TABLES.sections] = sections;

    seedCalls(world, ctx, { channelId: (key) => channelId(ctx, key) });
    seedExternal(world, ctx);
  },
  { version: 1 }
);

export type { SeedChannel };
