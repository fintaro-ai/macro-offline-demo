import { defineRoutes, type DemoCtx } from '../../runtime/router';
import { noContent, status } from '../../runtime/reply';
import { teamOf } from '../auth/model';
import {
  commsTables,
  isParticipant,
  type ChannelRow,
  type SectionRow,
} from './model';

type Scope = SectionRow['scope'];
type SectionInput = {
  name: string;
  channelIds?: string[];
  rule?: SectionRow['rule'];
  targetScope?: Scope;
};

function view(ctx: DemoCtx, requested = ctx.query.get('scope')) {
  const viewer = ctx.store.session.userId;
  if (!ctx.store.session.signedIn || !viewer) return status(401);
  const teamId = teamOf(ctx.store, viewer)?.id ?? null;
  const scope = requested ?? (teamId ? 'team' : 'personal');
  if (scope !== 'personal' && scope !== 'team') return status(400);
  if (scope === 'team' && !teamId) return status(403);
  const { channels, sections } = commsTables(ctx.store);
  const visible = channels.list(
    (channel) =>
      !channel.deletedAt &&
      channel.channelType !== 'direct_message' &&
      (scope === 'team'
        ? channel.channelType === 'team' && channel.teamId === teamId
        : isParticipant(channel, viewer))
  );
  const rows = sections
    .list(
      (row) =>
        row.scope === scope &&
        (scope === 'team' ? row.teamId === teamId : row.ownerId === viewer)
    )
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  return {
    viewer,
    scope: scope as Scope,
    teamId: scope === 'team' ? teamId : null,
    visible,
    rows,
    sections,
  };
}
type View = Exclude<ReturnType<typeof view>, Response>;

function matches(visible: ChannelRow[], rule: NonNullable<SectionRow['rule']>) {
  return visible
    .filter((c) => c.name?.toLowerCase().includes(rule.contains.toLowerCase()))
    .sort(
      (a, b) =>
        (a.name ?? '').localeCompare(b.name ?? '') || a.id.localeCompare(b.id)
    );
}
function output(row: SectionRow, v: View) {
  const visibleIds = new Set(v.visible.map((c) => c.id));
  const explicitChannelIds = row.channelIds.filter((id) => visibleIds.has(id));
  const channelIds = row.rule
    ? matches(v.visible, row.rule).map((c) => c.id)
    : explicitChannelIds;
  return {
    id: row.id,
    name: row.name,
    sortOrder: row.sortOrder,
    teamId: row.teamId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    rule: row.rule,
    channelIds,
    explicitChannelIds,
    channelCount: channelIds.length,
  };
}
function validRule(rule: SectionRow['rule']) {
  return (
    !rule ||
    (rule.attribute === 'name' &&
      typeof rule.contains === 'string' &&
      [...rule.contains.trim()].length > 0 &&
      [...rule.contains.trim()].length <= 200)
  );
}
function takePicks(v: View, ids: Set<string>, except?: string) {
  for (const row of v.rows) {
    if (row.id === except || !row.channelIds.some((id) => ids.has(id)))
      continue;
    v.sections.update(row.id, {
      channelIds: row.channelIds.filter((id) => !ids.has(id)),
    });
  }
}
async function save(ctx: DemoCtx, create: boolean) {
  const source = view(ctx);
  if (source instanceof Response) return source;
  const old = source.rows.find((r) => r.id === ctx.params.id);
  if (!create && !old) return status(404);
  const input = await ctx.json<SectionInput>();
  const target = input.targetScope ? view(ctx, input.targetScope) : source;
  if (target instanceof Response) return target;
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name || [...name].length > 80 || !validRule(input.rule ?? null))
    return status(400);
  if (
    target.rows.some(
      (r) => r.id !== old?.id && r.name.toLowerCase() === name.toLowerCase()
    )
  )
    return status(409);
  const rule = input.rule
    ? { ...input.rule, contains: input.rule.contains.trim() }
    : (old?.rule ?? null);
  if (input.channelIds && !Array.isArray(input.channelIds)) return status(400);
  if (rule && input.channelIds?.length) return status(400);
  const picks = rule
    ? []
    : [...new Set(create ? (input.channelIds ?? []) : old!.channelIds)];
  if (picks.some((id) => !target.visible.some((c) => c.id === id)))
    return status(400);
  const now = ctx.now().toISOString();
  const row: SectionRow = {
    id: old?.id ?? ctx.ids.fresh(),
    name,
    scope: target.scope,
    teamId: target.teamId,
    ownerId: target.viewer,
    sortOrder:
      old && source.scope === target.scope
        ? old.sortOrder
        : (target.rows.at(-1)?.sortOrder ?? -1) + 1,
    createdAt: old?.createdAt ?? now,
    updatedAt: now,
    channelIds: picks,
    rule,
  };
  takePicks(target, new Set(picks), row.id);
  target.sections.upsert(row);
  return output(row, target);
}
defineRoutes(
  'dss',
  (r) => {
    r.get('/channel-sections', (ctx) => {
      const v = view(ctx);
      return v instanceof Response
        ? v
        : {
            scope: v.scope,
            teamId: v.teamId,
            labels: v.rows.map((row) => output(row, v)),
          };
    });
    r.post('/channel-sections/preview', async (ctx) => {
      const v = view(ctx);
      if (v instanceof Response) return v;
      const rule = await ctx.json<SectionRow['rule']>();
      if (!rule || !validRule(rule)) return status(400);
      const channels = matches(v.visible, {
        ...rule,
        contains: rule.contains.trim(),
      });
      return {
        channels: channels
          .slice(0, 5)
          .map((c) => ({
            id: c.id,
            name: c.name,
            isParticipant: isParticipant(c, v.viewer),
          })),
        totalCount: channels.length,
      };
    });
    r.post('/channel-sections', (ctx) => save(ctx, true));
    r.patch('/channel-sections/:id', (ctx) => save(ctx, false));
    r.delete('/channel-sections/:id', (ctx) => {
      const v = view(ctx);
      if (v instanceof Response) return v;
      const row = v.rows.find((r) => r.id === ctx.params.id);
      if (!row) return status(404);
      v.sections.remove(row.id);
      return noContent();
    });
    r.put('/channel-sections/channels/:id', async (ctx) => {
      const v = view(ctx);
      if (v instanceof Response) return v;
      const id = ctx.params.id!;
      if (!v.visible.some((c) => c.id === id)) return status(404);
      const { labelId } = await ctx.json<{ labelId?: string | null }>();
      const dest = v.rows.find((row) => row.id === labelId);
      if (labelId && !dest) return status(404);
      if (dest?.rule) return status(400);
      takePicks(v, new Set([id]), dest?.id);
      if (dest && !dest.channelIds.includes(id))
        v.sections.update(dest.id, { channelIds: [...dest.channelIds, id] });
      return noContent();
    });
  },
  'channels-calls-notifications'
);
