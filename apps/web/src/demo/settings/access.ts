/**
 * What app code asks the demo's settings: one small reactive accessor per
 * kind of switch. Every caller is guarded by `DEMO_MODE`, so none of this is
 * part of a product build. Read them in a reactive scope: they follow the
 * demo controls without a reload.
 */
import { createSignal } from 'solid-js';
import type { DemoWorldOmissions } from '../seed/world/types';
import { bootShows } from './choice';
import {
  DRIVE_TYPE_NAV_IDS,
  partShownIn,
  settingsTabKeptIn,
  shownIn,
} from './parts';
import { demoChoice } from './state';

/** Parts a running show keeps out of its pictures; the visitor's choice stays. */
const [setAside, setSetAside] = createSignal<readonly string[]>([]);

const hidden = (): readonly string[] =>
  setAside().length > 0
    ? [...demoChoice().hidden, ...setAside()]
    : demoChoice().hidden;

/** Hides `partIds` for a while; returns what gives them back. */
export function setPartsAside(partIds: readonly string[]): () => void {
  setSetAside(partIds);
  return () => setSetAside([]);
}

const [omissions, setOmissions] = createSignal<DemoWorldOmissions>({});

/** Set once per boot with the brand's world (`store/world-pack.ts`). */
export function setDemoWorldOmissions(omits: DemoWorldOmissions = {}): void {
  setOmissions(omits);
}

function inWorld(kind: keyof DemoWorldOmissions, id: string): boolean {
  return !omissions()[kind]?.includes(id);
}

/** Whether a part shows (`./parts.ts` lists the ids). */
export function demoShows(partId: string): boolean {
  return partShownIn(hidden(), partId);
}

/** The frame parameter that names the kit a live frame belongs to. */
const FRAME_KIT_PARAM = 'demo-variant-frame';

/**
 * Entries a kit's launcher lists beyond the original app's: Warmthunder
 * gives Drive's types (Canvas, Database, Forms, Spreadsheets) tabs of their
 * own and lets its configurator switch each one. Only that kit's own live
 * frame reports them, so the plain demo and Macro's own screens keep the
 * original's navigation.
 */
const FRAME_KIT_NAV: Readonly<Record<string, ReadonlySet<string>>> = {
  warmthunder: new Set<string>(DRIVE_TYPE_NAV_IDS),
};

let frameNav: ReadonlySet<string> | undefined;

/** The extra entries this document, if it is a kit's live frame, reports. */
function frameKitNav(): ReadonlySet<string> {
  if (frameNav) return frameNav;
  let kit: string | null = null;
  if (typeof window !== 'undefined' && window.parent !== window) {
    try {
      kit = new URLSearchParams(window.location.search).get(FRAME_KIT_PARAM);
    } catch {
      kit = null;
    }
  }
  frameNav = (kit && FRAME_KIT_NAV[kit]) || new Set<string>();
  return frameNav;
}

/** A rail, More, dock or "go to" entry, by the app's nav id. */
export function demoNavShown(navId: string): boolean {
  if (!inWorld('nav', navId)) return false;
  // A kit's extra entries follow Drive (and Databases for its own), not the
  // opt-in `drive-types` part the plain demo uses for them.
  if (frameKitNav().has(navId))
    return (
      partShownIn(hidden(), 'drive') &&
      (navId !== 'drive-databases' || partShownIn(hidden(), 'databases'))
    );
  return shownIn(hidden(), 'nav', navId);
}

/** A tab of the app's Settings. */
export function demoSettingsTabShown(tab: string): boolean {
  const list = hidden();
  return settingsTabKeptIn(list, tab) || shownIn(list, 'settingsTabs', tab);
}

/** A dismissible promotion card, by its id. */
export function demoPromotionShown(promotionId: string): boolean {
  return shownIn(hidden(), 'promotions', promotionId);
}

/** A create-menu entry with its command and hotkey, by `blockName`. */
export function demoCreatableShown(blockName: string): boolean {
  return shownIn(hidden(), 'creatables', blockName);
}

/** A live agent chapter, by id. */
export function demoChapterOffered(chapterId: string): boolean {
  return (
    inWorld('chapters', chapterId) && shownIn(hidden(), 'chapters', chapterId)
  );
}

const [lessonOffered, setLessonOffered] = createSignal(false);

/** Set by the live agent: whether it has a tutorial for this page. */
export function setDemoLessonOffered(offered: boolean): void {
  setLessonOffered(offered);
}

/** Whether `requestDemoShell('lesson')` opens a tutorial here. */
export function demoLessonOffered(): boolean {
  return lessonOffered();
}

/** A live agent command, by id. */
export function demoCommandOffered(commandId: string): boolean {
  return (
    inWorld('commands', commandId) && shownIn(hidden(), 'commands', commandId)
  );
}

/** A Branding Studio kit in the demo's own pickers, cards and links, by id. */
export function demoKitOffered(kitId: string): boolean {
  return inWorld('kits', kitId);
}

/** A WebMCP read tool, by name. */
export function demoToolOffered(toolName: string): boolean {
  return shownIn(hidden(), 'webmcpTools', toolName);
}

/** A person the viewer can call from the demo's own entry points. */
export type DemoCallableUser = { id: string; name: string };

const [callableUsers, setCallableUsers] = createSignal<
  readonly DemoCallableUser[]
>([]);

/** Set on every world load by the call agent's hook (`call-agents.ts`). */
export function setDemoCallableUsers(users: readonly DemoCallableUser[]): void {
  setCallableUsers(users);
}

/**
 * The account this page's call agent signs in as, if any: the house AI of a
 * branded world, or the live agent when calls are offered. A person can call
 * it from the user card and Cmd+K without a conversation of its own to find.
 */
export function demoCallableUsers(): readonly DemoCallableUser[] {
  return callableUsers();
}

/** Whether a user is the call agent of this page (`demoCallableUsers`). */
export function demoCallableUser(userId: string | undefined): boolean {
  return !!userId && callableUsers().some((user) => user.id === userId);
}

/**
 * Whether this page runs the live agent: decided when the page loads, so a
 * change of the switch reloads (`partNeedsReload`).
 */
export function demoAgentOffered(): boolean {
  return bootShows('demo-agent');
}

/** The first segment of an app path: `/tasks/board?x=1` gives `tasks`. */
function firstSegment(pathname: string): string {
  const [, first = ''] = pathname.split('/');
  return first;
}

/** Whether a path belongs to a part that is shown. */
export function demoRouteShown(pathname: string): boolean {
  const segment = firstSegment(pathname);
  return inWorld('routes', segment) && shownIn(hidden(), 'routes', segment);
}
