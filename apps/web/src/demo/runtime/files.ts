import { DEMO_ORIGIN } from '../mode';

/**
 * Large local files (model weights for an in-browser model, sample media)
 * served under `https://demo.invalid/<prefix>/<path>`. A page opened from
 * file:// cannot fetch the files next to it, and the bundle cannot carry
 * gigabytes, so a domain registers a source for a prefix and fetches its files
 * by URL like any other demo resource: from a folder the visitor picked, a
 * folder chosen with `<input webkitdirectory>`, or blobs kept in IndexedDB.
 *
 * Requests are answered in the page with Range support (206). Workers do not
 * see the page's fetch: hand them `demoFileObjectUrl(…)` instead.
 */
export type DemoFileSource = {
  /** The file at `path` (relative, `/`-separated), or undefined. */
  get(path: string): Promise<Blob | undefined>;
  /** The paths the source holds, for listings and diagnostics. */
  list?(): Promise<string[]>;
};

const SOURCES = new Map<string, DemoFileSource>();

const FILES_DATABASE = 'macro-demo-files';
const FILE_STORE = 'files';
const HANDLE_STORE = 'handles';

const CONTENT_TYPES: Record<string, string> = {
  json: 'application/json',
  txt: 'text/plain; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  wasm: 'application/wasm',
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
};

function normalizePrefix(prefix: string): string {
  return prefix.replace(/^\/+|\/+$/g, '');
}

function contentTypeOf(path: string, blob: Blob): string {
  if (blob.type) return blob.type;
  const extension = path.split('.').pop()?.toLowerCase() ?? '';
  return CONTENT_TYPES[extension] ?? 'application/octet-stream';
}

/**
 * Serves `source` under `https://demo.invalid/<prefix>/…` (`prefix` may have
 * several segments, e.g. `ai/models`). A later registration for the same
 * prefix replaces the earlier one. Returns the unregister function.
 */
export function registerFileSource(
  prefix: string,
  source: DemoFileSource
): () => void {
  const key = normalizePrefix(prefix);
  SOURCES.set(key, source);
  return () => {
    if (SOURCES.get(key) === source) SOURCES.delete(key);
  };
}

export function registeredFilePrefixes(): string[] {
  return [...SOURCES.keys()];
}

/** The demo URL of a file in a source. */
export function demoFileUrl(prefix: string, path: string): string {
  const segments = path.split('/').map(encodeURIComponent).join('/');
  return `${DEMO_ORIGIN}/${normalizePrefix(prefix)}/${segments}`;
}

function sourceFor(
  pathname: string
): { source: DemoFileSource; path: string } | undefined {
  const decoded = decodeURIComponent(pathname).replace(/^\/+/, '');
  let best: string | undefined;
  for (const prefix of SOURCES.keys()) {
    if (decoded === prefix || decoded.startsWith(`${prefix}/`)) {
      if (!best || prefix.length > best.length) best = prefix;
    }
  }
  if (best === undefined) return undefined;
  const source = SOURCES.get(best);
  return source ? { source, path: decoded.slice(best.length + 1) } : undefined;
}

/** A blob: URL of a file, for workers and media elements; revoke it when done. */
export async function demoFileObjectUrl(
  prefix: string,
  path: string
): Promise<string | undefined> {
  const source = SOURCES.get(normalizePrefix(prefix));
  const blob = await source?.get(path);
  return blob ? URL.createObjectURL(blob) : undefined;
}

function rangeOf(
  header: string | null,
  size: number
): { start: number; end: number } | undefined {
  const match = header ? /^bytes=(\d*)-(\d*)$/.exec(header.trim()) : null;
  if (!match) return undefined;
  const [, from = '', to = ''] = match;
  if (!from && !to) return undefined;
  // `bytes=-500` is the last 500 bytes.
  const start = from ? Number(from) : Math.max(0, size - Number(to));
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  return start <= end ? { start, end } : undefined;
}

/**
 * Answers a GET or HEAD for a registered prefix, or `undefined` when no
 * source covers the URL (the router then tries its routes).
 */
export async function serveDemoFile(
  request: Request,
  url: URL
): Promise<Response | undefined> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return undefined;
  const found = sourceFor(url.pathname);
  if (!found) return undefined;

  const blob = await found.source.get(found.path);
  if (!blob) return new Response(null, { status: 404 });

  const headers = new Headers({
    'content-type': contentTypeOf(found.path, blob),
    'accept-ranges': 'bytes',
  });
  const range = rangeOf(request.headers.get('range'), blob.size);
  const body = request.method === 'HEAD' ? null : blob;

  if (!range) {
    headers.set('content-length', String(blob.size));
    return new Response(body, { status: 200, headers });
  }
  headers.set('content-length', String(range.end - range.start + 1));
  headers.set(
    'content-range',
    `bytes ${range.start}-${range.end}/${blob.size}`
  );
  return new Response(body && blob.slice(range.start, range.end + 1), {
    status: 206,
    headers,
  });
}

/** A folder the visitor picked with the File System Access API. */
export function directoryFileSource(
  directory: FileSystemDirectoryHandle
): DemoFileSource {
  const resolve = async (path: string): Promise<File | undefined> => {
    const parts = path.split('/').filter(Boolean);
    const name = parts.pop();
    if (!name) return undefined;
    try {
      let folder = directory;
      for (const part of parts) folder = await folder.getDirectoryHandle(part);
      return await (await folder.getFileHandle(name)).getFile();
    } catch {
      return undefined;
    }
  };

  const walk = async (
    folder: FileSystemDirectoryHandle,
    base: string
  ): Promise<string[]> => {
    const paths: string[] = [];
    for await (const [name, handle] of folder.entries()) {
      const path = base ? `${base}/${name}` : name;
      if (handle.kind === 'file') paths.push(path);
      else
        paths.push(...(await walk(handle as FileSystemDirectoryHandle, path)));
    }
    return paths;
  };

  return { get: resolve, list: () => walk(directory, '') };
}

/**
 * Files from `<input type="file" webkitdirectory>` (every browser, file://
 * included). Paths drop the picked folder's own name.
 */
export function fileListFileSource(files: Iterable<File>): DemoFileSource {
  const byPath = new Map<string, File>();
  for (const file of files) {
    const relative = file.webkitRelativePath || file.name;
    const path = relative.includes('/')
      ? relative.slice(relative.indexOf('/') + 1)
      : relative;
    byPath.set(path, file);
  }
  return {
    get: async (path) => byPath.get(path),
    list: async () => [...byPath.keys()],
  };
}

/**
 * Files a static host serves beside the page: `folder` is a same-origin
 * folder URL (`https://host/site/models/`). The page fetches them like its
 * own assets; a missing file (404) is `undefined`. A host cannot list a
 * folder, so the source has no `list`.
 */
export function hostedFileSource(folder: URL): DemoFileSource {
  return {
    async get(path) {
      const url = new URL(
        path.split('/').map(encodeURIComponent).join('/'),
        folder
      );
      try {
        const response = await fetch(url);
        return response.ok ? await response.blob() : undefined;
      } catch {
        return undefined;
      }
    },
  };
}

function openFilesDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(FILES_DATABASE, 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore(FILE_STORE);
      open.result.createObjectStore(HANDLE_STORE);
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}

async function withStore<T>(
  store: string,
  mode: IDBTransactionMode,
  run: (objects: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const database = await openFilesDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = run(database.transaction(store, mode).objectStore(store));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    database.close();
  }
}

export type DemoStoredFiles = DemoFileSource & {
  put(path: string, blob: Blob): Promise<void>;
  remove(path: string): Promise<void>;
};

/**
 * Blobs kept in IndexedDB under `bucket` (database `macro-demo-files`, which
 * demo resets keep): copy picked files here once and they survive reloads
 * without asking for the folder again.
 */
export function indexedDbFileSource(bucket: string): DemoStoredFiles {
  const key = (path: string) => `${bucket}/${path}`;
  return {
    async get(path) {
      const value: unknown = await withStore(FILE_STORE, 'readonly', (store) =>
        store.get(key(path))
      );
      return value instanceof Blob ? value : undefined;
    },
    async list() {
      const keys = await withStore(FILE_STORE, 'readonly', (store) =>
        store.getAllKeys(IDBKeyRange.bound(`${bucket}/`, `${bucket}/￿`))
      );
      return keys.map((entry) => String(entry).slice(bucket.length + 1));
    },
    async put(path, blob) {
      await withStore(FILE_STORE, 'readwrite', (store) =>
        store.put(blob, key(path))
      );
    },
    async remove(path) {
      await withStore(FILE_STORE, 'readwrite', (store) =>
        store.delete(key(path))
      );
    },
  };
}

/**
 * Asks the visitor for a folder (call it from a click) and serves it under
 * `prefix`. The folder is remembered: `restoreDirectorySource` serves it again
 * after a reload. Browsers without the File System Access API fall back to
 * `<input webkitdirectory>`, which is not remembered.
 */
export async function pickDirectorySource(prefix: string): Promise<boolean> {
  if ('showDirectoryPicker' in window) {
    try {
      const directory = await window.showDirectoryPicker({ mode: 'read' });
      registerFileSource(prefix, directoryFileSource(directory));
      await withStore(HANDLE_STORE, 'readwrite', (store) =>
        store.put(directory, normalizePrefix(prefix))
      );
      return true;
    } catch {
      return false;
    }
  }

  const files = await pickWithInput();
  if (!files.length) return false;
  registerFileSource(prefix, fileListFileSource(files));
  return true;
}

function pickWithInput(): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.webkitdirectory = true;
    input.addEventListener('change', () => resolve([...(input.files ?? [])]));
    input.addEventListener('cancel', () => resolve([]));
    input.click();
  });
}

function isDirectoryHandle(value: unknown): value is FileSystemDirectoryHandle {
  return (
    typeof FileSystemDirectoryHandle !== 'undefined' &&
    value instanceof FileSystemDirectoryHandle
  );
}

/**
 * Serves a folder picked before this page loaded. `granted`: served again;
 * `prompt`: the browser wants a click first, call `reconnectDirectorySource`
 * from one; `missing`: nothing was picked for this prefix.
 */
export async function restoreDirectorySource(
  prefix: string
): Promise<'granted' | 'prompt' | 'missing'> {
  const stored: unknown = await withStore(HANDLE_STORE, 'readonly', (store) =>
    store.get(normalizePrefix(prefix))
  ).catch(() => undefined);
  if (!isDirectoryHandle(stored)) return 'missing';
  const permission = await stored.queryPermission({ mode: 'read' });
  if (permission !== 'granted') return 'prompt';
  registerFileSource(prefix, directoryFileSource(stored));
  return 'granted';
}

/** Asks again for a remembered folder's permission; call it from a click. */
export async function reconnectDirectorySource(
  prefix: string
): Promise<boolean> {
  const stored: unknown = await withStore(HANDLE_STORE, 'readonly', (store) =>
    store.get(normalizePrefix(prefix))
  ).catch(() => undefined);
  if (!isDirectoryHandle(stored)) return false;
  if ((await stored.requestPermission({ mode: 'read' })) !== 'granted')
    return false;
  registerFileSource(prefix, directoryFileSource(stored));
  return true;
}
