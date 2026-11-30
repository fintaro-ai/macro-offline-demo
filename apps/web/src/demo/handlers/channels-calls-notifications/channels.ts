/**
 * Channel management (`/channels/…` on DSS): create, rename, participants,
 * join links and requests to join, DMs and group chats, previews,
 * attachments, bots. Lists and details are GraphQL (`graphql.ts`).
 */
import { definePlaceholderRoutes, defineRoutes, type DemoCtx } from '../../runtime/router';
import { json, noContent, status } from '../../runtime/reply';
import { emitGateway } from '../../runtime/ws/gateway';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { teamOf } from '../auth/model';
import { GRAPHQL_CHANNEL_TYPE } from './entities';
import { recordActivity } from './messages';
import {
  type AccessRequestRow,
  activeParticipants,
  type ChannelRow,
  type ChannelType,
  channelDisplayName,
  commsTables,
  ctxViewer,
  displayNameOf,
  isParticipant,
  nowIso,
  timeOf,
} from './model';
import { notificationSender, notify } from './notify';

const OWNER = 'channels-calls-notifications';

export function apiParticipants(channel: ChannelRow) {
  return activeParticipants(channel).map((participant) => ({
    channel_id: channel.id,
    user_id: participant.userId,
    role: participant.role,
    joined_at: participant.joinedAt,
    left_at: participant.leftAt,
  }));
}

export function createChannel(
  store: DemoStore,
  input: {
    ownerId: string;
    channelType: ChannelType;
    name?: string | null;
    participants: string[];
    teamId?: string | null;
    autoJoinTeam?: boolean;
    id?: string;
  }
): ChannelRow {
  const at = nowIso();
  const people = [...new Set([input.ownerId, ...input.participants])];
  const row: ChannelRow = {
    id: input.id ?? ids.fresh(),
    name: input.name?.trim() || null,
    channelType: input.channelType,
    ownerId: input.ownerId,
    teamId: input.teamId ?? null,
    autoJoinTeam: input.autoJoinTeam ?? false,
    createdAt: at,
    updatedAt: at,
    participants: people.map((userId) => ({
      userId,
      role: userId === input.ownerId ? 'owner' : 'member',
      joinedAt: at,
      leftAt: null,
    })),
    profilePictureId: null,
    viewedAt: { [input.ownerId]: at },
    interactedAt: { [input.ownerId]: at },
    joinCode: ids.fresh().replace(/-/g, '').slice(0, 12),
  };
  commsTables(store).channels.insert(row);
  return row;
}

function findDm(store: DemoStore, a: string, b: string): ChannelRow | undefined {
  return commsTables(store).channels.list(
    (channel) =>
      channel.channelType === 'direct_message' &&
      !channel.deletedAt &&
      channel.participants.length === 2 &&
      channel.participants.some((p) => p.userId === a) &&
      channel.participants.some((p) => p.userId === b)
  )[0];
}

export function directMessageChannelId(store: DemoStore, viewer: string, other: string): string | null {
  if (other === viewer) return null;
  return findDm(store, viewer, other)?.id ?? null;
}

function addParticipants(store: DemoStore, channel: ChannelRow, actor: string, userIds: string[]): ChannelRow {
  const at = nowIso();
  const participants = [...channel.participants];
  const added: string[] = [];
  for (const userId of userIds) {
    const existing = participants.find((participant) => participant.userId === userId);
    if (existing && !existing.leftAt) continue;
    if (existing) {
      existing.leftAt = null;
      existing.joinedAt = at;
    } else {
      participants.push({ userId, role: 'member', joinedAt: at, leftAt: null });
    }
    added.push(userId);
  }
  const updated = commsTables(store).channels.update(channel.id, { participants, updatedAt: at })!;
  for (const userId of added) {
    recordActivity(store, { type: 'channel', id: channel.id }, actor, 'participant_added', { participant: userId });
  }
  return updated;
}

function removeParticipants(store: DemoStore, channel: ChannelRow, actor: string, userIds: string[]): ChannelRow {
  const at = nowIso();
  const leaving = new Set(userIds);
  const participants = channel.participants.map((participant) =>
    leaving.has(participant.userId) && !participant.leftAt ? { ...participant, leftAt: at } : participant
  );
  const updated = commsTables(store).channels.update(channel.id, { participants, updatedAt: at })!;
  for (const userId of userIds) {
    recordActivity(store, { type: 'channel', id: channel.id }, actor, 'participant_removed', { participant: userId });
  }
  return updated;
}

function channelOr404(ctx: DemoCtx): ChannelRow | Response {
  const channel = commsTables(ctx.store).channels.get(ctx.params.channelId ?? '');
  if (!channel || channel.deletedAt) return status(404, { message: 'channel not found' });
  return channel;
}

export function accessRequestState(store: DemoStore, channel: ChannelRow, userId: string) {
  const request = commsTables(store)
    .accessRequests.list((row) => row.channel_id === channel.id && row.requester_id === userId)
    .sort((a, b) => timeOf(b.created_at) - timeOf(a.created_at))[0];
  return {
    can_request: channel.channelType === 'public' || channel.channelType === 'team' || channel.channelType === 'private',
    request: request && request.status !== 'cancelled' ? request : null,
    retry_after: null,
  };
}

/** Somebody asks Lena to let them into a channel she owns. */
export function requestAccess(store: DemoStore, channel: ChannelRow, requesterId: string): AccessRequestRow {
  const row: AccessRequestRow = {
    id: ids.fresh(),
    channel_id: channel.id,
    requester_id: requesterId,
    status: 'pending',
    created_at: nowIso(),
    resolved_at: null,
    resolved_by: null,
  };
  commsTables(store).accessRequests.insert(row);
  recordActivity(store, { type: 'channel', id: channel.id }, requesterId, 'access_requested', {
    request_id: row.id,
    requester_name: displayNameOf(requesterId),
  });
  emitGateway({
    type: 'channel_access_request_changed',
    data: JSON.stringify({ channel_id: channel.id, request_id: row.id }),
  });
  for (const participant of activeParticipants(channel)) {
    if (participant.userId === requesterId) continue;
    notify(store, {
      userId: participant.userId,
      eventType: 'channel_access_requested',
      entityType: 'CHANNEL',
      entityId: channel.id,
      senderId: requesterId,
      messageId: row.id,
      metadata: {
        __typename: 'GraphqlChannelAccessRequestedMetadata',
        requestId: row.id,
        channelType: GRAPHQL_CHANNEL_TYPE[channel.channelType],
        channelName: channelDisplayName(channel, participant.userId),
        senderProfilePictureUrl: notificationSender(requesterId).senderProfilePictureUrl,
      },
    });
  }
  return row;
}

export function resolveAccessRequest(
  store: DemoStore,
  request: AccessRequestRow,
  decision: 'approve' | 'deny',
  actor: string
): AccessRequestRow {
  const updated = commsTables(store).accessRequests.update(request.id, {
    status: decision === 'approve' ? 'approved' : 'denied',
    resolved_at: nowIso(),
    resolved_by: actor,
  })!;
  const channel = commsTables(store).channels.get(request.channel_id);
  if (channel && decision === 'approve') addParticipants(store, channel, actor, [request.requester_id]);
  emitGateway({
    type: 'channel_access_request_changed',
    data: JSON.stringify({ channel_id: request.channel_id, request_id: request.id }),
  });
  // The request's notifications are answered.
  const table = commsTables(store).notifications;
  for (const row of table.list((candidate) => candidate.messageId === request.id && candidate.state !== 'DONE')) {
    table.update(row.id, { state: 'DONE', updatedAt: nowIso() });
  }
  return updated;
}

defineRoutes(
  'dss',
  (r) => {
    r.post('/channels', async (ctx) => {
      const body = await ctx.json<{
        channel_type: ChannelType;
        name?: string | null;
        participants?: string[];
        team_id?: string | null;
        auto_join_team?: boolean;
      }>();
      const viewer = ctxViewer(ctx);
      const team = teamOf(ctx.store, viewer);
      const channel = createChannel(ctx.store, {
        ownerId: viewer,
        channelType: body.channel_type ?? 'public',
        name: body.name,
        participants: body.participants ?? [],
        teamId: body.team_id ?? (body.channel_type === 'team' ? (team?.id ?? null) : null),
        autoJoinTeam: body.auto_join_team,
      });
      return { id: channel.id };
    });

    r.get('/channels/:channelId', (ctx) => {
      const channel = channelOr404(ctx);
      if (channel instanceof Response) return channel;
      return {
        channel: {
          id: channel.id,
          name: channel.name,
          channel_type: channel.channelType,
          owner_id: channel.ownerId,
          team_id: channel.teamId,
          created_at: channel.createdAt,
          updated_at: channel.updatedAt,
        },
        participants: apiParticipants(channel),
      };
    });

    r.patch('/channels/:channelId', async (ctx) => {
      const channel = channelOr404(ctx);
      if (channel instanceof Response) return channel;
      const body = await ctx.json<{ channel_name?: string; auto_join_team?: boolean; convert_to_team_channel?: boolean }>();
      const viewer = ctxViewer(ctx);
      const patch: Partial<ChannelRow> = { updatedAt: nowIso() };
      if (body.channel_name !== undefined && body.channel_name !== channel.name) {
        patch.name = body.channel_name.trim() || channel.name;
        recordActivity(ctx.store, { type: 'channel', id: channel.id }, viewer, 'renamed', { to: patch.name });
      }
      if (body.auto_join_team !== undefined) patch.autoJoinTeam = body.auto_join_team;
      if (body.convert_to_team_channel) {
        patch.channelType = 'team';
        patch.teamId = teamOf(ctx.store, viewer)?.id ?? channel.teamId;
      }
      commsTables(ctx.store).channels.update(channel.id, patch);
      return { message: 'ok' };
    });

    r.get('/channels/:channelId/participants', (ctx) => {
      const channel = channelOr404(ctx);
      if (channel instanceof Response) return channel;
      return apiParticipants(channel);
    });

    r.post('/channels/:channelId/participants', async (ctx) => {
      const channel = channelOr404(ctx);
      if (channel instanceof Response) return channel;
      const body = await ctx.json<{ participants: string[] }>();
      addParticipants(ctx.store, channel, ctxViewer(ctx), body.participants ?? []);
      return { message: 'ok' };
    });

    r.delete('/channels/:channelId/participants', async (ctx) => {
      const channel = channelOr404(ctx);
      if (channel instanceof Response) return channel;
      const body = await ctx.json<{ participants: string[] }>();
      removeParticipants(ctx.store, channel, ctxViewer(ctx), body.participants ?? []);
      return { message: 'ok' };
    });

    r.post('/channels/:channelId/join', (ctx) => {
      const channel = channelOr404(ctx);
      if (channel instanceof Response) return channel;
      const viewer = ctxViewer(ctx);
      addParticipants(ctx.store, channel, viewer, [viewer]);
      return { message: 'ok' };
    });

    r.post('/channels/:channelId/leave', (ctx) => {
      const channel = channelOr404(ctx);
      if (channel instanceof Response) return channel;
      const viewer = ctxViewer(ctx);
      removeParticipants(ctx.store, channel, viewer, [viewer]);
      return { message: 'ok' };
    });

    r.get('/channels/:channelId/join-link', (ctx) => {
      const channel = channelOr404(ctx);
      if (channel instanceof Response) return channel;
      return { join_code: channel.joinCode };
    });

    r.post('/channels/join/:code', (ctx) => {
      const channel = commsTables(ctx.store).channels.list((row) => row.joinCode === ctx.params.code)[0];
      if (!channel) return status(404, { message: 'invite not found' });
      const viewer = ctxViewer(ctx);
      addParticipants(ctx.store, channel, viewer, [viewer]);
      return json({ channel_id: channel.id });
    });

    r.get('/channels/:channelId/access-requests/mine', (ctx) => {
      const channel = channelOr404(ctx);
      if (channel instanceof Response) return channel;
      return accessRequestState(ctx.store, channel, ctxViewer(ctx));
    });

    r.put('/channels/:channelId/access-requests/mine', (ctx) => {
      const channel = channelOr404(ctx);
      if (channel instanceof Response) return channel;
      const viewer = ctxViewer(ctx);
      const existing = accessRequestState(ctx.store, channel, viewer).request;
      if (existing?.status === 'pending') return existing;
      return requestAccess(ctx.store, channel, viewer);
    });

    r.delete('/channels/:channelId/access-requests/mine', (ctx) => {
      const channel = channelOr404(ctx);
      if (channel instanceof Response) return channel;
      const request = accessRequestState(ctx.store, channel, ctxViewer(ctx)).request;
      if (request) {
        commsTables(ctx.store).accessRequests.update(request.id, { status: 'cancelled', resolved_at: nowIso() });
      }
      return noContent();
    });

    r.get('/channels/:channelId/access-requests/:requestId', (ctx) => {
      const request = commsTables(ctx.store).accessRequests.get(ctx.params.requestId ?? '');
      return request ?? status(404, { message: 'request not found' });
    });

    r.post('/channels/:channelId/access-requests/:requestId/resolve', async (ctx) => {
      const request = commsTables(ctx.store).accessRequests.get(ctx.params.requestId ?? '');
      if (!request) return status(404, { message: 'request not found' });
      const body = await ctx.json<{ decision: 'approve' | 'deny' }>();
      return resolveAccessRequest(ctx.store, request, body.decision, ctxViewer(ctx));
    });

    r.post('/channels/get_or_create_dm', async (ctx) => {
      const body = await ctx.json<{ recipient_id: string }>();
      const viewer = ctxViewer(ctx);
      const existing = findDm(ctx.store, viewer, body.recipient_id);
      if (existing) return { action: 'fetched', channel_id: existing.id };
      const channel = createChannel(ctx.store, {
        ownerId: viewer,
        channelType: 'direct_message',
        participants: [body.recipient_id],
      });
      return { action: 'created', channel_id: channel.id };
    });

    r.post('/channels/get_or_create_private', async (ctx) => {
      const body = await ctx.json<{ recipients: string[] }>();
      const viewer = ctxViewer(ctx);
      const wanted = [...new Set([viewer, ...(body.recipients ?? [])])].sort();
      const existing = commsTables(ctx.store).channels.list(
        (channel) =>
          channel.channelType === 'private' &&
          !channel.name &&
          activeParticipants(channel).map((p) => p.userId).sort().join('|') === wanted.join('|')
      )[0];
      if (existing) return { action: 'fetched', channel_id: existing.id };
      const channel = createChannel(ctx.store, {
        ownerId: viewer,
        channelType: 'private',
        participants: body.recipients ?? [],
      });
      return { action: 'created', channel_id: channel.id };
    });

    r.put('/channels/:channelId/profile_picture', async (ctx) => {
      const channel = channelOr404(ctx);
      if (channel instanceof Response) return channel;
      const body = await ctx.json<{ profile_picture_id: string | null }>();
      commsTables(ctx.store).channels.update(channel.id, { profilePictureId: body.profile_picture_id ?? null });
      recordActivity(ctx.store, { type: 'channel', id: channel.id }, ctxViewer(ctx), 'picture_changed', {});
      emitGateway({ type: 'comms_channel_picture', data: JSON.stringify({ channel_id: channel.id }) });
      return noContent();
    });

    r.post('/channels/preview', async (ctx) => {
      const body = await ctx.json<{ channel_ids: string[] }>();
      const viewer = ctxViewer(ctx);
      const channels = commsTables(ctx.store).channels;
      return {
        previews: (body.channel_ids ?? []).map((id) => {
          const channel = channels.get(id);
          if (!channel || channel.deletedAt) return { type: 'does_not_exist', channel_id: id };
          if (channel.channelType === 'private' || channel.channelType === 'direct_message') {
            if (!isParticipant(channel, viewer)) return { type: 'no_access', channel_id: id };
          }
          return {
            type: 'access',
            channel_id: id,
            channel_name: channelDisplayName(channel, viewer),
            channel_type: channel.channelType,
            profile_picture_id: channel.profilePictureId,
          };
        }),
      };
    });

    r.get('/channels/:channelId/attachments', (ctx) => {
      const channel = channelOr404(ctx);
      if (channel instanceof Response) return channel;
      const kind = ctx.query.get('attachment_type');
      const items = commsTables(ctx.store)
        .messages.list((row) => row.parentType === 'channel' && row.parentId === channel.id && !row.deletedAt)
        .flatMap((message) =>
          message.attachments.map((attachment) => ({
            ...attachment,
            channel_id: channel.id,
            message_id: message.id,
            sender_id: message.senderId,
          }))
        )
        .filter((attachment) => {
          if (kind === 'static') return attachment.entity_type.startsWith('static');
          if (kind === 'dss') return !attachment.entity_type.startsWith('static');
          return true;
        })
        .sort((a, b) => timeOf(b.created_at) - timeOf(a.created_at));
      const limit = Number(ctx.query.get('limit') ?? 50);
      const offset = Number(ctx.query.get('cursor') ?? 0) || 0;
      const page = items.slice(offset, offset + limit);
      return { items: page, next_cursor: offset + limit < items.length ? String(offset + limit) : null };
    });

    r.get('/channels/:channelId/bots', () => []);
    r.post('/channels/:channelId/bots', () => noContent());
    r.post('/channels/:channelId/bots/scoped', () => status(403, { message: 'Bots are not available in the demo.' }));

    r.post('/channels/mentions', () => ({ id: ids.fresh() }));
    r.delete('/channels/mentions/:mentionId', () => ({ success: true }));
    r.get('/channels/attachments/:entityType/:entityId/references', (ctx) => {
      const references = commsTables(ctx.store)
        .messages.list(
          (row) =>
            !row.deletedAt &&
            row.parentType === 'channel' &&
            row.attachments.some((attachment) => attachment.entity_id === ctx.params.entityId)
        )
        .map((row) => ({ channel_id: row.parentId, message_id: row.id, thread_id: row.threadId, created_at: row.createdAt }));
      return { references };
    });
  },
  OWNER
);

// Email threads shared into channels: the email domain may answer it.
definePlaceholderRoutes('dss', (r) => {
  r.get('/threads/:threadId/channel-shares', () => []);
});
