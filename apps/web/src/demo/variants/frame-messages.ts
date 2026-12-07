/**
 * The messages between a variant's page and its live frame. Free of app
 * modules, so both sides can import it. Every message is an object with a
 * `type` from below; each side takes messages only from the other's window
 * and its own origin.
 *
 * A frame loads chromeless (`?demo-chrome=none`, `mode.ts`): the page draws
 * the navigation and drives the app's own through these messages. The
 * frame's `FrameNavBridge` (`frame-nav.tsx`) answers them; its first
 * `VARIANT_NAV` says it is alive. `FRAME_READY` (`booking/frame-ready.ts`)
 * stays the "settled" signal and follows `VARIANT_PAINTED`.
 */

/** Page → frame: `{ type, path }`, open this route in place. */
export const VARIANT_ROUTE = 'macro:demo-variant-route';

/** Frame → page: `{ type, path }`, the route the frame shows now. */
export const VARIANT_LOCATION = 'macro:demo-variant-location';

/** Frame → page: `{ type }`, the first view has drawn its content. */
export const VARIANT_PAINTED = 'macro:demo-variant-painted';

/**
 * Frame → page: the app's modules as its sidebar would list them, in order;
 * the one shown now; and what each holds unread. Posted when any of it
 * changes.
 */
export const VARIANT_NAV = 'macro:demo-variant-nav';

/**
 * Page → frame: `{ type, viewId, split?, preload? }`, press this module as
 * its sidebar row would (Shift with `split`), or only load its code
 * (`preload`). Pressing the module already shown opens its home route.
 */
export const VARIANT_VIEW = 'macro:demo-variant-view';

/** Page → frame: `{ type, command }`, open the app's search or its New menu. */
export const VARIANT_COMMAND = 'macro:demo-variant-command';

/**
 * Frame → page: `{ type, key: 'tab', n }` (Alt+1…9), `{ type, key: 'focus' }`
 * (Alt+F) or `{ type, key: 'escape' }`, pressed while the frame had focus.
 */
export const VARIANT_KEY = 'macro:demo-variant-key';

/** One module the frame's navigation lists: its view id and home route. */
export type VariantNavItem = { id: string; href: string };

/**
 * What a module's sidebar row shows beside its name: unread as a dot, and
 * the number if shown; on Chat an ongoing call (`activeCall`), on Calendar
 * the next meeting's time (`badge`, e.g. `Now`, `12m`). Macro's row shows
 * the call first, then the badge, then the number, then the dot.
 */
export type VariantNavUnread = {
  has: boolean;
  count?: number;
  activeCall?: boolean;
  badge?: string;
};

export type VariantNavMessage = {
  type: typeof VARIANT_NAV;
  items: VariantNavItem[];
  /** The module shown now; the last one shown while none matches. */
  active?: string;
  unread: Record<string, VariantNavUnread>;
};

export type VariantViewMessage = {
  type: typeof VARIANT_VIEW;
  viewId: string;
  split?: boolean;
  preload?: boolean;
};

export type VariantCommand = 'search' | 'create';

export type VariantCommandMessage = {
  type: typeof VARIANT_COMMAND;
  command: VariantCommand;
};

export type VariantKey =
  | { key: 'tab'; n: number }
  | { key: 'focus' }
  | { key: 'escape' };

export type VariantKeyMessage = { type: typeof VARIANT_KEY } & VariantKey;

/** `data` as a `VARIANT_VIEW` message, or undefined. */
export function asViewMessage(data: unknown): VariantViewMessage | undefined {
  const value = data as Partial<VariantViewMessage> | null;
  if (value?.type !== VARIANT_VIEW || typeof value.viewId !== 'string')
    return undefined;
  return {
    type: VARIANT_VIEW,
    viewId: value.viewId,
    split: value.split === true,
    preload: value.preload === true,
  };
}

/** `data` as a `VARIANT_COMMAND` message, or undefined. */
export function asCommandMessage(
  data: unknown
): VariantCommandMessage | undefined {
  const value = data as Partial<VariantCommandMessage> | null;
  if (value?.type !== VARIANT_COMMAND) return undefined;
  if (value.command !== 'search' && value.command !== 'create')
    return undefined;
  return { type: VARIANT_COMMAND, command: value.command };
}

/** `data` as a `VARIANT_NAV` message, or undefined. */
export function asNavMessage(data: unknown): VariantNavMessage | undefined {
  const value = data as Partial<VariantNavMessage> | null;
  if (value?.type !== VARIANT_NAV || !Array.isArray(value.items))
    return undefined;
  const items = value.items.filter(
    (item): item is VariantNavItem =>
      typeof item?.id === 'string' && typeof item.href === 'string'
  );
  return {
    type: VARIANT_NAV,
    items,
    active: typeof value.active === 'string' ? value.active : undefined,
    unread:
      value.unread && typeof value.unread === 'object' ? value.unread : {},
  };
}

/** `data` as a `VARIANT_KEY` message, or undefined. */
export function asKeyMessage(data: unknown): VariantKey | undefined {
  const value = data as { type?: unknown; key?: unknown; n?: unknown } | null;
  if (value?.type !== VARIANT_KEY) return undefined;
  if (value.key === 'focus' || value.key === 'escape')
    return { key: value.key };
  if (
    value.key === 'tab' &&
    typeof value.n === 'number' &&
    Number.isInteger(value.n) &&
    value.n >= 1 &&
    value.n <= 9
  )
    return { key: 'tab', n: value.n };
  return undefined;
}
