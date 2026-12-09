/**
 * Zweiklang's saved state: the right pane's tabs and the one in front, the
 * chats and the one open, the width of the chat column and whether it is
 * hidden, which panel a phone shows, the kit's theme and whether it follows
 * the applied brand. A per-viewer convenience under the demo's world prefix,
 * so `?demo-reset` clears it; never Macro data. A save from another schema
 * starts fresh, except schema 1 (the entry shown last and the brand switch),
 * which moves up: its entry becomes a tab.
 */
import { LOCAL_STORAGE_WORLD_PREFIX } from '../../store/persistence';
import { createKitStore } from '../kit/persist';
import { TODAY_VIEW } from './catalog';
import { type Chat, seedChats, validChats } from './chat';
import {
  defaultTabs,
  openTab,
  pinnedFirst,
  type TabEntry,
  validTabs,
} from './tabs';

export const STORAGE_KEY = `${LOCAL_STORAGE_WORLD_PREFIX}variant-zweiklang`;
export const SCHEMA = 2;

/** The chat column's width in pixels, at the smallest and the largest. */
export const LEFT_MIN = 340;
export const LEFT_MAX = 420;
export const LEFT_DEFAULT = 380;

export type ThemeChoice = 'dark' | 'light' | 'system';
export type PhonePanel = 'chat' | 'views';

export type ZweiklangState = {
  schema: typeof SCHEMA;
  /** The right pane's tabs, pinned ones first. */
  tabs: TabEntry[];
  /** The tab in front: a Macro module or one of the kit's own views. */
  active: string;
  chats: Chat[];
  /** The chat open on the left. */
  chat: string;
  /** The chat column's width. */
  leftWidth: number;
  /** Whether the chat column is hidden (the right pane fills the page). */
  leftHidden: boolean;
  /** Which panel a phone shows. */
  phonePanel: PhonePanel;
  theme: ThemeChoice;
  /** Whether an applied Branding Studio kit lends its accent and fonts. */
  followBrand: boolean;
};

export function freshState(): ZweiklangState {
  const chats = seedChats();
  return {
    schema: SCHEMA,
    tabs: defaultTabs(),
    active: TODAY_VIEW,
    chats,
    chat: chats[0].id,
    leftWidth: LEFT_DEFAULT,
    leftHidden: false,
    phonePanel: 'views',
    theme: 'dark',
    followBrand: true,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** An entry id as a link could carry it. */
const ENTRY_ID = /^[a-z][a-z0-9-]{0,47}$/;

/** The width, kept between the column's smallest and largest. */
export function clampLeft(width: number): number {
  if (!Number.isFinite(width)) return LEFT_DEFAULT;
  return Math.min(LEFT_MAX, Math.max(LEFT_MIN, Math.round(width)));
}

function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === 'dark' || value === 'light' || value === 'system';
}

/** Schema 1 held the entry shown last: it opens as a tab of today's pane. */
function fromV1(data: Record<string, unknown>): ZweiklangState {
  const fresh = freshState();
  const entry =
    typeof data.active === 'string' && ENTRY_ID.test(data.active)
      ? data.active
      : fresh.active;
  const tabs = openTab(fresh.tabs, entry) ?? fresh.tabs;
  return {
    ...fresh,
    tabs: pinnedFirst(tabs),
    active: entry,
    followBrand:
      typeof data.followBrand === 'boolean'
        ? data.followBrand
        : fresh.followBrand,
  };
}

/** A stored value made safe: unknown fields dropped, the rest checked. */
export function validateState(data: unknown): ZweiklangState {
  const fresh = freshState();
  if (!isRecord(data)) return fresh;
  if (data.schema === 1) return fromV1(data);
  if (data.schema !== SCHEMA) return fresh;

  const tabs = validTabs(data.tabs);
  const active =
    typeof data.active === 'string' &&
    tabs.some((tab) => tab.id === data.active)
      ? data.active
      : tabs[0].id;
  const savedChats = validChats(data.chats);
  // Without a chat the browser starts again with the scripted ones.
  const chats = savedChats.length > 0 ? savedChats : fresh.chats;
  const chat =
    typeof data.chat === 'string' && chats.some((each) => each.id === data.chat)
      ? data.chat
      : chats[0].id;
  return {
    schema: SCHEMA,
    tabs,
    active,
    chats,
    chat,
    leftWidth:
      typeof data.leftWidth === 'number'
        ? clampLeft(data.leftWidth)
        : fresh.leftWidth,
    leftHidden:
      typeof data.leftHidden === 'boolean' ? data.leftHidden : fresh.leftHidden,
    phonePanel: data.phonePanel === 'chat' ? 'chat' : 'views',
    theme: isThemeChoice(data.theme) ? data.theme : fresh.theme,
    followBrand:
      typeof data.followBrand === 'boolean'
        ? data.followBrand
        : fresh.followBrand,
  };
}

export const kitStore = createKitStore<ZweiklangState>({
  key: STORAGE_KEY,
  validate: validateState,
  fresh: freshState,
});
