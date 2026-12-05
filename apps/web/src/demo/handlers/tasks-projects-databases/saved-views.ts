/**
 * Saved views (Tasks, Projects, Email): definitions with revisions and a
 * personal order. Placeholders, so another domain may take them over; they
 * serve every `config.kind`.
 */

import type { DemoGraphqlContext } from '../../graphql/resolvers';
import { registerPlaceholderResolvers } from '../../graphql/resolvers';
import { status } from '../../runtime/reply';
import { defineRoutes } from '../../runtime/router';
import { emitGateway } from '../../runtime/ws/gateway';
import type { DemoStore } from '../../store/store';
import { isRecord, OWNER, TPD, TPD_KV } from './model';

export type SavedViewRow = {
  id: string;
  ownerId: string;
  name: string;
  kind: string;
  config: Record<string, unknown>;
  sharedTeamId: string | null;
  revision: number;
  appearance: unknown;
  createdAt: string;
  updatedAt: string;
};

export function savedViewsTable(store: DemoStore) {
  return store.table<SavedViewRow>(TPD.savedViews);
}

function orderKey(viewer: string, kind: string) {
  return `${TPD_KV.savedViewOrder}:${viewer}:${kind}`;
}

function visibleViews(context: DemoGraphqlContext, kind?: string | null) {
  const order = kind
    ? (context.store.kv.get<string[]>(orderKey(context.viewerId, kind)) ?? [])
    : [];
  const position = (id: string) => {
    const index = order.indexOf(id);
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };
  return savedViewsTable(context.store)
    .list(
      (view) =>
        (!kind || view.kind === kind) &&
        (view.ownerId === context.viewerId || view.sharedTeamId !== null)
    )
    .sort(
      (a, b) =>
        position(a.id) - position(b.id) ||
        a.createdAt.localeCompare(b.createdAt)
    );
}

function toGraphql(view: SavedViewRow) {
  return {
    __typename: 'GraphqlSavedView',
    id: view.id,
    ownerId: view.ownerId,
    name: view.name,
    config: view.config,
    sharedTeamId: view.sharedTeamId,
    revision: view.revision,
    appearance: view.appearance ?? null,
    createdAt: view.createdAt,
    updatedAt: view.updatedAt,
  };
}

function changed(kind: string | null) {
  emitGateway({ type: 'saved_views_changed', data: { kind } });
}

function conflict(): never {
  throw new Error('The saved view changed meanwhile (revision conflict).');
}

registerPlaceholderResolvers({
  GraphqlUser: {
    savedViews: (_source, args, context) => {
      const all = visibleViews(context, (args.kind as string | null) ?? null);
      const offset = Number(args.after ?? 0) || 0;
      const first = typeof args.first === 'number' ? args.first : 50;
      const next = offset + first;
      return {
        __typename: 'GraphqlSavedViewPage',
        nodes: all.slice(offset, next).map(toGraphql),
        nextCursor: next < all.length ? String(next) : null,
      };
    },
    savedView: (_source, args, context) => {
      const view = savedViewsTable(context.store).get(String(args.id));
      if (!view) return null;
      if (view.ownerId !== context.viewerId && !view.sharedTeamId) return null;
      return toGraphql(view);
    },
  },
  CompleteMutationRoot: {
    createSavedView: (_source, args, context) => {
      const input = args.input as Record<string, unknown>;
      const config = isRecord(input.config) ? input.config : {};
      const now = new Date().toISOString();
      const row: SavedViewRow = {
        id: String(input.id),
        ownerId: context.viewerId,
        name: String(input.name ?? ''),
        kind: String(config.kind ?? 'tasks'),
        config,
        sharedTeamId: (input.sharedTeamId as string | null) ?? null,
        revision: 1,
        appearance: input.appearance ?? null,
        createdAt: now,
        updatedAt: now,
      };
      savedViewsTable(context.store).upsert(row);
      changed(row.kind);
      return toGraphql(row);
    },
    updateSavedView: (_source, args, context) => {
      const input = args.input as Record<string, unknown>;
      const view = savedViewsTable(context.store).get(String(input.id));
      if (!view) throw new Error('Saved view not found');
      if (Number(input.expectedRevision) !== view.revision) conflict();
      const patch: Partial<SavedViewRow> = {
        revision: view.revision + 1,
        updatedAt: new Date().toISOString(),
      };
      if (typeof input.name === 'string') patch.name = input.name;
      if (isRecord(input.config)) {
        patch.config = input.config;
        patch.kind = String(input.config.kind ?? view.kind);
      }
      if (isRecord(input.sharing)) {
        patch.sharedTeamId = (input.sharing.teamId as string | null) ?? null;
      }
      const next = savedViewsTable(context.store).update(view.id, patch)!;
      changed(next.kind);
      return toGraphql(next);
    },
    deleteSavedView: (_source, args, context) => {
      const input = args.input as Record<string, unknown>;
      const view = savedViewsTable(context.store).get(String(input.id));
      if (!view) return String(input.id);
      if (Number(input.expectedRevision) !== view.revision) conflict();
      savedViewsTable(context.store).remove(view.id);
      changed(view.kind);
      return view.id;
    },
    reorderSavedViews: (_source, args, context) => {
      const input = args.input as { kind: string; ids: string[] };
      context.store.kv.set(orderKey(context.viewerId, input.kind), [
        ...input.ids,
      ]);
      changed(input.kind);
      return visibleViews(context, input.kind).map(toGraphql);
    },
  },
});

/**
 * The older REST views (`/saved_views`), which Customers still saves its
 * lists with: the configuration is the client's own and stored as sent.
 */
type LegacyViewRow = {
  id: string;
  userId: string;
  name: string;
  config: unknown;
  appearance?: unknown;
  createdAt: string;
  updatedAt: string;
};

const LEGACY_VIEWS_TABLE = 'tpd_legacy_views';
const LEGACY_EXCLUDED_KV = 'tpd:legacy-views-excluded';

function legacyViews(store: DemoStore) {
  return store.table<LegacyViewRow>(LEGACY_VIEWS_TABLE);
}

defineRoutes(
  'dss',
  (r) => {
    r.get('/saved_views', (ctx) => {
      const viewer = ctx.store.session.userId ?? '';
      return {
        views: legacyViews(ctx.store).list((view) => view.userId === viewer),
        excludedDefaultViews:
          ctx.store.kv.get<unknown[]>(`${LEGACY_EXCLUDED_KV}:${viewer}`) ?? [],
      };
    });

    r.post('/saved_views', async (ctx) => {
      const body = await ctx.json<Partial<LegacyViewRow>>();
      const now = new Date().toISOString();
      const view: LegacyViewRow = {
        id: ctx.ids.fresh(),
        userId: ctx.store.session.userId ?? '',
        name: String(body?.name ?? ''),
        config: body?.config ?? {},
        ...(body?.appearance === undefined
          ? {}
          : { appearance: body.appearance }),
        createdAt: now,
        updatedAt: now,
      };
      legacyViews(ctx.store).insert(view);
      return view;
    });

    r.post('/saved_views/exclude_default', async (ctx) => {
      const viewer = ctx.store.session.userId ?? '';
      const key = `${LEGACY_EXCLUDED_KV}:${viewer}`;
      const excluded = ctx.store.kv.get<unknown[]>(key) ?? [];
      ctx.store.kv.set(key, [...excluded, await ctx.json<unknown>()]);
      return {};
    });

    r.patch('/saved_views/:id', async (ctx) => {
      const body = await ctx.json<Partial<LegacyViewRow>>();
      const updated = legacyViews(ctx.store).update(ctx.params.id ?? '', {
        ...(typeof body?.name === 'string' ? { name: body.name } : {}),
        ...(body?.config === undefined ? {} : { config: body.config }),
        ...(body?.appearance === undefined
          ? {}
          : { appearance: body.appearance }),
        updatedAt: new Date().toISOString(),
      });
      return updated ?? status(404, { error: 'not found' });
    });

    r.delete('/saved_views/:id', (ctx) => {
      legacyViews(ctx.store).remove(ctx.params.id ?? '');
      return {};
    });

    r.put('/saved_views/definitions/:id/appearance', async (ctx) => {
      const body = await ctx.json<Record<string, unknown>>();
      const view = savedViewsTable(ctx.store).get(ctx.params.id ?? '');
      if (view) {
        savedViewsTable(ctx.store).update(view.id, {
          appearance: body ?? null,
          updatedAt: new Date().toISOString(),
        });
        changed(view.kind);
      }
      return {};
    });
  },
  OWNER
);
