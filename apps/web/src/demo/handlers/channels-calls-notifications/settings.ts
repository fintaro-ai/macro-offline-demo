/**
 * The notification service (mutes, snoozes, notification kinds, per-channel
 * and per-section settings, per-item notification reads) and the Chat
 * sidebar sections (`/channel-sections`, `/channel-labels` on DSS).
 */
import { defineRoutes, type DemoCtx, type RouteBuilder } from '../../runtime/router';
import { noContent, status } from '../../runtime/reply';
import { ids } from '../../store/ids';
import { gqlNotification } from './entities';
import {
  COMMS_KV,
  COMMS_TABLES,
  commsTables,
  ctxViewer,
  nowIso,
  type SectionRow,
  timeOf,
  type UnsubscribeRow,
} from './model';
import { feedsChanged } from './notify';
import { teamOf } from '../auth/model';

const OWNER = 'channels-calls-notifications';

type ChannelSettingRow = {
  id: string;
  userId: string;
  channelId: string;
  enabled: string[] | null;
  overridesSectionMute: boolean;
};

function restNotification(row: ReturnType<typeof gqlNotification>) {
  return {
    id: row.id,
    event_item_id: row.entityId,
    event_item_type: row.entityType.toLowerCase(),
    notification_event_type: row.eventType,
    sender_id: row.senderId,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
    viewed_at: row.viewedAt,
    seen: row.state !== 'UNSEEN',
    done: row.state === 'DONE',
    sent: row.sent,
    metadata: row.metadata,
  };
}

function unsubscribeView(row: UnsubscribeRow) {
  return {
    item_id: row.item_id,
    item_type: row.item_type,
    mentions_only: row.mentions_only ?? false,
    snoozed_until: row.snoozed_until ?? null,
  };
}

function mute(ctx: DemoCtx, itemType: string, itemId: string) {
  const mentionsOnly = ctx.query.get('mentions_only') === 'true';
  const snoozedUntil = ctx.query.get('snoozed_until') ?? ctx.query.get('until') ?? null;
  const duration = ctx.query.get('duration_seconds') ?? ctx.query.get('snooze_seconds');
  const until =
    snoozedUntil ?? (duration ? new Date(Date.now() + Number(duration) * 1000).toISOString() : null);
  commsTables(ctx.store).unsubscribes.upsert({
    id: `${itemType}:${itemId}`,
    userId: ctxViewer(ctx),
    item_id: itemId,
    item_type: itemType,
    mentions_only: mentionsOnly,
    snoozed_until: until,
  });
}

function notificationRoutes(r: RouteBuilder) {
  r.get('/unsubscribe', (ctx) =>
    commsTables(ctx.store)
      .unsubscribes.list(
        (row) =>
          row.userId === ctxViewer(ctx) && (!row.snoozed_until || timeOf(row.snoozed_until) > Date.now())
      )
      .map(unsubscribeView)
  );
  r.post('/unsubscribe/item/:itemType/:itemId', (ctx) => {
    mute(ctx, ctx.params.itemType ?? 'channel', ctx.params.itemId ?? '');
    return {};
  });
  r.delete('/unsubscribe/item/:itemType/:itemId', (ctx) => {
    commsTables(ctx.store).unsubscribes.remove(`${ctx.params.itemType}:${ctx.params.itemId}`);
    return {};
  });
  r.post('/unsubscribe/items', async (ctx) => {
    const body = await ctx.json<{ items: { item_id: string; item_type: string }[]; mentions_only?: boolean; snoozed_until?: string | null }>();
    for (const item of body.items ?? []) {
      commsTables(ctx.store).unsubscribes.upsert({
        id: `${item.item_type}:${item.item_id}`,
        userId: ctxViewer(ctx),
        item_id: item.item_id,
        item_type: item.item_type,
        mentions_only: body.mentions_only ?? false,
        snoozed_until: body.snoozed_until ?? null,
      });
    }
    return {};
  });
  r.delete('/unsubscribe/items', async (ctx) => {
    const body = await ctx.json<{ items: { item_id: string; item_type: string }[] }>();
    for (const item of body.items ?? []) {
      commsTables(ctx.store).unsubscribes.remove(`${item.item_type}:${item.item_id}`);
    }
    return {};
  });

  r.get('/user_notifications/preferences', (ctx) => ({
    disabled_types: ctx.store.kv.get<string[]>(COMMS_KV.disabledTypes) ?? [],
  }));
  r.put('/user_notifications/preferences/:eventType/:action', (ctx) => {
    const current = new Set(ctx.store.kv.get<string[]>(COMMS_KV.disabledTypes) ?? []);
    if (ctx.params.action === 'disable') current.add(ctx.params.eventType ?? '');
    else current.delete(ctx.params.eventType ?? '');
    ctx.store.kv.set(COMMS_KV.disabledTypes, [...current]);
    return {};
  });

  r.get('/notification_settings/channels', (ctx) => ({
    channels: ctx.store
      .table<ChannelSettingRow>(COMMS_TABLES.channelSettings)
      .list((row) => row.userId === ctxViewer(ctx))
      .map((row) => ({ channelId: row.channelId, enabled: row.enabled, overridesSectionMute: row.overridesSectionMute })),
  }));
  r.patch('/notification_settings/channels/:channelId', async (ctx) => {
    const body = await ctx.json<{ enabled?: string[] | null; overridesSectionMute?: boolean }>();
    const id = `${ctxViewer(ctx)}:${ctx.params.channelId}`;
    const table = ctx.store.table<ChannelSettingRow>(COMMS_TABLES.channelSettings);
    const previous = table.get(id);
    const row: ChannelSettingRow = {
      id,
      userId: ctxViewer(ctx),
      channelId: ctx.params.channelId ?? '',
      enabled: body?.enabled !== undefined ? body.enabled : (previous?.enabled ?? null),
      overridesSectionMute: body?.overridesSectionMute ?? previous?.overridesSectionMute ?? false,
    };
    table.upsert(row);
    return { channelId: row.channelId, enabled: row.enabled, overridesSectionMute: row.overridesSectionMute };
  });
  r.delete('/notification_settings/channels/:channelId', (ctx) => {
    ctx.store.table<ChannelSettingRow>(COMMS_TABLES.channelSettings).remove(`${ctxViewer(ctx)}:${ctx.params.channelId}`);
    return { channelId: ctx.params.channelId, enabled: null, overridesSectionMute: false };
  });
  r.get('/notification_settings/sections', (ctx) => ({
    sections: ctx.store.kv.get<unknown[]>(COMMS_KV.sectionSettings) ?? [],
  }));
  r.patch('/notification_settings/sections', async (ctx) => {
    const body = await ctx.json<{ section: string; disabled?: string[]; mute?: boolean }>();
    const sections = (ctx.store.kv.get<{ section: string; disabled: string[]; mute: boolean }[]>(COMMS_KV.sectionSettings) ?? []).filter(
      (entry) => entry.section !== body.section
    );
    const next = { section: body.section, disabled: body.disabled ?? [], mute: body.mute ?? false };
    ctx.store.kv.set(COMMS_KV.sectionSettings, [...sections, next]);
    return { sections: [...sections, next] };
  });

  r.post('/user_notifications/item/bulk', async (ctx) => {
    const body = await ctx.json<{ eventItemIds?: string[]; event_item_ids?: string[] }>();
    const wanted = new Set(body?.eventItemIds ?? body?.event_item_ids ?? []);
    const states = (ctx.query.get('states') ?? '').split(',').filter(Boolean);
    const rows = commsTables(ctx.store)
      .notifications.list(
        (row) =>
          row.userId === ctxViewer(ctx) &&
          wanted.has(row.entityId) &&
          (!states.length ||
            states.some((state) =>
              state === 'done' ? row.state === 'DONE' : state === 'seen' ? row.state === 'SEEN' : row.state === 'UNSEEN'
            ))
      )
      .sort((a, b) => timeOf(b.createdAt) - timeOf(a.createdAt));
    const limit = Number(ctx.query.get('limit') ?? 100);
    return { items: rows.slice(0, limit).map((row) => restNotification(gqlNotification(row))), next_cursor: null };
  });
  r.get('/user_notifications/:notificationId', (ctx) => {
    const row = commsTables(ctx.store).notifications.get(ctx.params.notificationId ?? '');
    return row ? restNotification(gqlNotification(row)) : status(404, { message: 'not found' });
  });
  r.post('/device/register', () => ({}));
  r.delete('/device/unregister', () => ({}));
  r.post('/device/unregister', () => ({}));
}

defineRoutes('notification', notificationRoutes, OWNER);
// Every notification path also answers under `/v1`.
defineRoutes(
  'notification',
  (r) => {
    const prefixed: RouteBuilder = {
      get: (template, handler) => r.get(`/v1${template}`, handler),
      post: (template, handler) => r.post(`/v1${template}`, handler),
      put: (template, handler) => r.put(`/v1${template}`, handler),
      patch: (template, handler) => r.patch(`/v1${template}`, handler),
      delete: (template, handler) => r.delete(`/v1${template}`, handler),
    };
    notificationRoutes(prefixed);
  },
  OWNER
);

/* --------------------------------------------------------- sections */

function apiSection(store: DemoCtx['store'], row: SectionRow) {
  const channels = commsTables(store).channels;
  const ruleIds = row.rule
    ? channels
        .list((channel) => !channel.deletedAt && (channel.name ?? '').toLowerCase().includes(row.rule!.contains.toLowerCase()))
        .map((channel) => channel.id)
    : [];
  const channelIds = [...new Set([...row.channelIds, ...ruleIds])];
  return {
    id: row.id,
    name: row.name,
    sortOrder: row.sortOrder,
    teamId: row.teamId,
    channelIds,
    explicitChannelIds: row.channelIds,
    channelCount: channelIds.length,
    rule: row.rule,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function sectionRoutes(base: string) {
  return (r: RouteBuilder) => {
    const table = (ctx: DemoCtx) => commsTables(ctx.store).sections;
    // An omitted scope selects the caller's team sections (the demo user has a team).
    const scopeOf = (ctx: DemoCtx): 'team' | 'personal' =>
      ctx.query.get('scope') === 'personal' ? 'personal' : 'team';

    r.get(base, (ctx) => {
      const scope = scopeOf(ctx);
      const rows = table(ctx)
        .list((row) => row.scope === scope && (row.scope === 'team' || row.ownerId === ctxViewer(ctx)))
        .sort((a, b) => a.sortOrder - b.sortOrder);
      return {
        labels: rows.map((row) => apiSection(ctx.store, row)),
        scope,
        teamId: scope === 'team' ? (teamOf(ctx.store, ctxViewer(ctx))?.id ?? null) : null,
      };
    });

    r.post(base, async (ctx) => {
      const body = await ctx.json<{ name: string; channelIds?: string[]; rule?: SectionRow['rule'] }>();
      const scope = scopeOf(ctx);
      const at = nowIso();
      const rows = table(ctx).list();
      const row: SectionRow = {
        id: ids.fresh(),
        name: body.name,
        sortOrder: rows.reduce((max, candidate) => Math.max(max, candidate.sortOrder), -1) + 1,
        scope,
        teamId: scope === 'team' ? (teamOf(ctx.store, ctxViewer(ctx))?.id ?? null) : null,
        ownerId: ctxViewer(ctx),
        channelIds: body.channelIds ?? [],
        rule: body.rule ?? null,
        createdAt: at,
        updatedAt: at,
      };
      table(ctx).insert(row);
      return apiSection(ctx.store, row);
    });

    r.post(`${base}/preview`, async (ctx) => {
      const rule = await ctx.json<{ attribute: string; contains: string }>();
      const channels = commsTables(ctx.store)
        .channels.list((channel) => !channel.deletedAt && (channel.name ?? '').toLowerCase().includes((rule.contains ?? '').toLowerCase()))
        .map((channel) => ({ id: channel.id, name: channel.name }));
      return { channels: channels.slice(0, 20), totalCount: channels.length };
    });

    r.patch(`${base}/:labelId`, async (ctx) => {
      const body = await ctx.json<{ name?: string; rule?: SectionRow['rule']; targetScope?: 'personal' | 'team' }>();
      const row = table(ctx).update(ctx.params.labelId ?? '', (current) => ({
        name: body.name ?? current.name,
        rule: body.rule !== undefined ? body.rule : current.rule,
        scope: body.targetScope ?? current.scope,
        updatedAt: nowIso(),
      }));
      return row ? apiSection(ctx.store, row) : status(404, { message: 'section not found' });
    });

    r.delete(`${base}/:labelId`, (ctx) => {
      table(ctx).remove(ctx.params.labelId ?? '');
      return noContent();
    });

    r.put(`${base}/channels/:channelId`, async (ctx) => {
      const body = await ctx.json<{ labelId: string | null }>();
      const channelId = ctx.params.channelId ?? '';
      const scope = scopeOf(ctx);
      for (const row of table(ctx).list((candidate) => candidate.scope === scope && candidate.channelIds.includes(channelId))) {
        if (row.id === body.labelId) continue;
        table(ctx).update(row.id, { channelIds: row.channelIds.filter((id) => id !== channelId), updatedAt: nowIso() });
      }
      if (body.labelId) {
        table(ctx).update(body.labelId, (row) => ({
          channelIds: row.channelIds.includes(channelId) ? row.channelIds : [...row.channelIds, channelId],
          updatedAt: nowIso(),
        }));
      }
      return noContent();
    });
  };
}

defineRoutes('dss', sectionRoutes('/channel-sections'), OWNER);
defineRoutes('dss', sectionRoutes('/channel-labels'), OWNER);

export { feedsChanged };
