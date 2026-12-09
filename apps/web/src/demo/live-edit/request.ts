/**
 * `?demo-live=<scene>[&demo-live-agents=<n>]` in a link starts a live
 * editing scene once the demo has loaded: an agent (or several, at the same
 * time) writes into a real file while the visitor watches
 * (`live-edit/README.md`). The installer reads the parameters after the boot
 * wipe, removes them from the address, and keeps the request for the page
 * that loaded with them; `boot.ts` plays it. The scene's id is checked against
 * the registry only then, so an unknown id ends with a message, not a crash.
 *
 * `?demo-live-speed=slow|normal|fast` is the live agent's speed parameter
 * (`?demo-tour-speed`) under this feature's name; a link may carry either.
 *
 * Import-free apart from types: the installer evaluates it before any app
 * module, and the plain page never loads the rest of the feature.
 */

export const LIVE_PARAM = 'demo-live';
export const LIVE_AGENTS_PARAM = 'demo-live-agents';
export const LIVE_SPEED_PARAM = 'demo-live-speed';

/** Most agents a link may ask for; a scene plays as many as it has, up to this. */
export const MAX_LIVE_AGENTS = 8;

export type LiveEditRequest = {
  /** The scene id, lower case. */
  sceneId: string;
  /** How many agents play; undefined plays all of the scene's. */
  agents: number | undefined;
  /** The speed the link asks for. */
  speed: number | undefined;
};

/** A scene id as a link writes it; undefined for an empty or malformed value. */
export function liveSceneIdOf(
  value: string | null | undefined
): string | undefined {
  const id = value?.trim().toLowerCase();
  if (!id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || id.length > 64) {
    return undefined;
  }
  return id;
}

/** A whole number of agents from 1 to `MAX_LIVE_AGENTS`; anything else asks for no number. */
export function liveAgentCountOf(
  value: string | null | undefined
): number | undefined {
  const text = value?.trim();
  if (!text || !/^\d{1,2}$/.test(text)) return undefined;
  const count = Number(text);
  return count >= 1 && count <= MAX_LIVE_AGENTS ? count : undefined;
}

const SPEED_WORDS: Record<string, number> = {
  slow: 0.5,
  langsam: 0.5,
  normal: 1,
  fast: 2,
  schnell: 2,
};

/** `slow`, `normal`, `fast` (also German), or 0.5, 1, 2 with an optional `x`. */
export function liveSpeedOf(
  value: string | null | undefined
): number | undefined {
  const text = value?.trim().toLowerCase();
  if (!text) return undefined;
  const word = SPEED_WORDS[text];
  if (word !== undefined) return word;
  const number = Number(text.replace(',', '.').replace(/[x×]$/, ''));
  if (!Number.isFinite(number) || number < 0.25 || number > 4) return undefined;
  return number;
}

/** What a page's query holds, without touching the address. */
export function readLiveEditRequest(
  search: string
): LiveEditRequest | undefined {
  const params = new URLSearchParams(search);
  if (!params.has(LIVE_PARAM)) return undefined;
  const sceneId = liveSceneIdOf(params.get(LIVE_PARAM));
  if (!sceneId) return undefined;
  return {
    sceneId,
    agents: liveAgentCountOf(params.get(LIVE_AGENTS_PARAM)),
    speed:
      liveSpeedOf(params.get(LIVE_SPEED_PARAM)) ??
      liveSpeedOf(params.get('demo-tour-speed')),
  };
}

/** The request this page loaded with, until it is taken. */
let pending: LiveEditRequest | undefined;
/** The page loaded with `?demo-live`, valid or not: the feature is on for it. */
let seen = false;

/**
 * Reads the link's request, removes the parameters from the address (a reload
 * would otherwise play the scene again) and keeps the request for `boot.ts`.
 * Runs once at boot, after the wipe, so a reset link can carry it.
 */
export function applyLiveEditBootParam(): void {
  const url = new URL(location.href);
  if (!url.searchParams.has(LIVE_PARAM)) return;
  seen = true;
  pending = readLiveEditRequest(url.search);
  url.searchParams.delete(LIVE_PARAM);
  url.searchParams.delete(LIVE_AGENTS_PARAM);
  url.searchParams.delete(LIVE_SPEED_PARAM);
  history.replaceState(history.state, '', url.href);
}

/** Hands over the request once; the next call finds none. */
export function takeLiveEditRequest(): LiveEditRequest | undefined {
  const request = pending;
  pending = undefined;
  return request;
}

/** Whether this page was opened with `?demo-live` (the feature shows without the demo tools). */
export function liveEditLinked(): boolean {
  return seen;
}

/** Test hook: forgets what the page loaded with. */
export function resetLiveEditRequest(): void {
  pending = undefined;
  seen = false;
}
