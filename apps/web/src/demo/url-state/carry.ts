/**
 * What the state code (`code.ts`) carries that no readable parameter can
 * name: a custom or edited Branding Studio kit, custom app themes picked per
 * mode, the single sidebar's collapsed rail and the desktop tab list. Read
 * live for the address (`snapshot.ts`), applied on load (`boot.ts`).
 *
 * Never carried: uploaded font files (a kit's uploaded fonts fall back to
 * their family name), logos over `MAX_LOGO_BYTES`, studio drafts, the
 * session or the person, the live agent's key.
 */
import { DEMO_STORAGE_PREFIX, readDemoMeta } from '../store/meta';
import { isBrandThemeId } from '../studio/engine/app-theme';
import type { BrandKit, BrandLogo } from '../studio/engine/types';
import { PRESET_REVISIONS } from '../studio/presets/revisions';
import {
  type CarriedTab,
  MAX_CARRIED_PANES,
  MAX_CARRIED_TABS,
  type StatePayload,
} from './code';

/**
 * Logos travel only while their inline SVG or data URLs stay under this, all
 * together: a link's query reaches the server, which refuses long ones.
 */
export const MAX_LOGO_BYTES = 8 * 1024;

/** App storage the code reads and writes (`use-preference.ts`, `themeSignals.ts`, `tab-persistence.ts`). */
export const SIDEBAR_COLLAPSED_KEY = 'macro:pref:single-sidebar:collapsed:v2';
const USER_THEMES_KEY = 'macro-user-themes';
const MODE_THEME_KEYS = {
  light: 'macro-light-mode-theme',
  dark: 'macro-dark-mode-theme',
} as const;
const TABS_KEY = 'macro:desktop:tabs';

/** A carried kit waiting for the studio's store to import it (`takeCarriedKit`). */
export const CARRIED_KIT_KEY = `${DEMO_STORAGE_PREFIX}url-state:kit`;
/** Carried desktop tabs waiting for the signed-in person (`applyCarriedTabs`). */
export const CARRIED_TABS_KEY = `${DEMO_STORAGE_PREFIX}url-state:tabs`;

type Mode = keyof typeof MODE_THEME_KEYS;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Without storage the page keeps what it had.
  }
}

/**
 * Whether a kit is one of the bundled presets exactly as bundled: those
 * travel by id (`?demo-brand`), every other kit by its definition.
 */
export function isBundledPreset(
  kit: Pick<BrandKit, 'id' | 'updatedAt'>
): boolean {
  const revision = PRESET_REVISIONS[kit.id];
  return revision !== undefined && kit.updatedAt <= revision;
}

/** The logo with the image data that still fits `budget.left`, which it spends. */
function smallLogo(
  logo: BrandLogo | undefined,
  budget: { left: number }
): BrandLogo | undefined {
  if (!logo) return undefined;
  const { svg, dataUrl, ...rest } = logo;
  const keep: BrandLogo = { ...rest };
  if (svg && svg.length <= budget.left) {
    keep.svg = svg;
    budget.left -= svg.length;
  }
  if (dataUrl && dataUrl.length <= budget.left) {
    keep.dataUrl = dataUrl;
    budget.left -= dataUrl.length;
  }
  return keep.svg || keep.dataUrl || keep.wordmark ? keep : undefined;
}

/**
 * The kit as a code carries it: the studio's own kit (what its `brand.json`
 * export holds) without the generated scales, the importer's extras, large
 * logos and uploaded font files, which a link cannot hold.
 */
export function compactKit(kit: BrandKit): BrandKit {
  const copy = structuredClone(kit);
  delete copy.colors.scales;
  delete copy.extras;
  if (copy.source) delete copy.source.notes;
  const logos: BrandKit['logos'] = {};
  const budget = { left: MAX_LOGO_BYTES };
  for (const [name, logo] of Object.entries(copy.logos) as [
    keyof BrandKit['logos'],
    BrandLogo | undefined,
  ][]) {
    const small = smallLogo(logo, budget);
    if (small) logos[name] = small;
  }
  copy.logos = logos;
  for (const role of ['heading', 'body', 'mono'] as const) {
    const font = copy.typography[role];
    if (font.source === 'uploaded') {
      copy.typography[role] = { ...font, source: 'system', fileIds: undefined };
      delete copy.typography[role].fileIds;
    }
  }
  return copy;
}

/** The same kit for a reader: equal content, whatever its id and times. */
export function sameKitContent(a: BrandKit, b: BrandKit): boolean {
  const plain = (kit: BrandKit) => {
    const {
      id: _id,
      createdAt: _c,
      updatedAt: _u,
      status: _s,
      ...rest
    } = compactKit(kit);
    return JSON.stringify(rest);
  };
  return plain(a) === plain(b);
}

/**
 * A colour token value as the app's themes write them (`oklch(…)`,
 * `color-mix(… var(--color-…) …)`, `#rrggbb`): no `url(`, braces or `;`,
 * since a linked theme's values go straight into the page's style.
 */
function isTokenValue(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    value.length <= 200 &&
    /^[\w\s#%.,()/+-]*$/.test(value) &&
    !/url\s*\(|image|expression/i.test(value)
  );
}

function isThemeRecord(value: unknown): value is Record<string, unknown> & {
  id: string;
  mode: string;
} {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id !== '' &&
    value.id.length <= 100 &&
    typeof value.name === 'string' &&
    value.version === 3 &&
    (value.mode === 'light' || value.mode === 'dark') &&
    isRecord(value.colorTokens) &&
    Object.entries(value.colorTokens).every(
      ([token, tokenValue]) =>
        /^[a-z0-9-]{1,40}$/.test(token) && isTokenValue(tokenValue)
    )
  );
}

/**
 * The custom app themes picked per mode: a theme of the person's own (not a
 * built-in one, which the readable parameters name, nor a kit's).
 */
export function readCarriedThemes(
  picked: Record<Mode, string>,
  builtIn: readonly string[]
): StatePayload['themes'] {
  const stored = readJson(USER_THEMES_KEY);
  if (!Array.isArray(stored)) return undefined;
  const themes: NonNullable<StatePayload['themes']> = {};
  for (const mode of ['light', 'dark'] as const) {
    const id = picked[mode];
    if (builtIn.includes(id) || isBrandThemeId(id)) continue;
    const theme = stored.find(
      (entry: unknown) => isThemeRecord(entry) && entry.id === id
    );
    if (isThemeRecord(theme)) themes[mode] = theme;
  }
  return themes.light || themes.dark ? themes : undefined;
}

/** The visitor's own choice, while a show keeps the sidebar folded. */
let heldSidebar: boolean | undefined;

export function readSidebarCollapsed(): boolean {
  return heldSidebar ?? readJson(SIDEBAR_COLLAPSED_KEY) === true;
}

/**
 * The address goes on carrying the choice of this moment, whatever is stored
 * meanwhile, until the returned function is called.
 */
export function holdSidebarChoice(): () => void {
  heldSidebar = readSidebarCollapsed();
  return () => {
    heldSidebar = undefined;
  };
}

function tabsKey(userId: string): string {
  return `${TABS_KEY}:${encodeURIComponent(userId)}`;
}

/** The signed-in person's desktop tabs, when there is more than one. */
export function readCarriedTabs(): StatePayload['tabs'] {
  const userId = readDemoMeta().session?.userId;
  if (!userId) return undefined;
  const stored = readJson(tabsKey(userId));
  if (!isRecord(stored) || !Array.isArray(stored.tabs)) return undefined;
  const list: CarriedTab[] = stored.tabs.flatMap((tab: unknown) =>
    isRecord(tab) && typeof tab.url === 'string' && tab.url !== ''
      ? [
          {
            url: tab.url,
            panes: typeof tab.paneCount === 'number' ? tab.paneCount : 1,
          },
        ]
      : []
  );
  if (list.length < 2) return undefined;
  const active = typeof stored.active === 'number' ? stored.active : 0;
  return { active: Math.min(Math.max(0, active), list.length - 1), list };
}

/** Adds or replaces a carried theme and picks it for its mode. */
export function applyCarriedTheme(mode: Mode, theme: unknown): void {
  if (
    !isThemeRecord(theme) ||
    theme.mode !== mode ||
    isBrandThemeId(theme.id)
  ) {
    return;
  }
  const stored = readJson(USER_THEMES_KEY);
  const others = Array.isArray(stored)
    ? stored.filter(
        (entry: unknown) => !(isRecord(entry) && entry.id === theme.id)
      )
    : [];
  writeJson(USER_THEMES_KEY, [...others, theme]);
  writeJson(MODE_THEME_KEYS[mode], theme.id);
}

export function applySidebarCollapsed(collapsed: boolean): void {
  writeJson(SIDEBAR_COLLAPSED_KEY, collapsed);
}

/** Keeps the carried tabs until the person is known (`applyCarriedTabs`). */
export function holdCarriedTabs(tabs: NonNullable<StatePayload['tabs']>): void {
  writeJson(CARRIED_TABS_KEY, tabs);
}

/**
 * Writes held tabs as the signed-in person's desktop tabs, before the tab
 * manager reads them (`tab-persistence.ts`). The installer calls it once the
 * world, and with it the session, has loaded.
 */
export function applyCarriedTabs(userId: string | null | undefined): void {
  const held = readJson(CARRIED_TABS_KEY);
  try {
    localStorage.removeItem(CARRIED_TABS_KEY);
  } catch {
    return;
  }
  if (!userId || !isRecord(held) || !Array.isArray(held.list)) return;
  const tabs = held.list
    .flatMap((tab: unknown) =>
      isRecord(tab) && typeof tab.url === 'string' && tab.url !== ''
        ? [
            {
              url: tab.url,
              paneCount:
                typeof tab.panes === 'number' && Number.isInteger(tab.panes)
                  ? Math.min(Math.max(1, tab.panes), MAX_CARRIED_PANES)
                  : 1,
            },
          ]
        : []
    )
    .slice(0, MAX_CARRIED_TABS);
  if (tabs.length === 0) return;
  const active =
    typeof held.active === 'number'
      ? Math.min(Math.max(0, held.active), tabs.length - 1)
      : 0;
  writeJson(tabsKey(userId), { version: 1, active, tabs });
}

/** Keeps a carried kit for the studio's store to import (`takeCarriedKit`). */
export function holdCarriedKit(kit: BrandKit): void {
  writeJson(CARRIED_KIT_KEY, kit);
}

/** Reads and forgets the kit a code carried; the store imports and applies it. */
export function takeCarriedKit(): unknown {
  const held = readJson(CARRIED_KIT_KEY);
  try {
    localStorage.removeItem(CARRIED_KIT_KEY);
  } catch {
    // The kit is applied anyway; a later load finds it equal.
  }
  return held;
}
