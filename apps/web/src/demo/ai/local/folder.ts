/**
 * The visitor's `models/` folder (written by `scripts/fetch-model.ts`),
 * served under `https://demo.invalid/models/…` through the core's file
 * sources. WebLLM asks for `<model id>/resolve/main/<file>`, as on Hugging
 * Face; the folder holds `<model id>/<file>`.
 *
 * Picking uses the File System Access API where it exists (the folder is
 * remembered for the next visit) and `<input webkitdirectory>` everywhere
 * else. Either way the files are read in place; WebLLM copies them into
 * IndexedDB once, after which no folder is needed.
 *
 * A hosted demo can carry the same folder on its own site instead
 * (`openHostedModels`): the page names it in
 * `<meta name="macro-demo-models" content="./models/">`.
 */
import {
  type DemoFileSource,
  directoryFileSource,
  fileListFileSource,
  hostedFileSource,
  registerFileSource,
} from '../../runtime/files';
import {
  findLocalModel,
  isLocalModelManifest,
  LOCAL_MODEL_LIB_DIR,
  LOCAL_MODEL_MANIFEST,
  LOCAL_MODEL_PREFIX,
  LOCAL_MODELS,
  type LocalModelManifest,
} from './catalog';

/** Kept by demo resets: its name starts with `macro-demo`. */
const DATABASE = 'macro-demo-local-ai';
const HANDLES = 'handles';
const HANDLE_KEY = 'models-folder';

export type ModelFolder = {
  /** The picked folder's name, for the panel. */
  name: string;
  kind: 'directory' | 'files' | 'hosted';
  manifest: LocalModelManifest;
  /** Model ids whose files are all present with the manifest's sizes. */
  complete: string[];
  /** Files the manifest lists that are missing or have another size. */
  problems: string[];
};

export type FolderPickResult =
  | { ok: true; folder: ModelFolder }
  | {
      ok: false;
      reason: 'cancelled' | 'no-manifest' | 'incomplete';
      folder?: ModelFolder;
    };

/** `<id>/resolve/<branch>/<file>` → `<id>/<file>`. */
export function folderPath(requestPath: string): string {
  return requestPath.replace(/^([^/]+)\/resolve\/[^/]+\//, '$1/');
}

/** A source rooted at `base` inside `source` (`models/` when the visitor picked its parent). */
function within(source: DemoFileSource, base: string): DemoFileSource {
  if (!base) return source;
  return {
    get: (path) => source.get(`${base}${path}`),
    list: async () =>
      ((await source.list?.()) ?? [])
        .filter((path) => path.startsWith(base))
        .map((path) => path.slice(base.length)),
  };
}

async function readJson(
  source: DemoFileSource,
  path: string
): Promise<unknown> {
  const blob = await source.get(path);
  if (!blob) return undefined;
  try {
    return JSON.parse(await blob.text()) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * A manifest for a folder without one: the known models whose folder holds
 * an `mlc-chat-config.json`, with their libraries (sizes unchecked).
 */
async function inferManifest(
  source: DemoFileSource
): Promise<LocalModelManifest | undefined> {
  const paths = new Set((await source.list?.()) ?? []);
  const models = LOCAL_MODELS.filter(
    (model) =>
      paths.has(`${model.id}/mlc-chat-config.json`) &&
      paths.has(`${LOCAL_MODEL_LIB_DIR}/${model.lib}`)
  ).map((model) => ({
    id: model.id,
    repo: model.repo,
    revision: model.revision,
    lib: `${LOCAL_MODEL_LIB_DIR}/${model.lib}`,
    files: [...paths]
      .filter((path) => path.startsWith(`${model.id}/`))
      .map((path) => ({ path, size: -1 })),
  }));
  if (!models.length) return undefined;
  return {
    format: 1,
    webllm: '',
    modelLibVersion: '',
    createdAt: new Date(0).toISOString(),
    models,
  };
}

async function checkFiles(
  source: DemoFileSource,
  manifest: LocalModelManifest
): Promise<{ complete: string[]; problems: string[] }> {
  const complete: string[] = [];
  const problems: string[] = [];
  for (const model of manifest.models) {
    let ok = Boolean(findLocalModel(model.id));
    for (const file of [
      ...model.files,
      ...(model.files.some((entry) => entry.path === model.lib)
        ? []
        : [{ path: model.lib, size: -1 }]),
    ]) {
      const blob = await source.get(file.path);
      if (!blob || (file.size >= 0 && blob.size !== file.size)) {
        ok = false;
        problems.push(file.path);
      }
    }
    if (ok) complete.push(model.id);
  }
  return { complete, problems };
}

/**
 * Reads a picked folder: its manifest (at the root, or in `models/` when the
 * visitor picked the demo folder) and which models are complete. Serves it
 * under `models/` when one is.
 */
export async function openModelFolder(
  root: DemoFileSource,
  name: string,
  kind: ModelFolder['kind']
): Promise<FolderPickResult> {
  for (const base of ['', `${LOCAL_MODEL_PREFIX}/`]) {
    const source = within(root, base);
    const json = await readJson(source, LOCAL_MODEL_MANIFEST);
    const manifest = isLocalModelManifest(json)
      ? json
      : await inferManifest(source);
    if (!manifest) continue;
    const { complete, problems } = await checkFiles(source, manifest);
    const folder: ModelFolder = { name, kind, manifest, complete, problems };
    if (!complete.length) return { ok: false, reason: 'incomplete', folder };
    registerFileSource(LOCAL_MODEL_PREFIX, {
      get: (path) => source.get(folderPath(path)),
      list: source.list,
    });
    return { ok: true, folder };
  }
  return { ok: false, reason: 'no-manifest' };
}

/** The page's `<meta>` that names the site's model folder. */
export const HOSTED_MODELS_META = 'macro-demo-models';

/**
 * The model folder the site hosts, from the page's meta tag (written by
 * `VITE_DEMO_MODELS_URL` at build time or `scripts/demo-pages/pack.mjs`
 * afterwards), resolved against the page. Only a folder of the page's own
 * http(s) origin counts: the demo loads nothing from another host, and a page
 * opened from disk cannot fetch the files next to it.
 */
export function hostedModelsUrl(): URL | undefined {
  const content = document
    .querySelector(`meta[name="${HOSTED_MODELS_META}"]`)
    ?.getAttribute('content')
    ?.trim();
  if (!content) return undefined;
  let url: URL;
  try {
    url = new URL(
      content.endsWith('/') ? content : `${content}/`,
      document.baseURI
    );
  } catch {
    return undefined;
  }
  const hosted = url.protocol === 'http:' || url.protocol === 'https:';
  return hosted && url.origin === location.origin ? url : undefined;
}

/**
 * Serves the site's model folder under `models/`, or `undefined` when the
 * page names none. Its `manifest.json` says which models it holds; the files
 * are fetched only when a model loads (a missing one fails that load), so a
 * visit costs one small request.
 */
export async function openHostedModels(): Promise<
  FolderPickResult | undefined
> {
  const url = hostedModelsUrl();
  if (!url) return undefined;
  const source = hostedFileSource(url);
  const manifest = await readJson(source, LOCAL_MODEL_MANIFEST);
  if (!isLocalModelManifest(manifest))
    return { ok: false, reason: 'no-manifest' };
  const complete = manifest.models
    .map((model) => model.id)
    .filter((id) => findLocalModel(id));
  const folder: ModelFolder = {
    name: url.pathname,
    kind: 'hosted',
    manifest,
    complete,
    problems: [],
  };
  if (!complete.length) return { ok: false, reason: 'incomplete', folder };
  registerFileSource(LOCAL_MODEL_PREFIX, {
    get: (path) => source.get(folderPath(path)),
  });
  return { ok: true, folder };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DATABASE, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(HANDLES);
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}

async function withHandles<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = run(
        database.transaction(HANDLES, mode).objectStore(HANDLES)
      );
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    database.close();
  }
}

type DirectoryPickerWindow = Window & {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
  }) => Promise<FileSystemDirectoryHandle>;
};

/** Whether picking can remember the folder (File System Access API). */
export function canRememberFolder(): boolean {
  return (
    typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function'
  );
}

/** Asks for the folder with the File System Access API; call it from a click. */
export async function pickModelDirectory(): Promise<FolderPickResult> {
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
  if (!picker) return pickModelFiles();
  let directory: FileSystemDirectoryHandle;
  try {
    directory = await picker.call(window, {
      id: 'macro-demo-ki',
      mode: 'read',
    });
  } catch {
    return { ok: false, reason: 'cancelled' };
  }
  const result = await openModelFolder(
    directoryFileSource(directory),
    directory.name,
    'directory'
  );
  if (result.ok) {
    await withHandles('readwrite', (store) =>
      store.put(directory, HANDLE_KEY)
    ).catch(() => undefined);
  }
  return result;
}

/** Files from `<input webkitdirectory>` (every browser, file:// included). */
export function modelFilesFromInput(
  files: readonly File[]
): Promise<FolderPickResult> {
  if (!files.length) return Promise.resolve({ ok: false, reason: 'cancelled' });
  const first = files[0]?.webkitRelativePath ?? '';
  const name = first.includes('/')
    ? first.slice(0, first.indexOf('/'))
    : LOCAL_MODEL_PREFIX;
  return openModelFolder(fileListFileSource(files), name, 'files');
}

/** Opens a folder dialog with `<input webkitdirectory>`; call it from a click. */
export function pickModelFiles(): Promise<FolderPickResult> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.webkitdirectory = true;
    input.multiple = true;
    input.addEventListener('change', () => {
      resolve(modelFilesFromInput([...(input.files ?? [])]));
    });
    input.addEventListener('cancel', () =>
      resolve({ ok: false, reason: 'cancelled' })
    );
    input.click();
  });
}

function isDirectoryHandle(value: unknown): value is FileSystemDirectoryHandle {
  return (
    typeof FileSystemDirectoryHandle !== 'undefined' &&
    value instanceof FileSystemDirectoryHandle
  );
}

async function storedDirectory(): Promise<
  FileSystemDirectoryHandle | undefined
> {
  const stored: unknown = await withHandles('readonly', (store) =>
    store.get(HANDLE_KEY)
  ).catch(() => undefined);
  return isDirectoryHandle(stored) ? stored : undefined;
}

/**
 * Serves the folder picked on an earlier visit. `prompt`: the browser wants a
 * click first (`reconnectModelDirectory`); `missing`: none was remembered.
 */
export async function restoreModelDirectory(): Promise<
  | { state: 'granted'; result: FolderPickResult }
  | { state: 'prompt' | 'missing' }
> {
  const directory = await storedDirectory();
  if (!directory) return { state: 'missing' };
  const permission = await directory.queryPermission({ mode: 'read' });
  if (permission !== 'granted') return { state: 'prompt' };
  return {
    state: 'granted',
    result: await openModelFolder(
      directoryFileSource(directory),
      directory.name,
      'directory'
    ),
  };
}

/** Asks again for the remembered folder; call it from a click. */
export async function reconnectModelDirectory(): Promise<FolderPickResult> {
  const directory = await storedDirectory();
  if (!directory) return { ok: false, reason: 'cancelled' };
  if ((await directory.requestPermission({ mode: 'read' })) !== 'granted') {
    return { ok: false, reason: 'cancelled' };
  }
  return openModelFolder(
    directoryFileSource(directory),
    directory.name,
    'directory'
  );
}

/** Whether a folder was remembered (for the panel's wording). */
export async function hasRememberedDirectory(): Promise<boolean> {
  return Boolean(await storedDirectory());
}

export async function forgetModelDirectory(): Promise<void> {
  await withHandles('readwrite', (store) => store.delete(HANDLE_KEY)).catch(
    () => undefined
  );
}
