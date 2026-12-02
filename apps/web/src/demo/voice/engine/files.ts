/**
 * Where the speech model's files come from. Nothing is downloaded: the
 * visitor picks the models folder (`scripts/fetch-model.ts` writes it), the
 * files are copied into IndexedDB once (database `macro-demo-files`, which
 * demo resets keep), and later visits read them from there.
 *
 * In the demo the files are also served under
 * `https://demo.invalid/models/voice/…` like every other large local file.
 * The workers do not fetch them from there (a worker does not see the
 * page's network layer): they are handed the Blobs.
 */
import {
  type DemoFileSource,
  demoFileUrl,
  directoryFileSource,
  fileListFileSource,
  indexedDbFileSource,
  registeredFilePrefixes,
  registerFileSource,
} from '../../runtime/files';
import {
  isVoiceManifest,
  manifestFilesFor,
  VOICE_MANIFEST,
  VOICE_MODELS,
  VOICE_PREFIX,
  VOICE_RUNTIME,
  VOICE_VAD,
  VOICE_VAD_PATH,
  type VoiceManifest,
  type VoiceManifestFile,
  type VoiceModelSpec,
} from '../core/catalog';
import type { VoiceErrorKind, VoiceProgress } from '../core/types';
import type { WorkerFiles, WorkerRuntime } from './protocol';

/** The bucket inside `macro-demo-files`. */
const BUCKET = 'voice';
/** Per model: the files copied for it, written last, so its presence means "complete". */
const record = (modelId: string) => `cached/${modelId}.json`;

/** Kept by demo resets: its name starts with `macro-demo`. */
const HANDLE_DATABASE = 'macro-demo-voice';
const HANDLE_STORE = 'handles';
const HANDLE_KEY = 'models-folder';

/** Where the manifest may sit inside what the visitor picked. */
const BASES = ['', 'voice/', 'models/voice/'];

export class VoiceFilesError extends Error {
  constructor(
    readonly kind: VoiceErrorKind,
    detail: string
  ) {
    super(detail);
  }
}

export type VoiceFileSet = {
  runtime: WorkerRuntime;
  /** The model's files and the voice detector, by folder path. */
  files: WorkerFiles;
  hasVad: boolean;
  bytes: number;
  from: 'cache' | 'folder';
};

export type VoiceFolder = {
  name: string;
  /** Ids of the models the folder holds completely listed. */
  models: string[];
};

let cache: ReturnType<typeof indexedDbFileSource> | undefined;
let folder: { source: DemoFileSource; manifest: VoiceManifest } | undefined;

function stored(): ReturnType<typeof indexedDbFileSource> {
  cache ??= indexedDbFileSource(BUCKET);
  return cache;
}

function within(source: DemoFileSource, base: string): DemoFileSource {
  if (!base) return source;
  return { get: (path) => source.get(`${base}${path}`) };
}

async function readJson(blob: Blob | undefined): Promise<unknown> {
  if (!blob) return undefined;
  try {
    return JSON.parse(await blob.text()) as unknown;
  } catch {
    return undefined;
  }
}

async function cachedGet(path: string): Promise<Blob | undefined> {
  try {
    return await stored().get(path);
  } catch {
    // No IndexedDB (a private window): nothing is cached.
    return undefined;
  }
}

/** Serves the cache, then the picked folder, at the demo's file URLs. */
function serve(): void {
  registerFileSource(VOICE_PREFIX, {
    get: async (path) =>
      (await cachedGet(path)) ?? (await folder?.source.get(path)),
  });
}

/**
 * Reads a picked folder: finds its manifest (the folder itself, its
 * `voice/`, or its `models/voice/`) and remembers it as the source.
 */
export async function openVoiceFolder(
  root: DemoFileSource,
  name: string
): Promise<VoiceFolder | undefined> {
  for (const base of BASES) {
    const source = within(root, base);
    const manifest = await readJson(await source.get(VOICE_MANIFEST));
    if (!isVoiceManifest(manifest)) continue;
    folder = { source, manifest };
    serve();
    return {
      name,
      models: VOICE_MODELS.filter((model) =>
        manifestFilesFor(manifest, model)
      ).map((model) => model.id),
    };
  }
  return undefined;
}

/** Files from `<input webkitdirectory>` (every browser, file:// included). */
export function voiceFolderFromFiles(
  files: readonly File[]
): Promise<VoiceFolder | undefined> {
  if (!files.length) return Promise.resolve(undefined);
  const first = files[0]?.webkitRelativePath ?? '';
  const name = first.includes('/')
    ? first.slice(0, first.indexOf('/'))
    : 'models';
  return openVoiceFolder(fileListFileSource(files), name);
}

function openHandles(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(HANDLE_DATABASE, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(HANDLE_STORE);
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}

async function withHandles<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T | undefined> {
  try {
    const database = await openHandles();
    try {
      return await new Promise<T>((resolve, reject) => {
        const request = run(
          database.transaction(HANDLE_STORE, mode).objectStore(HANDLE_STORE)
        );
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    } finally {
      database.close();
    }
  } catch {
    return undefined;
  }
}

type DirectoryPickerWindow = Window & {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
  }) => Promise<FileSystemDirectoryHandle>;
};

/** Whether the browser can show a folder dialog that is remembered. */
export function canPickDirectory(): boolean {
  return (
    typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function'
  );
}

/**
 * Asks for the folder with the File System Access API; call it from a
 * click. Undefined: cancelled, or the folder has no speech models.
 */
export async function pickVoiceDirectory(): Promise<VoiceFolder | undefined> {
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
  if (!picker) return undefined;
  let directory: FileSystemDirectoryHandle;
  try {
    directory = await picker.call(window, {
      id: 'macro-demo-voice',
      mode: 'read',
    });
  } catch {
    return undefined;
  }
  const opened = await openVoiceFolder(
    directoryFileSource(directory),
    directory.name
  );
  if (opened) {
    await withHandles('readwrite', (store) => store.put(directory, HANDLE_KEY));
  }
  return opened;
}

/** The folder picked on an earlier visit, when the browser still allows reading it. */
async function restoreVoiceDirectory(): Promise<boolean> {
  const handle: unknown = await withHandles('readonly', (store) =>
    store.get(HANDLE_KEY)
  );
  if (
    typeof FileSystemDirectoryHandle === 'undefined' ||
    !(handle instanceof FileSystemDirectoryHandle)
  ) {
    return false;
  }
  if ((await handle.queryPermission({ mode: 'read' })) !== 'granted') {
    return false;
  }
  return Boolean(
    await openVoiceFolder(directoryFileSource(handle), handle.name)
  );
}

/**
 * The local AI's models folder, when the visitor picked one for it and it
 * has a `voice/` folder: the demo already serves it under `models/`.
 */
async function adoptSharedModelsFolder(): Promise<boolean> {
  if (!registeredFilePrefixes().includes('models')) return false;
  const source: DemoFileSource = {
    async get(path) {
      const response = await fetch(demoFileUrl('models', `voice/${path}`));
      return response.ok ? response.blob() : undefined;
    },
  };
  return Boolean(await openVoiceFolder(source, 'models'));
}

async function readCached(
  model: VoiceModelSpec
): Promise<
  { files: VoiceManifestFile[]; blobs: Map<string, Blob> } | undefined
> {
  const listed = await readJson(await cachedGet(record(model.id)));
  if (!Array.isArray(listed)) return undefined;
  const files = listed as VoiceManifestFile[];
  const blobs = new Map<string, Blob>();
  for (const file of files) {
    const blob = await cachedGet(file.path);
    if (!blob || blob.size !== file.size) return undefined;
    blobs.set(file.path, blob);
  }
  return { files, blobs };
}

function toFileSet(
  files: VoiceManifestFile[],
  blobs: Map<string, Blob>,
  from: VoiceFileSet['from']
): VoiceFileSet {
  const loader = blobs.get(`${VOICE_RUNTIME.dir}/${VOICE_RUNTIME.loader}`);
  const wasm = blobs.get(`${VOICE_RUNTIME.dir}/${VOICE_RUNTIME.wasm}`);
  if (!loader || !wasm) {
    throw new VoiceFilesError('incomplete-model', VOICE_RUNTIME.dir);
  }
  const rest: WorkerFiles = {};
  for (const [path, blob] of blobs) {
    if (!path.startsWith(`${VOICE_RUNTIME.dir}/`)) rest[path] = blob;
  }
  return {
    runtime: { loader, wasm },
    files: rest,
    hasVad: blobs.has(VOICE_VAD_PATH),
    bytes: files.reduce((sum, file) => sum + file.size, 0),
    from,
  };
}

/** Whether a model's files are in the browser's storage. */
export async function isVoiceModelCached(
  model: VoiceModelSpec
): Promise<boolean> {
  return Boolean(await readCached(model));
}

/** Removes a model from the browser's storage (the shared runtime stays). */
export async function removeCachedVoiceModel(
  model: VoiceModelSpec
): Promise<void> {
  const cached = await readCached(model);
  try {
    await stored().remove(record(model.id));
    for (const file of cached?.files ?? []) {
      if (file.path.startsWith(`${model.id}/`))
        await stored().remove(file.path);
    }
  } catch {
    // Nothing was stored.
  }
}

/**
 * The files a model needs, as Blobs: from the browser's storage, else
 * copied there from the picked folder (reporting progress by bytes).
 * Throws `VoiceFilesError`: `no-model` when there is no folder to copy from,
 * `incomplete-model` when the folder lacks a file.
 */
export async function resolveVoiceFiles(
  model: VoiceModelSpec,
  onProgress: (progress: Omit<VoiceProgress, 'ratio' | 'phase'>) => void
): Promise<VoiceFileSet> {
  const cached = await readCached(model);
  if (cached) {
    serve();
    return toFileSet(cached.files, cached.blobs, 'cache');
  }

  if (!folder && !(await restoreVoiceDirectory())) {
    await adoptSharedModelsFolder();
  }
  if (!folder) {
    throw new VoiceFilesError('no-model', 'no models folder was picked');
  }
  const files = manifestFilesFor(folder.manifest, model);
  if (!files) {
    throw new VoiceFilesError(
      'incomplete-model',
      `${VOICE_MANIFEST} does not list ${model.id}`
    );
  }

  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  let loadedBytes = 0;
  let storable = true;
  const blobs = new Map<string, Blob>();
  for (const file of files) {
    onProgress({ loadedBytes, totalBytes, file: file.path });
    const hit = await cachedGet(file.path);
    const blob =
      hit?.size === file.size ? hit : await folder.source.get(file.path);
    if (!blob || blob.size !== file.size) {
      // The detector is optional: the energy detector listens without it.
      if (file.path === `${VOICE_VAD.id}/${VOICE_VAD.file}`) continue;
      throw new VoiceFilesError('incomplete-model', file.path);
    }
    if (storable) {
      try {
        await stored().put(file.path, blob);
      } catch {
        // Storage full or unavailable: use the folder's files this visit.
        storable = false;
      }
    }
    blobs.set(file.path, blob);
    loadedBytes += file.size;
  }
  onProgress({ loadedBytes: totalBytes, totalBytes });

  const present = files.filter((file) => blobs.has(file.path));
  if (!storable) return toFileSet(present, blobs, 'folder');
  try {
    await stored().put(
      record(model.id),
      new Blob([JSON.stringify(present)], { type: 'application/json' })
    );
  } catch {
    return toFileSet(present, blobs, 'folder');
  }
  // Read back: the stored Blobs outlive the folder's permission.
  const again = await readCached(model);
  return again
    ? toFileSet(again.files, again.blobs, 'folder')
    : toFileSet(present, blobs, 'folder');
}

/** Forgets the picked folder (tests). */
export function forgetVoiceFolder(): void {
  folder = undefined;
}
