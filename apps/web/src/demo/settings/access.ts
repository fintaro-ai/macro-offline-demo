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

/**
 * Whether this page runs the live agent: decided when the page loads, so a
 * change of the switch reloads (`partNeedsReload`).
 */
export function demoAgentOffered(): boolean {
  return bootShows('demo-agent');
}

const [silentCallChannels, setSilentCallChannels] = createSignal<
  readonly string[]
>([]);

/**
 * Whether a conversation offers a call. Not the house AI's DM while no live
 * agent would speak in the call (a branded world without the demo's tools):
 * there the original Call button, the composer's call action and a call link's
 * auto-join stay away, as in a macro main agent DM.
 */
export function demoCallOffered(channelId: string): boolean {
  return !silentCallChannels().includes(channelId);
}

/** Set on every world load by the call agent's hook (`call-agents.ts`). */
export function setDemoSilentCallChannels(channelIds: readonly string[]): void {
  setSilentCallChannels(channelIds);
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
