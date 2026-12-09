/**
 * Items on a person's Home, as widgets: which items can go there, how each
 * kind shows, how tall a widget may be, when one that hasn't loaded counts as
 * failed, and moving one in the order.
 */

import type { EntityData } from '@entity';
import { match } from 'ts-pattern';
import { isHtmlFileType } from './html-widget';

/** The tallest a widget shows on desktop Home; taller content scrolls inside. */
export const DESKTOP_WIDGET_MAX_HEIGHT = 480;

/**
 * The tallest a widget shows on touch Home, where the Notifications list
 * must stay in reach below the widgets.
 */
export const TOUCH_WIDGET_MAX_HEIGHT = 240;

/**
 * How long a widget has to report ready before Home collapses it to its
 * failure line: a widget that never loads must not hold its slot.
 */
export const WIDGET_READY_TIMEOUT_MS = 8000;

/**
 * Where a widget stands: `loading` until it says it is ready, `failed` when
 * its item was refused or could not start.
 */
export type WidgetLoadState = 'loading' | 'ready' | 'failed';

/** An item that can go on Home, and what choosing how it shows needs. */
export type HomeItem = {
  itemType: 'document' | 'database';
  itemId: string;
  fileType?: string | null;
};

/**
 * The item an entity is on Home, or `undefined` when Home can't show it.
 * Published artifacts (`fileType: 'artifact'`) stay out: they are added
 * through their own flow. An HTML page is a document: it goes on Home as a
 * dashboard tile.
 */
export function homeItem(entity: EntityData): HomeItem | undefined {
  return match(entity)
    .with({ type: 'database' }, (database) => ({
      itemType: 'database' as const,
      itemId: database.id,
    }))
    .with({ type: 'document', fileType: 'artifact' }, () => undefined)
    .with({ type: 'document' }, (document) => ({
      itemType: 'document' as const,
      itemId: document.id,
      fileType: document.fileType,
    }))
    .otherwise(() => undefined);
}

/**
 * How a widget shows its item: a database's table, a note or canvas live in
 * its editor, an HTML page live in its sandboxed frame, or any other
 * document as a card.
 */
export type WidgetView = 'database' | 'editor' | 'html' | 'card';

/** Document file types Home shows live in their editor. */
const EDITOR_FILE_TYPES = new Set(['md', 'canvas']);

export function widgetView(
  item: Pick<HomeItem, 'itemType' | 'fileType'>
): WidgetView {
  if (item.itemType === 'database') return 'database';
  if (isHtmlFileType(item.fileType)) return 'html';
  if (item.fileType && EDITOR_FILE_TYPES.has(item.fileType)) return 'editor';
  return 'card';
}

/**
 * The order with `itemId` moved `delta` places (−1 up, 1 down), or
 * `undefined` when it can't move that way.
 */
export function moveWidget(
  order: readonly string[],
  itemId: string,
  delta: -1 | 1
): string[] | undefined {
  const from = order.indexOf(itemId);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= order.length) return undefined;

  const next = [...order];
  next.splice(from, 1);
  next.splice(to, 0, itemId);
  return next;
}

/**
 * The heights a dashboard tile can take, shortest first: the person steps
 * through them from the tile's menu.
 */
export const TILE_HEIGHT_STEPS = [240, 360, 480, 640] as const;

/** The height of a tile that was never resized. */
export const DEFAULT_TILE_HEIGHT = 360;

/**
 * How tall a widget shows on desktop Home: a dashboard tile takes the height
 * the person chose (the nearest step to what is stored), any other widget the
 * fixed maximum.
 */
export function desktopWidgetHeight(
  widget: Pick<HomeItem, 'itemType' | 'fileType'> & {
    settings: { height?: number | null };
  }
): number {
  if (widgetView(widget) !== 'html') return DESKTOP_WIDGET_MAX_HEIGHT;
  const stored = widget.settings.height;
  if (typeof stored !== 'number' || !Number.isFinite(stored))
    return DEFAULT_TILE_HEIGHT;

  return TILE_HEIGHT_STEPS.reduce((nearest, step) =>
    Math.abs(step - stored) < Math.abs(nearest - stored) ? step : nearest
  );
}

/**
 * The next taller (1) or shorter (−1) step from `height`, or `undefined` at
 * either end.
 */
export function resizeTile(height: number, delta: -1 | 1): number | undefined {
  const at = TILE_HEIGHT_STEPS.findIndex((step) => step >= height);
  const from = at < 0 ? TILE_HEIGHT_STEPS.length - 1 : at;
  return TILE_HEIGHT_STEPS[from + delta];
}
