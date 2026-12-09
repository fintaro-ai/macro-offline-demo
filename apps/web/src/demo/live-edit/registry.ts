/**
 * The live scenes and the adapters that play them. Scenes are data (the
 * gallery lists them without loading any editor code); an adapter is loaded
 * only when a scene of its kind starts. A scene file registers itself with
 * `registerLiveScene`; `catalog.ts` loads every `scenes/*.scene.ts`.
 */
import type { TranslationKey } from '@app/lib/i18n';
import type {
  EditorAdapter,
  EditorAdapterLoader,
  LiveScene,
  LiveSceneKind,
} from './types';

const scenes: LiveScene[] = [];

/**
 * Every registered scene, in registration order. The array is the registry's
 * own, so a list read before a later scene registers still grows; read it
 * when you render.
 */
export const LIVE_SCENES: readonly LiveScene[] = scenes;

/** Why a scene definition is refused; thrown at registration, so a typo fails at load. */
function problemWith(scene: LiveScene): string | undefined {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(scene.id)) {
    return `id "${scene.id}" is not a kebab-case id`;
  }
  if (scene.agents.length === 0) return 'it has no agents';
  const names = new Set<string>();
  for (const agent of scene.agents) {
    if (names.has(agent.id)) return `agent id "${agent.id}" is used twice`;
    names.add(agent.id);
  }
  for (const timeline of scene.timelines) {
    if (!names.has(timeline.agent)) {
      return `a timeline names the unknown agent "${timeline.agent}"`;
    }
  }
  const minimum = scene.minAgents ?? 1;
  if (minimum < 1 || minimum > scene.agents.length) {
    return 'minAgents is outside its agents';
  }
  return undefined;
}

/**
 * Adds a scene; one with the same id replaces it (a hot reload). Returns a
 * function that removes it again (tests).
 */
export function registerLiveScene(scene: LiveScene): () => void {
  const problem = problemWith(scene);
  if (problem) throw new Error(`live scene "${scene.id}": ${problem}`);
  const at = scenes.findIndex((existing) => existing.id === scene.id);
  if (at >= 0) scenes[at] = scene;
  else scenes.push(scene);
  return () => {
    const index = scenes.indexOf(scene);
    if (index >= 0) scenes.splice(index, 1);
  };
}

/** The scene with this id; ids are compared as written in a link (case-insensitive). */
export function liveScene(
  id: string | null | undefined
): LiveScene | undefined {
  const wanted = id?.trim().toLowerCase();
  if (!wanted) return undefined;
  return scenes.find((scene) => scene.id === wanted);
}

/** What a list (the demo controls, the gallery) shows of a scene. */
export type LiveSceneCard = {
  id: string;
  kind: LiveSceneKind;
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
  agentCount: number;
  /** The fewest agents the scene plays. */
  minAgents: number;
  parallel: boolean;
  /** The file type, for an icon. */
  fileType: string;
};

/** The registered scenes as list entries, with no editor code loaded. */
export function liveSceneCards(): LiveSceneCard[] {
  return scenes.map((scene) => ({
    id: scene.id,
    kind: scene.kind,
    titleKey: scene.titleKey,
    descriptionKey: scene.descriptionKey,
    agentCount: scene.agents.length,
    minAgents: Math.min(scene.minAgents ?? 1, scene.agents.length),
    parallel: scene.parallel,
    fileType: scene.file.fileType,
  }));
}

/**
 * How many agents of a scene play: the link's number, kept within what the
 * scene allows; every agent when none is asked for.
 */
export function agentCountFor(
  scene: LiveScene,
  requested: number | undefined
): number {
  const most = scene.agents.length;
  if (requested === undefined || !Number.isFinite(requested)) return most;
  const least = scene.minAgents ?? 1;
  return Math.min(most, Math.max(least, Math.floor(requested)));
}

const loaders = new Map<LiveSceneKind, EditorAdapterLoader>();
const loaded = new Map<LiveSceneKind, Promise<EditorAdapter>>();

/** Says how to load the adapter of a kind; the first call for a kind wins its module. */
export function registerLiveAdapter(
  kind: LiveSceneKind,
  loader: EditorAdapterLoader
): void {
  loaders.set(kind, loader);
  loaded.delete(kind);
}

/** The adapter of a kind, loaded once; rejects for a kind nobody wrote an adapter for. */
export function loadLiveAdapter(kind: LiveSceneKind): Promise<EditorAdapter> {
  const cached = loaded.get(kind);
  if (cached) return cached;
  const loader = loaders.get(kind);
  if (!loader) {
    return Promise.reject(new Error(`no live-edit adapter for "${kind}"`));
  }
  const next = loader();
  loaded.set(kind, next);
  // A failed load is tried again on the next start.
  next.catch(() => loaded.delete(kind));
  return next;
}

/** Whether a scene of this kind could play: its adapter is registered. */
export function hasLiveAdapter(kind: LiveSceneKind): boolean {
  return loaders.has(kind);
}
