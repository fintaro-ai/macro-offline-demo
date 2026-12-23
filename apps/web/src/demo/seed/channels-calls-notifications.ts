import {
  type ChannelRow,
  COMMS_TABLES,
  callAgentUserId,
  type MessageRow,
  mentionedUserIds,
  type SectionRow,
  userMention,
} from '../handlers/channels-calls-notifications/model';
import { notificationRow } from '../handlers/channels-calls-notifications/notify';
import { channelPostNotification } from '../handlers/channels-calls-notifications/post-notification';
import {
  type DemoDocumentRow,
  DOCUMENTS_TABLE,
} from '../handlers/documents-editors/model';
import { seedCalls } from './channels-calls-notifications/calls';
import {
  HOUSE_AI,
  SEED_CHANNELS,
  SEED_SECTIONS,
  type SeedChannel,
  type SeedMessage,
} from './channels-calls-notifications/channels';
import { seedExternal } from './channels-calls-notifications/external';
import { SLACK_DEMO_CHANNELS } from './channels-calls-notifications/slack';
import { DOC_KEYS_KV } from './documents-editors/rows';
import { kiraDay, mergeByKey } from './kira-day';
import { seedDayApproval } from './kira-day/approval';
import { type DemoSeedContext, registerSeed } from './registry';

function messageTime(ctx: DemoSeedContext, spec: string): string {
  const minutes = /^m-(\d+)$/.exec(spec);
  if (minutes) return ctx.at({ minutes: -Number(minutes[1]) });
  const day = /^d(-?\d+) (\d{2}):(\d{2})$/.exec(spec);
  if (!day) throw Error('Unknown demo channel timestamp ' + spec);
  const date = new Date(ctx.now);
  date.setDate(date.getDate() + Number(day[1]));
  date.setHours(Number(day[2]), Number(day[3]), 0, 0);
  return date.toISOString();
}

registerSeed(
  'channels-calls-notifications',
  (world, ctx) => {
    const channels = (world.tables[COMMS_TABLES.channels] ??= {});
    const messages = (world.tables[COMMS_TABLES.messages] ??= {});
    const people = new Map(
      ctx.people.map((person) => [person.key, person.userId])
    );
    // A key without a person of its own (a pack with fewer people than the
    // seeds have keys) names the person who stands in.
    const houseAi = ctx.pack.houseAi;
    const user = (key: string) => {
      const id =
        key === HOUSE_AI && houseAi
          ? callAgentUserId(houseAi.personaId)
          : ctx.person(key)?.userId;
      if (!id) throw Error('Unknown demo channel participant ' + key);
      return id;
    };
    // One-to-one chats of the same two people are one chat: a stand-in's
    // chat joins the first one instead of making a second with the same pair.
    const directChats = new Map<string, string>();
    const teamId = ctx.ids.uuid(`team:${ctx.team.key}`);
    const viewer = ctx.people[0]!.userId;
    const documentKeys = (world.kv[DOC_KEYS_KV] ?? {}) as Record<
      string,
      string
    >;
    const docs = world.tables[DOCUMENTS_TABLE] as
      | Record<string, DemoDocumentRow>
      | undefined;
    const day = kiraDay(ctx.pack);
    const seeds: readonly SeedChannel[] = [
      ...SEED_CHANNELS,
      ...SLACK_DEMO_CHANNELS,
    ];
    for (const seed of mergeByKey(seeds, day && [day.channel])) {
      const owner = user(seed.owner);
      const members =
        seed.members === 'all' ? [...people.values()] : seed.members.map(user);
      const pair =
        seed.type === 'direct_message'
          ? [...new Set([owner, ...members])].sort().join('|')
          : undefined;
      const mergedInto = pair ? directChats.get(pair) : undefined;
      const id = mergedInto ?? ctx.ids.uuid(`channel:${seed.key}`);
      if (pair && !mergedInto) directChats.set(pair, id);
      const createdAt = ctx.at({ days: -seed.createdDaysAgo });
      const viewedAt = ctx.at({ minutes: -(seed.viewedMinutesAgo ?? 0) });
      const channelMessages: MessageRow[] = [];
      let latest = createdAt;
      function addMessage(entry: SeedMessage, threadId: string | null) {
        const messageId = ctx.ids.uuid(
          `channel:${seed.key}:message:${entry.key}`
        );
        const at = messageTime(ctx, entry.at);
        if (at > latest) latest = at;
        const content = ctx
          .text(entry.text)
          .replace(/\{@([\w-]+)\}/g, (_, key: string) => userMention(user(key)))
          .replace(/\{doc:([\w-]+)\}/g, (_, key: string) => {
            const documentId = documentKeys[key];
            const doc = documentId && docs?.[documentId];
            if (!doc) return key;
            return (
              '<m-document-mention>' +
              JSON.stringify({
                documentId,
                blockName: doc.fileType ?? 'md',
                documentName: doc.name,
              }) +
              '</m-document-mention>'
            );
          });
        const attachment = entry.attach && documentKeys[entry.attach];
        const row: MessageRow = {
          id: messageId,
          parentType: 'channel',
          parentId: id,
          threadId,
          kind: 'message',
          senderId: user(entry.from),
          content,
          createdAt: at,
          updatedAt: at,
          deletedAt: null,
          editedAt: entry.edited ? at : null,
          mentions: mentionedUserIds(content).map((entity_id) => ({
            entity_type: 'user',
            entity_id,
          })),
          attachments: attachment
            ? [
                {
                  id: ctx.ids.uuid(`channel-attachment:${messageId}`),
                  entity_type: 'document',
                  entity_id: attachment,
                  created_at: at,
                },
              ]
            : [],
          reactions: Object.entries(entry.reactions ?? {}).map(
            ([emoji, keys]) => ({ emoji, users: keys.map(user) })
          ),
        };
        messages[messageId] = row;
        channelMessages.push(row);
        for (const reply of entry.replies ?? [])
          addMessage(reply, threadId ?? messageId);
      }
      for (const message of seed.messages) addMessage(message, null);
      const first = mergedInto
        ? (channels[mergedInto] as ChannelRow | undefined)
        : undefined;
      if (first && latest > first.updatedAt) first.updatedAt = latest;
      const row: ChannelRow = first ?? {
        id,
        name: seed.name ? ctx.text(seed.name) : null,
        channelType: seed.type,
        ownerId: owner,
        teamId: seed.type === 'direct_message' ? null : teamId,
        autoJoinTeam: seed.type === 'team',
        createdAt,
        updatedAt: latest,
        description: seed.description ? ctx.text(seed.description) : null,
        profilePictureId: null,
        viewedAt: { [viewer]: viewedAt },
        interactedAt: { [viewer]: viewedAt },
        joinCode: id.replaceAll('-', '').slice(0, 12),
        participants: [...new Set([owner, ...members])].map((userId) => ({
          userId,
          role: userId === owner ? 'owner' : 'member',
          joinedAt: createdAt,
          leftAt: null,
        })),
      };
      channels[id] = row;
      const notifications = (world.tables[COMMS_TABLES.notifications] ??= {});
      for (const message of channelMessages) {
        if (
          message.createdAt <= viewedAt ||
          message.createdAt > ctx.now.toISOString()
        )
          continue;
        let thread:
          | { rootSenderId: string | null; participates: boolean }
          | undefined;
        if (message.threadId) {
          const root = channelMessages.find(
            (candidate) => candidate.id === message.threadId
          );
          thread = {
            rootSenderId: root?.senderId ?? null,
            participates:
              root?.senderId === viewer ||
              channelMessages.some(
                (candidate) =>
                  candidate.threadId === message.threadId &&
                  candidate.senderId === viewer &&
                  candidate.createdAt <= message.createdAt
              ),
          };
        }
        const input = channelPostNotification(message, row, viewer, thread);
        if (!input) continue;
        const notification = notificationRow({
          ...input,
          id: ctx.ids.uuid(`channel-notification:${viewer}:${message.id}`),
        });
        notifications[notification.id] = notification;
      }
    }
    // Calls (their channel posts, transcripts and the meetings list) and the
    // linked WhatsApp account with its chats.
    world.tables[COMMS_TABLES.notifications] ??= {};
    seedCalls(world, ctx, {
      channelId: (key) => ctx.ids.uuid(`channel:${key}`),
    });
    seedExternal(world, ctx);
    if (day) seedDayApproval(world, ctx, day.channel.key);
    const sections = (world.tables[COMMS_TABLES.sections] ??= {});
    for (const [sortOrder, seed] of SEED_SECTIONS.entries()) {
      const id = ctx.ids.uuid('section:' + seed.key);
      sections[id] = {
        id,
        name: ctx.text(seed.name),
        sortOrder,
        ownerId: viewer,
        scope: seed.scope,
        teamId: seed.scope === 'team' ? teamId : null,
        channelIds: [
          ...(day && seed.key === 'kunden' ? [day.channel.key] : []),
          ...seed.channels,
        ].map((key) => ctx.ids.uuid('channel:' + key)),
        rule: seed.rule ? { attribute: 'name', contains: seed.rule } : null,
        createdAt: ctx.at({ days: -15 }),
        updatedAt: ctx.at({ days: -2 }),
      } satisfies SectionRow;
    }
  },
  { order: 160, version: 12 }
);
