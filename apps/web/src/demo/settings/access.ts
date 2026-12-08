/**
 * What app code asks the demo's settings: one small reactive accessor per
 * kind of switch. Every caller is guarded by `DEMO_MODE`, so none of this is
 * part of a product build. Read them in a reactive scope: they follow the
 * demo controls without a reload.
 */
import { createSignal } from 'solid-js';
import { bootShows } from './choice';
import { partShownIn, shownIn } from './parts';
import { demoChoice } from './state';

const hidden = () => demoChoice().hidden;

/** Whether a part shows (`./parts.ts` lists the ids). */
export function demoShows(partId: string): boolean {
  return partShownIn(hidden(), partId);
}

/** A rail, More, dock or "go to" entry, by the app's nav id. */
export function demoNavShown(navId: string): boolean {
  return shownIn(hidden(), 'nav', navId);
}

/** A tab of the app's Settings. */
export function demoSettingsTabShown(tab: string): boolean {
  return shownIn(hidden(), 'settingsTabs', tab);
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
  return shownIn(hidden(), 'chapters', chapterId);
}

/** A live agent command, by id. */
export function demoCommandOffered(commandId: string): boolean {
  return shownIn(hidden(), 'commands', commandId);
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
  return shownIn(hidden(), 'routes', firstSegment(pathname));
}
