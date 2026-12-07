/**
 * Warmthunder's state: two spaces of windows, how each is arranged, and the
 * settings. Saved per browser under `macro-demo-variant-warmthunder` (a
 * per-viewer convenience: what the kit shows, never Macro data); anything
 * unreadable falls back to the defaults.
 */
import {
  DEFAULT_SETTINGS,
  MOTIONS,
  SETTING_RANGES,
  WALLPAPERS,
  type WtSettings,
  type WtWallpaperId,
  windowDef,
} from './catalog';

export const STORAGE_KEY = 'macro-demo-variant-warmthunder';
export const SCHEMA = 'macro-demo-variant-warmthunder/v1';

export type WtMode = 'stage' | 'duo' | 'free';
export type WtView = 'normal' | 'max';
export type WtSnap = 'left' | 'right';

/** A rectangle as fractions of the workspace, so it survives resizes. */
export type WtFraction = { x: number; y: number; w: number; h: number };

export type WtWindowState = {
  id: string;
  closed: boolean;
  minimized: boolean;
  /** Where the window was put in free mode, per breakpoint. */
  geo: { wide?: WtFraction; compact?: WtFraction };
  snap: WtSnap | null;
};

export type WtSpaceId = 'macro' | 'backend';

export type WtSpace = {
  id: WtSpaceId;
  wallpaper: WtWallpaperId;
  active: string;
  mode: WtMode;
  view: WtView;
  /** All windows put away (the brand button). */
  desktop: boolean;
  windows: WtWindowState[];
};

export type WtState = {
  schema: typeof SCHEMA;
  /** The introduction (`intro.ts`) has run or was skipped in this browser. */
  introSeen: boolean;
  settings: WtSettings;
  spaceIndex: number;
  spaces: WtSpace[];
};

const SPACE_IDS: readonly WtSpaceId[] = ['macro', 'backend'];
const MODES: readonly WtMode[] = ['stage', 'duo', 'free'];

function newWindow(id: string): WtWindowState {
  return { id, closed: false, minimized: false, geo: {}, snap: null };
}

export function defaultState(): WtState {
  return {
    schema: SCHEMA,
    introSeen: false,
    settings: { ...DEFAULT_SETTINGS },
    spaceIndex: 0,
    spaces: [
      {
        id: 'macro',
        wallpaper: 'alpine',
        active: 'mail',
        mode: 'stage',
        view: 'normal',
        desktop: false,
        windows: ['mail', 'documents', 'channels', 'tasks', 'calendar'].map(
          newWindow
        ),
      },
      {
        id: 'backend',
        wallpaper: 'coast',
        active: 'board',
        mode: 'duo',
        view: 'normal',
        desktop: false,
        windows: ['board', 'tasks', 'notes', 'agenda'].map(newWindow),
      },
    ],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

function readFraction(value: unknown): WtFraction | undefined {
  if (!isRecord(value)) return undefined;
  const { x, y, w, h } = value;
  if (![x, y, w, h].every((n) => typeof n === 'number' && Number.isFinite(n)))
    return undefined;
  return {
    x: clamp(x as number, 0, 0.98),
    y: clamp(y as number, 0, 0.95),
    w: clamp(w as number, 0.12, 1),
    h: clamp(h as number, 0.12, 1),
  };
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
    'stageLabels',
    'dockMagnify',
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

function readSpace(value: unknown, fallback: WtSpace): WtSpace {
  if (!isRecord(value) || !Array.isArray(value.windows)) return fallback;
  const seen = new Set<string>();
  const windows: WtWindowState[] = [];
  for (const raw of value.windows) {
    if (!isRecord(raw) || typeof raw.id !== 'string') continue;
    if (!windowDef(raw.id) || seen.has(raw.id)) continue;
    seen.add(raw.id);
    const geo = isRecord(raw.geo) ? raw.geo : {};
    windows.push({
      id: raw.id,
      closed: raw.closed === true,
      minimized: raw.minimized === true,
      geo: { wide: readFraction(geo.wide), compact: readFraction(geo.compact) },
      snap: raw.snap === 'left' || raw.snap === 'right' ? raw.snap : null,
    });
  }
  if (windows.length === 0) return fallback;
  const active =
    typeof value.active === 'string' && seen.has(value.active)
      ? value.active
      : windows[0]!.id;
  return {
    id: fallback.id,
    wallpaper:
      typeof value.wallpaper === 'string' && value.wallpaper in WALLPAPERS
        ? (value.wallpaper as WtWallpaperId)
        : fallback.wallpaper,
    active,
    mode: MODES.includes(value.mode as WtMode)
      ? (value.mode as WtMode)
      : fallback.mode,
    view: 'normal',
    desktop: false,
    windows,
  };
}

/** A saved state made safe: unknown fields dropped, the rest bounded. */
export function validateState(data: unknown): WtState {
  const fresh = defaultState();
  if (!isRecord(data) || data.schema !== SCHEMA) return fresh;
  const spaces = Array.isArray(data.spaces) ? data.spaces : [];
  return {
    schema: SCHEMA,
    introSeen: data.introSeen === true,
    settings: readSettings(data.settings),
    spaceIndex:
      typeof data.spaceIndex === 'number' && Number.isInteger(data.spaceIndex)
        ? clamp(data.spaceIndex, 0, SPACE_IDS.length - 1)
        : 0,
    spaces: fresh.spaces.map((space) =>
      readSpace(
        spaces.find((entry) => isRecord(entry) && entry.id === space.id),
        space
      )
    ),
  };
}

export function loadState(
  storage: Pick<Storage, 'getItem'> | undefined
): WtState {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    return raw ? validateState(JSON.parse(raw)) : defaultState();
  } catch {
    return defaultState();
  }
}

export function saveState(
  storage: Pick<Storage, 'setItem'> | undefined,
  state: WtState
): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(state));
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
