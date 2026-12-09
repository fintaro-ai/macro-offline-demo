/**
 * The menu line's menus, pure: which menus there are, which items each
 * holds for the windows on the desk, and what an item asks of the frame.
 * The shell runs the actions (`MenuAction`); nothing here touches the frame.
 *
 * File, Edit, View and Window follow the front window: its module opens in a
 * new window, it closes, minimizes, zooms or snaps, and the arrangement
 * undoes and redoes. A last pane cannot close (Macro keeps one open).
 */
import type { TranslationKey } from '@app/lib/i18n';
import type {
  VariantArrange,
  VariantCommand,
  VariantWindowInfo,
  VariantWindowOp,
} from '../frame-messages';
import { frontWindow, windowEntry, windowName, zoomOp } from './desk';

export type MenuId = 'file' | 'edit' | 'view' | 'window';

export const MENU_IDS: readonly MenuId[] = ['file', 'edit', 'view', 'window'];

export const MENU_LABELS: Record<MenuId, TranslationKey> = {
  file: 'demoVariants.werkbankMenuFile',
  edit: 'demoVariants.werkbankMenuEdit',
  view: 'demoVariants.werkbankMenuView',
  window: 'demoVariants.werkbankMenuWindow',
};

/** What the menus know of the desk. */
export type MenuContext = {
  /** The frame's windows, back to front; empty on a page without a desk. */
  windows: readonly VariantWindowInfo[];
  overview: boolean;
  desktop: boolean;
};

export type MenuItemId =
  | 'new-window'
  | 'search'
  | 'new'
  | 'close'
  | 'exit'
  | 'undo'
  | 'redo'
  | 'overview'
  | 'desktop'
  | 'arrange-cascade'
  | 'arrange-tile'
  | 'arrange-halves'
  | 'arrange-max'
  | 'minimize'
  | 'zoom'
  | 'snap-left'
  | 'snap-right'
  | `focus:${string}`;

export type MenuItem =
  | { kind: 'separator' }
  | { kind: 'heading'; label: TranslationKey }
  | {
      kind: 'item';
      id: MenuItemId;
      label: TranslationKey;
      enabled: boolean;
      /** A shortcut written as keys (`Alt+M`), for the item's hint. */
      shortcut?: string;
      /** A window item's own title, instead of a translated label. */
      text?: string;
      checked?: boolean;
    };

export type MenuDef = { id: MenuId; items: MenuItem[] };

/** What an item asks for: the page runs it. */
export type MenuAction =
  | { kind: 'window'; op: VariantWindowOp }
  | { kind: 'command'; command: VariantCommand }
  | { kind: 'open'; viewId: string }
  | { kind: 'exit' };

const SEPARATOR: MenuItem = { kind: 'separator' };

function item(
  id: MenuItemId,
  label: TranslationKey,
  enabled: boolean,
  shortcut?: string
): MenuItem {
  return { kind: 'item', id, label, enabled, shortcut };
}

/** The menus for the windows on the desk. */
export function menuModel(context: MenuContext): MenuDef[] {
  const front = frontWindow(context.windows);
  const hasDesk = context.windows.length > 0;
  const hasFront = front !== undefined;
  const canClose = hasFront && context.windows.length > 1;
  const entry = front ? windowEntry(front) : undefined;
  const windowItems: MenuItem[] = context.windows
    .filter((win) => win.title !== '')
    .reverse()
    .map((win) => ({
      kind: 'item',
      id: `focus:${win.pane}`,
      label: 'demoVariants.werkbankOpenWindows',
      enabled: true,
      text: windowName(win),
      checked: win.pane === front?.pane,
    }));
  return [
    {
      id: 'file',
      items: [
        item(
          'new-window',
          'demoVariants.werkbankNewWindow',
          entry !== undefined
        ),
        item('new', 'demoVariants.werkbankNewMenu', true),
        item('search', 'demoVariants.werkbankSearch', true),
        SEPARATOR,
        item('close', 'demoVariants.werkbankCloseWindow', canClose, 'Alt+W'),
        SEPARATOR,
        item('exit', 'demoVariants.werkbankExit', true),
      ],
    },
    {
      id: 'edit',
      items: [
        item('undo', 'demoVariants.werkbankUndoLayout', hasDesk),
        item('redo', 'demoVariants.werkbankRedoLayout', hasDesk),
      ],
    },
    {
      id: 'view',
      items: [
        item('overview', 'demoVariants.werkbankOverview', hasDesk, 'Alt+O'),
        item('desktop', 'demoVariants.werkbankDesktop', hasDesk, 'Alt+D'),
        SEPARATOR,
        { kind: 'heading', label: 'demoVariants.werkbankArrange' },
        item('arrange-cascade', 'demoVariants.werkbankArrangeCascade', hasDesk),
        item('arrange-tile', 'demoVariants.werkbankArrangeTile', hasDesk),
        item('arrange-halves', 'demoVariants.werkbankArrangeHalves', hasDesk),
        item('arrange-max', 'demoVariants.werkbankArrangeMax', hasDesk),
      ],
    },
    {
      id: 'window',
      items: [
        item('minimize', 'demoVariants.werkbankMinimize', hasFront, 'Alt+M'),
        item('zoom', 'demoVariants.werkbankZoom', hasFront),
        item('snap-left', 'demoVariants.werkbankSnapLeft', hasFront, 'Alt+←'),
        item('snap-right', 'demoVariants.werkbankSnapRight', hasFront, 'Alt+→'),
        ...(windowItems.length > 0
          ? [
              SEPARATOR,
              {
                kind: 'heading',
                label: 'demoVariants.werkbankOpenWindows',
              } as MenuItem,
              ...windowItems,
            ]
          : []),
      ],
    },
  ];
}

/** An item that is not a window of the Window menu. */
type FixedItemId = Exclude<MenuItemId, `focus:${string}`>;

/** What an item asks of the page for the windows on the desk, or undefined. */
type Resolve = (
  context: MenuContext,
  front: VariantWindowInfo | undefined
) => MenuAction | undefined;

const windowOp = (op: VariantWindowOp): MenuAction => ({ kind: 'window', op });

/** An item that needs the front window and asks for an op on it. */
const onFront =
  (ask: (front: VariantWindowInfo) => MenuAction | undefined): Resolve =>
  (_context, front) =>
    front ? ask(front) : undefined;

const arrange =
  (mode: VariantArrange): Resolve =>
  () =>
    windowOp({ op: 'arrange', mode });

const snap = (zone: 'left' | 'right'): Resolve =>
  onFront((front) => windowOp({ op: 'snap', pane: front.pane, zone }));

/** Every fixed item and what choosing it asks for. */
const RESOLVERS: Record<FixedItemId, Resolve> = {
  search: () => ({ kind: 'command', command: 'search' }),
  new: () => ({ kind: 'command', command: 'create' }),
  exit: () => ({ kind: 'exit' }),
  undo: () => windowOp({ op: 'undo' }),
  redo: () => windowOp({ op: 'redo' }),
  overview: (context) => windowOp({ op: 'overview', on: !context.overview }),
  desktop: (context) => windowOp({ op: 'desktop', on: !context.desktop }),
  'arrange-cascade': arrange('cascade'),
  'arrange-tile': arrange('tile'),
  'arrange-halves': arrange('halves'),
  'arrange-max': arrange('max'),
  'new-window': onFront((front) => {
    const viewId = windowEntry(front);
    return viewId ? { kind: 'open', viewId } : undefined;
  }),
  // A last pane cannot close (Macro keeps one open).
  close: (context, front) =>
    front && context.windows.length > 1
      ? windowOp({ op: 'close', pane: front.pane })
      : undefined,
  minimize: onFront((front) => windowOp({ op: 'minimize', pane: front.pane })),
  zoom: onFront((front) => windowOp(zoomOp(front))),
  'snap-left': snap('left'),
  'snap-right': snap('right'),
};

/** A window of the Window menu: a minimized one comes back, the others come forward. */
function focusAction(
  pane: string,
  context: MenuContext
): MenuAction | undefined {
  const win = context.windows.find((each) => each.pane === pane);
  if (!win) return undefined;
  return windowOp({ op: win.state === 'min' ? 'restore' : 'focus', pane });
}

function isFixedItem(id: MenuItemId): id is FixedItemId {
  return !id.startsWith('focus:');
}

/**
 * What choosing `id` asks of the page, or undefined when it cannot run (a
 * window item with no front window, an unknown id).
 */
export function menuAction(
  id: MenuItemId,
  context: MenuContext
): MenuAction | undefined {
  if (!isFixedItem(id)) return focusAction(id.slice('focus:'.length), context);
  return RESOLVERS[id]?.(context, frontWindow(context.windows));
}

/** The enabled items of a menu, in order: what the arrow keys walk. */
export function enabledItems(menu: MenuDef): MenuItemId[] {
  return menu.items.flatMap((each) =>
    each.kind === 'item' && each.enabled ? [each.id] : []
  );
}

/** The next menu after `id` (a step of 1 or -1), wrapping around. */
export function stepMenu(id: MenuId, step: 1 | -1): MenuId {
  const index = MENU_IDS.indexOf(id);
  return MENU_IDS[(index + step + MENU_IDS.length) % MENU_IDS.length] ?? id;
}
