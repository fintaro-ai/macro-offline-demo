/**
 * The demo's optional local AI: a WebLLM model on the visitor's GPU that
 * answers free-form prompts in the AI chat, grounded in the demo store.
 * Prepared (scripted) answers stay the default and take over whenever the
 * local model is off, not loaded, loading or failing.
 *
 * Lifecycle: WebGPU detection → the visitor picks the `models/` folder, or
 * the site hosts one (`local/folder.ts`, served at
 * `https://demo.invalid/models/…`) → WebLLM loads it (progress) and keeps it
 * in IndexedDB → ready. Later visits load from IndexedDB without the folder.
 * The choice to use it is remembered per browser
 * (`localStorage['macro-demo:local-ai']`).
 *
 * The panel section (`ui/local-ai-section.tsx`) renders `localAiState()` and
 * calls the actions below; the AI provider (`local/provider.ts`) reads
 * `localAiEngine()`.
 */
import { DEMO_MODE } from '../mode';
import { detach } from '../runtime/timing';
import {
  chooseLocalModel,
  findLocalModel,
  type LocalModelSpec,
} from './local/catalog';
import {
  cachedModels,
  createLocalEngine,
  deleteCachedModel,
  type LocalEngine,
} from './local/engine';
import {
  type FolderPickResult,
  forgetModelDirectory,
  hasRememberedDirectory,
  type ModelFolder,
  modelFilesFromInput,
  openHostedModels,
  pickModelDirectory,
  reconnectModelDirectory,
  restoreModelDirectory,
} from './local/folder';
import {
  detectGpu,
  type GpuInfo,
  type GpuUnsupportedReason,
} from './local/gpu';

export type LocalAiStatus =
  /** Detecting WebGPU. */
  | 'checking'
  /** No WebGPU here: the toggle is disabled with the reason. */
  | 'unsupported'
  /** WebGPU works, no model anywhere yet: pick the folder. */
  | 'no-model'
  /** A model is in the folder or the browser's cache, not on the GPU. */
  | 'not-loaded'
  | 'loading'
  | 'ready'
  /** Loading or running failed; prepared answers answer. */
  | 'error';

export type LocalAiErrorKind =
  | 'needs-f16'
  | 'no-manifest'
  | 'incomplete'
  | 'load'
  | 'runtime';

export type LocalAiState = {
  status: LocalAiStatus;
  /** The visitor's choice: use the local model when it is ready. */
  enabled: boolean;
  gpu?: GpuInfo;
  unsupported?: { reason: GpuUnsupportedReason; detail?: string };
  /** 0–1 while loading, with WebLLM's progress text. */
  progress: number;
  progressText: string;
  folder?: Pick<ModelFolder, 'name' | 'kind' | 'complete' | 'problems'>;
  /** A remembered folder whose permission needs a click. */
  folderNeedsPermission: boolean;
  /** Models in WebLLM's IndexedDB cache. */
  cached: string[];
  /** The model loaded, loading, or the one a load would pick. */
  model?: LocalModelSpec;
  error?: { kind: LocalAiErrorKind; detail?: string; count?: number };
  storage?: { usage: number; quota: number };
  lastAnswer?: { tokens: number; tokensPerSecond: number };
};

type Settings = { enabled: boolean; cachedModel?: string };

const SETTINGS_KEY = 'macro-demo:local-ai';

function readSettings(): Settings {
  try {
    const value = JSON.parse(
      localStorage.getItem(SETTINGS_KEY) ?? '{}'
    ) as Partial<Settings>;
    return {
      enabled: value.enabled === true,
      cachedModel:
        typeof value.cachedModel === 'string' ? value.cachedModel : undefined,
    };
  } catch {
    return { enabled: false };
  }
}

function writeSettings(patch: Partial<Settings>): void {
  try {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ ...readSettings(), ...patch })
    );
  } catch {
    // Without storage the choice lasts for this page.
  }
}

let state: LocalAiState = {
  status: 'checking',
  enabled: false,
  progress: 0,
  progressText: '',
  folderNeedsPermission: false,
  cached: [],
};
let engine: LocalEngine | undefined;
let loading: Promise<void> | undefined;
let initialized: Promise<void> | undefined;
const listeners = new Set<(next: LocalAiState) => void>();

function setState(patch: Partial<LocalAiState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) {
    try {
      listener(state);
    } catch (error) {
      console.error('[demo] local AI listener failed', error);
    }
  }
}

export function localAiState(): LocalAiState {
  return state;
}

/** Calls `listener` on every change; returns the unsubscribe function. */
export function subscribeLocalAi(
  listener: (next: LocalAiState) => void
): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The loaded engine, when the local model should answer. */
export function localAiEngine(): LocalEngine | undefined {
  return state.enabled && state.status === 'ready' ? engine : undefined;
}

/** Whether prepared answers stand in for a local model the visitor turned on. */
export function isLocalAiFallback(current: LocalAiState = state): boolean {
  return current.enabled && current.status !== 'ready';
}

function availableModels(): string[] {
  return [...new Set([...(state.folder?.complete ?? []), ...state.cached])];
}

/** The status when nothing is loading or loaded. */
function restingStatus(): LocalAiStatus {
  if (state.status === 'unsupported') return 'unsupported';
  return availableModels().length ? 'not-loaded' : 'no-model';
}

function pickModel(): LocalModelSpec | undefined {
  return chooseLocalModel(availableModels(), state.gpu?.f16 ?? false);
}

async function refreshStorage(): Promise<void> {
  try {
    const estimate = await navigator.storage?.estimate?.();
    if (estimate)
      setState({
        storage: { usage: estimate.usage ?? 0, quota: estimate.quota ?? 0 },
      });
  } catch {
    // No estimate in this browser.
  }
}

function applyFolder(result: FolderPickResult): void {
  if (result.ok) {
    const { name, kind, complete, problems } = result.folder;
    setState({
      folder: { name, kind, complete, problems },
      folderNeedsPermission: false,
      error: undefined,
    });
    setState({ status: restingStatus(), model: pickModel() });
    return;
  }
  if (result.reason === 'cancelled') return;
  const folder = result.folder;
  setState({
    folder: folder
      ? {
          name: folder.name,
          kind: folder.kind,
          complete: folder.complete,
          problems: folder.problems,
        }
      : undefined,
    error:
      result.reason === 'incomplete'
        ? { kind: 'incomplete', count: folder?.problems.length ?? 0 }
        : { kind: 'no-manifest' },
  });
}

/**
 * The site's own model folder, when the page names one and the visitor has
 * not picked a folder (theirs wins). A site without a readable manifest is
 * silent: the visitor can still pick a folder.
 */
async function applyHostedModels(): Promise<void> {
  if (state.folder?.complete.length && state.folder.kind !== 'hosted') return;
  const hosted = await openHostedModels().catch(() => undefined);
  if (hosted?.ok) applyFolder(hosted);
}

/**
 * Detects WebGPU, restores a remembered folder (else the site's own) and the
 * cache, and loads the model when the visitor had turned it on. Runs once;
 * later calls wait for it.
 */
export function initLocalAi(): Promise<void> {
  initialized ??= (async () => {
    const settings = readSettings();
    setState({ enabled: settings.enabled });
    const support = await detectGpu();
    if (!support.supported) {
      setState({
        status: 'unsupported',
        unsupported: { reason: support.reason, detail: support.detail },
      });
      return;
    }
    setState({ gpu: support.gpu });

    const restored = await restoreModelDirectory().catch(() => ({
      state: 'missing' as const,
    }));
    if (restored.state === 'granted') applyFolder(restored.result);
    if (restored.state === 'prompt') setState({ folderNeedsPermission: true });
    await applyHostedModels();

    // Reading WebLLM's cache loads its library: only when a model was cached before.
    if (settings.cachedModel) {
      const cached = await cachedModels().catch(() => []);
      setState({ cached });
      if (!cached.length) writeSettings({ cachedModel: undefined });
    }
    setState({ status: restingStatus(), model: pickModel() });
    detach(refreshStorage(), 'local AI storage estimate');
    if (settings.enabled && availableModels().length) await loadLocalModel();
  })();
  return initialized;
}

/** Turns the local model on (loading it when there is one) or off (freeing the GPU). */
export async function setLocalAiEnabled(enabled: boolean): Promise<void> {
  writeSettings({ enabled });
  setState({ enabled });
  if (!enabled) {
    await unloadLocalModel();
    return;
  }
  if (state.status === 'not-loaded' || state.status === 'error')
    await loadLocalModel();
}

/** Asks for the `models/` folder (File System Access API, else a folder upload). */
export async function chooseModelFolder(): Promise<void> {
  const result = state.folderNeedsPermission
    ? await reconnectModelDirectory()
    : await pickModelDirectory();
  applyFolder(result);
  if (result.ok && state.enabled) await loadLocalModel();
}

/** The files of an `<input webkitdirectory>` the panel rendered. */
export async function useModelFiles(files: readonly File[]): Promise<void> {
  const result = await modelFilesFromInput(files);
  applyFolder(result);
  if (result.ok && state.enabled) await loadLocalModel();
}

function loadErrorOf(error: unknown): LocalAiState['error'] {
  const detail = error instanceof Error ? error.message : String(error);
  if (/shader-f16/i.test(detail)) return { kind: 'needs-f16', detail };
  return { kind: 'load', detail: detail.slice(0, 240) };
}

/** Loads the best available model onto the GPU. */
export function loadLocalModel(): Promise<void> {
  loading ??= loadOnce();
  return loading;
}

async function loadOnce(): Promise<void> {
  try {
    await loadBestModel();
  } finally {
    loading = undefined;
  }
}

async function loadBestModel(): Promise<void> {
  {
    const model = pickModel();
    if (!model) {
      const needsF16 =
        availableModels().some((id) => findLocalModel(id)?.f16) &&
        !state.gpu?.f16;
      setState(
        needsF16
          ? { status: 'error', error: { kind: 'needs-f16' } }
          : { status: restingStatus() }
      );
      return;
    }
    if (engine?.modelId === model.id) {
      setState({ status: 'ready', model });
      return;
    }
    await engine?.unload().catch(() => undefined);
    engine = undefined;
    setState({
      status: 'loading',
      model,
      progress: 0,
      progressText: '',
      error: undefined,
    });
    try {
      const loaded = await createLocalEngine(model, (report) =>
        setState({ progress: report.progress, progressText: report.text })
      );
      engine = loaded;
      writeSettings({ cachedModel: model.id });
      setState({
        status: 'ready',
        progress: 1,
        cached: [...new Set([...state.cached, model.id])],
      });
      detach(refreshStorage(), 'local AI storage estimate');
    } catch (error) {
      console.warn('[demo] local model failed to load', error);
      setState({ status: 'error', error: loadErrorOf(error) });
    }
  }
}

/** Frees the GPU; the model stays in the browser's cache. */
export async function unloadLocalModel(): Promise<void> {
  await loading?.catch(() => undefined);
  const current = engine;
  engine = undefined;
  await current?.unload().catch(() => undefined);
  setState({
    status: restingStatus(),
    progress: 0,
    progressText: '',
    error: undefined,
  });
}

/** Removes the model from the browser's cache and forgets the picked folder. */
export async function removeLocalModel(): Promise<void> {
  await unloadLocalModel();
  for (const id of state.cached)
    await deleteCachedModel(id).catch(() => undefined);
  await forgetModelDirectory();
  writeSettings({ cachedModel: undefined });
  setState({
    cached: [],
    folder: undefined,
    folderNeedsPermission: false,
    error: undefined,
  });
  setState({ status: restingStatus(), model: undefined });
  // The site's own folder is not the visitor's to remove: offer it again.
  await applyHostedModels();
  detach(refreshStorage(), 'local AI storage estimate');
}

/** A turn failed mid-way (device lost, out of memory): stop using the model. */
export function reportLocalAiFailure(error: unknown): void {
  const detail = error instanceof Error ? error.message : String(error);
  console.warn('[demo] local model failed, prepared answers take over', error);
  const current = engine;
  engine = undefined;
  detach(current?.unload(), 'local model unload');
  setState({
    status: 'error',
    error: { kind: 'runtime', detail: detail.slice(0, 240) },
  });
}

export function recordLocalAnswer(tokens: number, ms: number): void {
  if (tokens <= 0 || ms <= 0) return;
  setState({ lastAnswer: { tokens, tokensPerSecond: tokens / (ms / 1000) } });
}

/** Whether the panel should offer "Allow folder again" instead of picking anew. */
export function rememberedFolder(): Promise<boolean> {
  return hasRememberedDirectory().catch(() => false);
}

/** Test and diagnostics hook (`window.__MACRO_DEMO_LOCAL_AI__`). */
export type LocalAiDebugApi = {
  state: () => LocalAiState;
  setEnabled: (enabled: boolean) => Promise<void>;
  useFiles: (files: readonly File[]) => Promise<void>;
  load: () => Promise<void>;
  unload: () => Promise<void>;
  remove: () => Promise<void>;
  /** Added by `handlers/local-ai-webgpu`: one local turn, its beats. */
  ask?: (prompt: string) => Promise<unknown[]>;
};

declare global {
  interface Window {
    __MACRO_DEMO_LOCAL_AI__?: LocalAiDebugApi;
  }
}

if (DEMO_MODE && typeof window !== 'undefined') {
  Object.defineProperty(window, '__MACRO_DEMO_LOCAL_AI__', {
    configurable: true,
    value: {
      state: localAiState,
      setEnabled: setLocalAiEnabled,
      useFiles: useModelFiles,
      load: loadLocalModel,
      unload: unloadLocalModel,
      remove: removeLocalModel,
    } satisfies LocalAiDebugApi,
  });
}
