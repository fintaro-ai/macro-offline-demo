/**
 * Warmthunder's state: the tab in front, the one beside it, the rail and the
 * settings. Saved per browser under `macro-demo:world:variant-warmthunder` (a
 * per-viewer convenience: what the kit shows, never Macro data); anything
 * unreadable falls back to the defaults. The world prefix keeps it through a
 * language or start switch (`?demo-locale`, `?demo-start`) and clears it with
 * `?demo-reset` (`lifecycle.ts`), as the link's UI kit (`ui-request.ts`). A
 * save of the window desktop before it (`…/v1`, under the old key) keeps its
 * introduction mark, settings, wallpaper and front window, whose ids are the
 * tab ids.
 */
import { LOCAL_STORAGE_WORLD_PREFIX } from '../../store/persistence';
import {
  DEFAULT_SETTINGS,
  isLive,
  MOTIONS,
  SETTING_RANGES,
  WALLPAPERS,
  type WtSettings,
  type WtWallpaperId,
} from './catalog';

export const STORAGE_KEY = `${LOCAL_STORAGE_WORLD_PREFIX}variant-warmthunder`;
/** The key before it, which every boot parameter's wipe cleared; read once. */
export const LEGACY_STORAGE_KEY = 'macro-demo-variant-warmthunder';
export const SCHEMA = 'macro-demo-variant-warmthunder/v2';
/** The window desktop's save, read once to carry its choices over. */
export const SCHEMA_V1 = 'macro-demo-variant-warmthunder/v1';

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

/** A v1 save's choices: the seen mark, settings, wallpaper, front window. */
function migrateV1(data: Record<string, unknown>): WtState {
  const fresh = defaultState();
  const spaces = Array.isArray(data.spaces) ? data.spaces.filter(isRecord) : [];
  const index =
    typeof data.spaceIndex === 'number' && Number.isInteger(data.spaceIndex)
      ? data.spaceIndex
      : 0;
  const front = spaces[index] ?? spaces[0];
  return {
    ...fresh,
    introSeen: data.introSeen === true,
    settings: readSettings(data.settings),
    wallpaper: readWallpaper(spaces[0]?.wallpaper) ?? fresh.wallpaper,
    active: readTabId(front?.active) ?? fresh.active,
  };
}

/** A saved state made safe: unknown fields dropped, the rest bounded. */
export function validateState(data: unknown): WtState {
  const fresh = defaultState();
  if (!isRecord(data)) return fresh;
  if (data.schema === SCHEMA_V1) return migrateV1(data);
  if (data.schema !== SCHEMA) return fresh;
  const active = readTabId(data.active) ?? fresh.active;
  return {
    schema: SCHEMA,
    introSeen: data.introSeen === true,
    settings: readSettings(data.settings),
    wallpaper: readWallpaper(data.wallpaper) ?? fresh.wallpaper,
    active,
    split: validSplit(active, readTabId(data.split)),
    railCollapsed: data.railCollapsed === true,
  };
}

export function loadState(
  storage: Pick<Storage, 'getItem'> | undefined
): WtState {
  try {
    const raw =
      storage?.getItem(STORAGE_KEY) ?? storage?.getItem(LEGACY_STORAGE_KEY);
    return raw ? validateState(JSON.parse(raw)) : defaultState();
  } catch {
    return defaultState();
  }
}

export function saveState(
  storage:
    | (Pick<Storage, 'setItem'> & Partial<Pick<Storage, 'removeItem'>>)
    | undefined,
  state: WtState
): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(state));
    storage?.removeItem?.(LEGACY_STORAGE_KEY);
  } catch {
    // Private windows and full storage: the kit works, it just forgets.
  }
}

/** The browser's localStorage, or nothing where it cannot be reached. */
export function browserStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
