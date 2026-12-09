/**
 * Home widgets (`/dss/home-widgets`): the documents and databases a person
 * shows on their Home, which includes the HTML pages they add as dashboards.
 * They live in kv per viewer (`home-widgets:<userId>`), so they survive a
 * reload and follow the person across the demo's locales' sessions as the
 * server's list follows them across devices. The list holds only items the
 * viewer can still open; adding is idempotent; Home takes at most
 * `MAX_WIDGETS`, then answers 409, as the server does.
 */
import type { HomeWidgetResponse } from '@service-storage/generated/schemas/homeWidgetResponse';
import type { HomeWidgetSettings } from '@service-storage/generated/schemas/homeWidgetSettings';
import { noContent, status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import { findDocument, viewerId } from '../documents-editors/model';
import { DB } from '../tasks-projects-databases/databases-model';

/** What Home shows at most, as the server's limit (the "full" message says 6). */
export const MAX_WIDGETS = 6;

/** `home-widgets:<viewer>` → the viewer's widgets, in order. */
export const HOME_WIDGETS_KEY = 'home-widgets:';

export type StoredWidget = {
  itemType: 'document' | 'database';
  itemId: string;
  addedAt: string;
  settings: HomeWidgetSettings;
};

function keyOf(ctx: DemoCtx): string {
  return `${HOME_WIDGETS_KEY}${viewerId(ctx)}`;
}

function read(ctx: DemoCtx): StoredWidget[] {
  return ctx.store.kv.get<StoredWidget[]>(keyOf(ctx)) ?? [];
}

function write(ctx: DemoCtx, widgets: StoredWidget[]): void {
  ctx.store.kv.set(keyOf(ctx), widgets);
}

/** The widget as the app reads it, or `undefined` when the item can't be opened. */
function describe(
  ctx: DemoCtx,
  stored: StoredWidget
): HomeWidgetResponse | undefined {
  if (stored.itemType === 'database') {
    const database = DB.databases(ctx.store).get(stored.itemId);
    if (!database || database.trashedAt) return undefined;
    return {
      addedAt: stored.addedAt,
      fileType: null,
      itemId: stored.itemId,
      itemType: 'database',
      name: database.name,
      ownerId: database.ownerId,
      settings: stored.settings,
    };
  }
  const document = findDocument(ctx, stored.itemId);
  if (!document || document.deletedAt) return undefined;
  return {
    addedAt: stored.addedAt,
    fileType: document.fileType,
    itemId: stored.itemId,
    itemType: 'document',
    name: document.name,
    ownerId: document.ownerId,
    settings: stored.settings,
  };
}

function isSettings(value: unknown): value is HomeWidgetSettings {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

defineRoutes(
  'dss',
  (r) => {
    r.get('/home-widgets', (ctx) => ({
      widgets: read(ctx).flatMap((stored) => describe(ctx, stored) ?? []),
    }));

    r.post('/home-widgets', async (ctx) => {
      const body = await ctx
        .json<{
          entityType?: string;
          entityId?: string;
          settings?: unknown;
        }>()
        .catch(() => undefined);
      const itemType = body?.entityType;
      const itemId = body?.entityId;
      if (
        (itemType !== 'document' && itemType !== 'database') ||
        typeof itemId !== 'string' ||
        itemId === ''
      ) {
        return status(400, { message: 'a document or database is required' });
      }
      const stored: StoredWidget = {
        itemType,
        itemId,
        addedAt: ctx.now().toISOString(),
        settings: isSettings(body?.settings) ? body.settings : {},
      };
      if (!describe(ctx, stored)) return status(404, { message: 'not found' });

      const widgets = read(ctx);
      if (widgets.some((widget) => widget.itemId === itemId)) {
        return noContent();
      }
      if (widgets.length >= MAX_WIDGETS) {
        return status(409, { message: 'Home is full' });
      }
      write(ctx, [...widgets, stored]);
      return noContent();
    });

    r.put('/home-widgets/order', async (ctx) => {
      const body = await ctx.json<{ itemIds?: unknown }>().catch(() => ({}));
      const order = (body as { itemIds?: unknown }).itemIds;
      if (!Array.isArray(order)) return status(400, { message: 'bad order' });
      const widgets = read(ctx);
      const rank = (itemId: string) => {
        const at = order.indexOf(itemId);
        return at < 0 ? order.length : at;
      };
      // Stable: widgets the order leaves out keep their places, last.
      write(
        ctx,
        [...widgets].sort((a, b) => rank(a.itemId) - rank(b.itemId))
      );
      return noContent();
    });

    r.patch('/home-widgets/:id', async (ctx) => {
      const id = ctx.params.id ?? '';
      const widgets = read(ctx);
      if (!widgets.some((widget) => widget.itemId === id)) {
        return status(404, { message: 'not on Home' });
      }
      const settings = await ctx.json<unknown>().catch(() => undefined);
      if (!isSettings(settings))
        return status(400, { message: 'bad settings' });
      write(
        ctx,
        widgets.map((widget) =>
          widget.itemId === id ? { ...widget, settings } : widget
        )
      );
      return noContent();
    });

    r.delete('/home-widgets/:id', (ctx) => {
      const id = ctx.params.id ?? '';
      write(
        ctx,
        read(ctx).filter((widget) => widget.itemId !== id)
      );
      return noContent();
    });
  },
  'home-widgets'
);
