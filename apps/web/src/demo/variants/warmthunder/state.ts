/**
 * Warmthunder's state: the settings, the wallpaper, the rail, and each
 * layout's own arrangement. The tab layout (`warmthunder-tabs`) keeps the tab
 * in front and the one beside it; the window desktop (`warmthunder`) keeps
 * its own front tab (for the phone width, where it shows tabs) and its
 * windows (`DeskLayout`, `kit/desk-layout.ts`): which, where, in which state
 * and stacking. Switching layout never moves the other's arrangement.
 *
 * Saved per browser under `macro-demo:world:variant-warmthunder` (a
 * per-viewer convenience: what the kit shows, never Macro data) through
 * `kit/persist.ts`; anything unreadable falls back to the defaults. The
 * world prefix keeps it through a language or start switch (`?demo-locale`,
 * `?demo-start`) and clears it with `?demo-reset` (`lifecycle.ts`), as the
 * link's UI kit (`ui-request.ts`).
 *
 * Older saves migrate: a v2 save (one arrangement for both layouts) gives
 * both its tabs, and the desk its front tab as window 0 and the tab beside
 * it as window 1, the two snapped left and right; a v1 save (the first
 * window desktop, under the old key) keeps its introduction mark, settings,
 * wallpaper and the front space's windows with their free boxes.
 */
import { LOCAL_STORAGE_WORLD_PREFIX } from '../../store/persistence';
import {
  type DeskLayout,
  EMPTY_DESK,
  readDeskLayout,
  type SavedWindow,
  WINDOW_SOFT_CAP,
} from '../kit/desk-layout';
import { nativeWindowHref } from '../kit/native-window';
import {
  createKitStore,
  type KitStorageRead,
  type KitStorageWrite,
} from '../kit/persist';
import {
  DEFAULT_HIDDEN_TABS,
  DEFAULT_SETTINGS,
  isLive,
  MOTIONS,
  SETTING_RANGES,
  WALLPAPERS,
  type WtSettings,
  type WtWallpaperId,
  windowView,
} from './catalog';

export const STORAGE_KEY = `${LOCAL_STORAGE_WORLD_PREFIX}variant-warmthunder`;
/** The key before it, which every boot parameter's wipe cleared; read once. */
export const LEGACY_STORAGE_KEY = 'macro-demo-variant-warmthunder';
export const SCHEMA = 'macro-demo-variant-warmthunder/v3';
/** One arrangement for both layouts, read once to carry it over. */
export const SCHEMA_V2 = 'macro-demo-variant-warmthunder/v2';
/** The first window desktop's save, read once to carry its choices over. */
export const SCHEMA_V1 = 'macro-demo-variant-warmthunder/v1';

/** Which layout's arrangement a load or save is about. */
export type WtLayoutSlot = 'tabs' | 'windows';

/** A layout's tabs: the one in front and the one beside it. */
export type WtTabs = { active: string; split: string | null };

/**
 * The state a shell works with: what both layouts share, and its own
 * layout's tabs. The window desktop's windows are not in it (they are the
 * frame's, and undo never moves them): `loadDesk` and `saveDesk`.
 */
export type WtState = {
  schema: typeof SCHEMA;
  /** The introduction (`intro.ts`) has run or was skipped in this browser. */
  introSeen: boolean;
  settings: WtSettings;
  wallpaper: WtWallpaperId;
  /**
   * The tab in front: a Macro module's nav id (live) or a native view
   * (`board`, `notes`, `agenda`).
   */
  active: string;
  /** The tab beside it, or none. Never a second live tab: there is one frame. */
  split: string | null;
  /** The rail shows icons only. */
  railCollapsed: boolean;
  /** Tabs the configurator switched off, by id (`tabs.ts` leaves them out). */
  hiddenTabs: readonly string[];
};

/** What is saved: the shared choices and each layout's arrangement. */
export type WtSaved = {
  schema: typeof SCHEMA;
  introSeen: boolean;
  settings: WtSettings;
  wallpaper: WtWallpaperId;
  railCollapsed: boolean;
  hiddenTabs: readonly string[];
  tabs: WtTabs;
  windows: WtTabs & { desk: DeskLayout };
};

export function defaultState(): WtState {
  return {
    schema: SCHEMA,
    introSeen: false,
    settings: { ...DEFAULT_SETTINGS },
    wallpaper: 'alpine',
    active: 'mail',
    split: null,
    railCollapsed: false,
    hiddenTabs: [...DEFAULT_HIDDEN_TABS],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/** A tab id as Macro's nav ids and the native views spell them. */
function readTabId(value: unknown): string | undefined {
  return typeof value === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(value)
    ? value
    : undefined;
}

/** The configurator's switched-off tabs made safe: known spellings, once. */
function readHiddenTabs(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return [...DEFAULT_HIDDEN_TABS];
  const ids: string[] = [];
  for (const entry of value.slice(0, 64)) {
    const id = readTabId(entry);
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

function readWallpaper(value: unknown): WtWallpaperId | undefined {
  return typeof value === 'string' && value in WALLPAPERS
    ? (value as WtWallpaperId)
    : undefined;
}

function readSettings(value: unknown): WtSettings {
  const out: WtSettings = { ...DEFAULT_SETTINGS };
  if (!isRecord(value)) return out;
  if (
    value.theme === 'light' ||
    value.theme === 'dark' ||
    value.theme === 'auto'
  )
    out.theme = value.theme;
  if (typeof value.accent === 'string' && /^#[0-9a-f]{6}$/i.test(value.accent))
    out.accent = value.accent;
  if (typeof value.motion === 'string' && value.motion in MOTIONS)
    out.motion = value.motion as WtSettings['motion'];
  for (const key of [
    'reducedMotion',
    'focusBlur',
    'introReveal',
    'followBrand',
  ] as const) {
    if (typeof value[key] === 'boolean') out[key] = value[key];
  }
  for (const [key, [min, max]] of Object.entries(SETTING_RANGES) as [
    keyof typeof SETTING_RANGES,
    readonly [number, number],
  ][]) {
    const raw = value[key];
    if (typeof raw === 'number' && Number.isFinite(raw))
      out[key] = clamp(raw, min, max);
  }
  return out;
}

/** The split that may stand beside `active`: another tab, not a second live one. */
export function validSplit(
  active: string,
  split: string | null | undefined
): string | null {
  if (!split || split === active) return null;
  return isLive(active) && isLive(split) ? null : split;
}

export function defaultSaved(): WtSaved {
  const fresh = defaultState();
  return {
    schema: SCHEMA,
    introSeen: false,
    settings: fresh.settings,
    wallpaper: fresh.wallpaper,
    railCollapsed: false,
    hiddenTabs: fresh.hiddenTabs,
    tabs: { active: fresh.active, split: null },
    windows: { active: fresh.active, split: null, desk: EMPTY_DESK },
  };
}

/** A layout's tabs made safe. */
function readTabs(value: unknown): WtTabs {
  const fresh = defaultState();
  if (!isRecord(value)) return { active: fresh.active, split: null };
  const active = readTabId(value.active) ?? fresh.active;
  return { active, split: validSplit(active, readTabId(value.split)) };
}

/** A tab id's window: a native view's carries its route. */
function windowOfTab(id: string): SavedWindow {
  const win: SavedWindow = { id, state: 'normal', snap: 'none' };
  const view = windowView(id);
  if (view) win.href = nativeWindowHref(view);
  return win;
}

/**
 * The desk a v2 arrangement becomes: the tab in front as window 0 (placed by
 * the frame: centred, or maximized on a narrow desk), the tab beside it as
 * window 1, the two snapped left and right; window 0 in front.
 */
function deskOfTabs(tabs: WtTabs): DeskLayout {
  const front = windowOfTab(tabs.active);
  if (!tabs.split) return { windows: [front], order: [0], focused: 0 };
  return {
    windows: [
      { ...front, snap: 'left' },
      { ...windowOfTab(tabs.split), snap: 'right' },
    ],
    order: [1, 0],
    focused: 0,
  };
}

/** A v2 save: both layouts start from its one arrangement. */
function migrateV2(data: Record<string, unknown>): WtSaved {
  const fresh = defaultSaved();
  const tabs = readTabs(data);
  return {
    ...fresh,
    introSeen: data.introSeen === true,
    settings: readSettings(data.settings),
    wallpaper: readWallpaper(data.wallpaper) ?? fresh.wallpaper,
    railCollapsed: data.railCollapsed === true,
    tabs,
    windows: { ...tabs, desk: deskOfTabs(tabs) },
  };
}

const isShare = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** A v1 window: its free box (`geo.wide`), minimized, snapped left or right. */
function v1Window(value: Record<string, unknown>): SavedWindow | undefined {
  const id = readTabId(value.id);
  if (!id || value.closed === true) return undefined;
  const win = windowOfTab(id);
  const wide = isRecord(value.geo) ? value.geo.wide : undefined;
  if (isRecord(wide)) {
    const { x, y, w, h } = wide;
    if (isShare(x) && isShare(y) && isShare(w) && isShare(h))
      win.rect = { left: x, top: y, width: w, height: h };
  }
  if (value.minimized === true) win.state = 'min';
  if (value.snap === 'left' || value.snap === 'right') win.snap = value.snap;
  return win;
}

/**
 * A v1 save's choices: the seen mark, settings, wallpaper, and the front
 * space's front window and open windows, for both layouts.
 */
function migrateV1(data: Record<string, unknown>): WtSaved {
  const fresh = defaultSaved();
  const spaces = Array.isArray(data.spaces) ? data.spaces.filter(isRecord) : [];
  const index =
    typeof data.spaceIndex === 'number' && Number.isInteger(data.spaceIndex)
      ? data.spaceIndex
      : 0;
  const front = spaces[index] ?? spaces[0];
  const active = readTabId(front?.active) ?? fresh.tabs.active;
  const windows = (Array.isArray(front?.windows) ? front.windows : [])
    .filter(isRecord)
    .map(v1Window)
    .filter((win): win is SavedWindow => win !== undefined)
    .slice(0, WINDOW_SOFT_CAP);
  const focused = windows.findIndex((win) => win.id === active);
  const order = windows.map((_, at) => at);
  if (focused >= 0) order.push(...order.splice(focused, 1));
  const desk: DeskLayout =
    windows.length > 0
      ? { windows, order, focused: focused >= 0 ? focused : windows.length - 1 }
      : deskOfTabs({ active, split: null });
  return {
    ...fresh,
    introSeen: data.introSeen === true,
    settings: readSettings(data.settings),
    wallpaper: readWallpaper(spaces[0]?.wallpaper) ?? fresh.wallpaper,
    tabs: { active, split: null },
    windows: { active, split: null, desk },
  };
}

/** A saved value made safe (unknown fields dropped, the rest bounded) and migrated. */
export function validateSaved(data: unknown): WtSaved {
  if (!isRecord(data)) return defaultSaved();
  if (data.schema === SCHEMA_V1) return migrateV1(data);
  if (data.schema === SCHEMA_V2) return migrateV2(data);
  if (data.schema !== SCHEMA) return defaultSaved();
  const fresh = defaultSaved();
  const windows = isRecord(data.windows) ? data.windows : {};
  return {
    schema: SCHEMA,
    introSeen: data.introSeen === true,
    settings: readSettings(data.settings),
    wallpaper: readWallpaper(data.wallpaper) ?? fresh.wallpaper,
    railCollapsed: data.railCollapsed === true,
    hiddenTabs: readHiddenTabs(data.hiddenTabs),
    tabs: readTabs(data.tabs),
    windows: {
      ...readTabs(windows),
      desk: readDeskLayout(windows.desk, readTabId),
    },
  };
}

/** The state a layout's shell works with. */
export function stateFor(saved: WtSaved, slot: WtLayoutSlot): WtState {
  const tabs = slot === 'tabs' ? saved.tabs : saved.windows;
  return {
    schema: SCHEMA,
    introSeen: saved.introSeen,
    settings: saved.settings,
    wallpaper: saved.wallpaper,
    active: tabs.active,
    split: tabs.split,
    railCollapsed: saved.railCollapsed,
    hiddenTabs: saved.hiddenTabs,
  };
}

/** A saved state made safe, as a layout's shell works with it. */
export function validateState(
  data: unknown,
  slot: WtLayoutSlot = 'tabs'
): WtState {
  return stateFor(validateSaved(data), slot);
}

const STORE = createKitStore<WtSaved>({
  key: STORAGE_KEY,
  legacyKeys: [LEGACY_STORAGE_KEY],
  validate: validateSaved,
  fresh: defaultSaved,
});

type WtStorage = (KitStorageRead & KitStorageWrite) | undefined;

/** Everything saved, made safe. */
export function loadSaved(storage: KitStorageRead | undefined): WtSaved {
  return STORE.load(storage);
}

export function loadState(
  storage: KitStorageRead | undefined,
  slot: WtLayoutSlot = 'tabs'
): WtState {
  return stateFor(loadSaved(storage), slot);
}

/** Saves the shared choices and `slot`'s tabs; the other layout's stay. */
export function saveState(
  storage: WtStorage,
  state: WtState,
  slot: WtLayoutSlot = 'tabs'
): void {
  const saved = loadSaved(storage);
  const tabs = { active: state.active, split: state.split };
  STORE.save(storage, {
    ...saved,
    introSeen: state.introSeen,
    settings: state.settings,
    wallpaper: state.wallpaper,
    railCollapsed: state.railCollapsed,
    hiddenTabs: [...state.hiddenTabs],
    tabs: slot === 'tabs' ? tabs : saved.tabs,
    windows: slot === 'windows' ? { ...saved.windows, ...tabs } : saved.windows,
  });
}

/** The window desktop's saved windows. */
export function loadDesk(storage: KitStorageRead | undefined): DeskLayout {
  return loadSaved(storage).windows.desk;
}

/** Saves the window desktop's windows; everything else stays. */
export function saveDesk(storage: WtStorage, desk: DeskLayout): void {
  const saved = loadSaved(storage);
  STORE.save(storage, { ...saved, windows: { ...saved.windows, desk } });
}

export { browserStorage } from '../kit/persist';
