/**
 * Whether "Zusammen live" should load, without loading it (README.md). The
 * entry points (demo controls, the overview's card, the phone's More row,
 * Alt+Shift+L) ask here;
 * `bridge.ts` loads only once one of them, or a link, wants it.
 *
 * This module imports no app module (only `../tools`, which imports none):
 * the demo shell's mount reads it on every page load.
 */
import { createSignal } from 'solid-js';
import { DEMO_TOOLS } from '../tools';

/** What `public/demo-live/client.js` took out of the address before the app routed. */
export type LiveBoot = {
  readonly kind: 'open' | 'host' | 'join' | 'offer';
  /** A host link from an older live-host.mjs, without the guest token. */
  readonly legacy?: boolean;
};

/** The screen a request opens: the start, or joining by paste. */
export type LiveRequestScreen = 'start' | 'join';

type LiveWindow = { MacroLive?: { boot?: LiveBoot | null } };

function liveGlobal(): LiveWindow['MacroLive'] {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as LiveWindow).MacroLive;
}

const [request, setRequest] = createSignal<{
  screen: LiveRequestScreen;
  at: number;
}>();
const [sessionActive, setSessionActive] = createSignal(false);
const [unreadNotes, setUnreadNotes] = createSignal(0);

/** The transport is on this page (demo builds and the demo dev server). */
export function liveTogetherAvailable(): boolean {
  return liveGlobal() !== undefined;
}

/** What the page's link asked for, if anything (never a token). */
export function liveTogetherBoot(): LiveBoot | undefined {
  return liveGlobal()?.boot ?? undefined;
}

/** A link asked for it, or an entry point did: load the module. */
export function liveTogetherWanted(): boolean {
  return liveTogetherBoot()?.kind !== undefined || request() !== undefined;
}

/**
 * Whether a lasting entry point (the phone's More row, Alt+Shift+L) may
 * offer it: with the demo tools, or once a link or the overview's card
 * started it. The plain demo address shows nothing live.
 */
export function liveTogetherOffered(): boolean {
  return liveTogetherAvailable() && (DEMO_TOOLS || liveTogetherWanted());
}

/** Opens the dialog (loading the module first if need be). */
export function requestLiveTogether(screen: LiveRequestScreen = 'start'): void {
  if (!liveTogetherAvailable()) return;
  setRequest({ screen, at: performance.now() });
}

/** The latest request, which the loaded module answers once per `at`. */
export function liveTogetherRequest() {
  return request();
}

/** A session is connecting or connected (the More row's dot). */
export function liveTogetherSessionActive(): boolean {
  return sessionActive();
}

/** Notes that arrived while the session controls were closed. */
export function liveTogetherUnread(): number {
  return unreadNotes();
}

/** For `bridge.ts` only: mirrors the session into the entry points. */
export function publishLiveTogetherSession(active: boolean, unread: number) {
  setSessionActive(active);
  setUnreadNotes(unread);
}
